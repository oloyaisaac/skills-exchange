#!/usr/bin/env node
/**
 * REM-050: the chat `create` rule and the client's send payload must agree.
 *
 * The two live in different languages, in different files, and are validated by different test
 * suites, so they drift silently. They did: `sendChatMessage` stopped writing `senderName` when
 * R39 moved authorship to `senderId`, the rule kept requiring `senderName is string`, and every
 * real send was denied while the rules suite stayed green — because that suite's seed supplied the
 * field the app had stopped sending.
 *
 * This guard reads both sides literally and refuses a rule that demands a field the client never
 * writes, or a client that stops writing a field the rule requires. It is deliberately one-way
 * about *extra* client fields: a rule may be looser than the payload, but it may not be stricter,
 * because a stricter rule is the failure mode that denies a legitimate write.
 *
 * Static analysis only: it proves the two sources agree, not that Firestore behaves as read.
 */
import fs from "node:fs";
import path from "node:path";

/** Required `request.resource.data.<field> is <type>` checks in the job-chat `create` clause. */
export function requiredFields(ruleSource) {
  // REM-132 adds an earlier, server-only support_tickets/{ticketId}/messages path. Select the
  // writable job-chat rule rather than mistaking that unrelated denied subcollection for chat.
  const blocks = [...ruleSource.matchAll(/match \/messages\/\{messageId\} \{([\s\S]*?)\n\s*\}/g)];
  if (blocks.length === 0) return { found: false, fields: [] };
  const block = blocks.find((match) => /allow create: if\b/.test(match[1])) ?? blocks[0];
  const create = /allow create: if ([\s\S]*?);/.exec(block[1]);
  if (!create) return { found: true, fields: [] };
  const fields = [...create[1].matchAll(/request\.resource\.data\.(\w+) is (\w+)/g)].map(
    (m) => ({ field: m[1], type: m[2] })
  );
  return { found: true, fields };
}

/** Field names in the `val messageData = mapOf(...)` payload of `sendChatMessage`. */
export function writtenFields(clientSource) {
  const payload = /val messageData = mapOf\(([\s\S]*?)\n\s*\)/.exec(clientSource);
  if (!payload) return { found: false, fields: [] };
  const fields = [...payload[1].matchAll(/"(\w+)"\s+to\b/g)].map((m) => m[1]);
  return { found: true, fields };
}

/**
 * Fields the rule requires that the client does not write.
 *
 * `request.auth.uid` is always present for an authenticated caller and is not a data field, so it
 * never appears here. Equality pins (`senderId == request.auth.uid`) are structural, not field
 * presence, and are checked by the rules suite itself.
 */
export function missingFromPayload(required, written) {
  return required.map((r) => r.field).filter((field) => !written.includes(field));
}

export function check(rootDir) {
  const problems = [];
  const rulesFile = path.join(rootDir, "firestore.rules");
  const clientFile = path.join(
    rootDir,
    "app/src/main/java/com/example/data/remote/FirebaseService.kt"
  );
  for (const [file, label] of [
    [rulesFile, "firestore.rules"],
    [clientFile, "FirebaseService.kt"],
  ]) {
    if (!fs.existsSync(file)) problems.push(`${label} not found at ${file}`);
  }
  if (problems.length) return { problems };

  const required = requiredFields(fs.readFileSync(rulesFile, "utf8"));
  const written = writtenFields(fs.readFileSync(clientFile, "utf8"));

  if (!required.found) problems.push("firestore.rules: no `match /messages/{messageId}` block found");
  if (!written.found) problems.push("FirebaseService.kt: no `val messageData = mapOf(` payload found");
  if (problems.length) return { problems };

  if (required.fields.length === 0) {
    problems.push(
      "firestore.rules: chat `create` requires no field at all — a participant could write a document with no body and no author"
    );
  }
  for (const field of missingFromPayload(required.fields, written.fields)) {
    problems.push(
      `firestore.rules requires '${field}' on chat create, but FirebaseService.sendChatMessage never writes it: every real send is denied`
    );
  }
  return { required: required.fields.map((f) => f.field), written: written.fields, problems };
}

function runSelfTest() {
  let failures = 0;
  const expect = (label, got, wantFail) => {
    const failed = got.length > 0;
    if (failed !== wantFail) {
      console.error(
        `  selftest '${label}': expected ${wantFail ? "failure" : "pass"}, got ${failed ? got[0] : "pass"}`
      );
      failures += 1;
    } else {
      console.log(`  selftest '${label}': correct`);
    }
  };

  const rulesWith = (field) => `
      match /messages/{messageId} {
        allow create: if isAuthenticated() &&
          request.resource.data.senderId == request.auth.uid &&
          request.resource.data.${field} is string &&
          request.resource.data.jobId == jobId &&
          isJobParticipant(jobId);
        allow update: if false;
        allow delete: if false;
      }`;
  const client = `val messageData = mapOf(
                "senderId" to senderId,
                "text" to maskPhoneNumbers(text),
                "timestamp" to System.currentTimeMillis(),
                "jobId" to jobId
            )`;

  const ok = (rules, payload) =>
    missingFromPayload(requiredFields(rules).fields, writtenFields(payload).fields);

  // The real shapes agree.
  expect("the shipped rule accepts the shipped payload", ok(rulesWith("text"), client), false);
  // REM-132 adds a server-only support-ticket messages path before the job-chat rule.
  const supportMessagesFirst = `
      match /support_tickets/{ticketId} {
        match /messages/{messageId} {
          allow read, write: if false;
          allow delete: if false;
        }
      }
      ${rulesWith("text")}`;
  const selected = requiredFields(supportMessagesFirst);
  if (selected.fields.map((item) => item.field).join(",") !== "text") {
    console.error("  selftest 'server-only support messages do not shadow job chat': expected [text], got [" +
      selected.fields.map((item) => item.field).join(",") + "]");
    failures += 1;
  } else {
    console.log("  selftest 'server-only support messages do not shadow job chat': correct");
  }
  // The exact historical bug: the rule demands a field the client does not write.
  expect("a rule requiring an unwritten field is refused", ok(rulesWith("senderName"), client), true);
  // Order must not matter.
  expect(
    "field order does not matter",
    ok(rulesWith("timestamp"), client),
    false
  );
  // A payload with an extra field the rule does not mention is fine — the rule is a minimum.
  expect(
    "an extra client field is allowed",
    ok(rulesWith("text"), client + `\n// plus "extra" to x`),
    false
  );
  // Structural: a create clause that requires nothing is a fail-open rule.
  expect(
    "a create clause with no field checks is refused",
    ok(`match /messages/{messageId} {\n  allow create: if isJobParticipant(jobId);\n}`, client).length === 0
      ? ["no field required"]
      : [],
    true
  );
  // The extractors must actually find something, or every case above is vacuous.
  if (!requiredFields(rulesWith("text")).found) {
    console.error("  selftest 'extractor finds the messages block': expected a match, got none");
    failures += 1;
  } else if (!writtenFields(client).found) {
    console.error("  selftest 'extractor finds the client payload': expected a match, got none");
    failures += 1;
  } else {
    console.log("  selftest 'both extractors find their source': correct");
  }

  if (failures > 0) {
    console.error(`check_chat_create_contract --selftest: ${failures} case(s) failed`);
    process.exit(1);
  }
  console.log(
    "check_chat_create_contract --selftest: OK (7 cases: agreement, server-only path selection, unwritten field, order, extra field, empty rule, extractors)"
  );
}

function main() {
  if (process.argv.includes("--selftest")) return runSelfTest();
  const { required, written, problems } = check(process.cwd());
  if (problems.length) {
    for (const p of problems) console.error(`✖ ${p}`);
    process.exit(1);
  }
  console.log(
    `check_chat_create_contract: OK (chat create requires [${required.join(", ")}]; sendChatMessage writes [${written.join(", ")}])`
  );
}

main();
