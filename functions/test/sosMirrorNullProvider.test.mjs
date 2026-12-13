/**
 * REM-012: the SOS mirror wrote a null provider uid, and a rule that compares a null is not false --
 * it is an evaluation error, which denies the whole write.
 *
 * The story's criterion is "provider-only field rejected". Reading the rule to check it turned up
 * something worse than a missing check: the read rule trusted a field the client supplies
 * (`assignedProviderUid`), while the client mirror wrote that field as a raw Kotlin `null` whenever
 * nobody had accepted the job yet. That is the *commonest* moment to press the panic button, and the
 * consequence is silent:
 *
 *   - `sosIncidents` create is denied because a null appears in a comparison;
 *   - `syncSosIncidentToFirestore` catches the exception, logs at debug level and returns `false`;
 *   - Room still shows the incident as raised, the mirror is queued for retry forever, and the
 *     admin queue the callable reads never receives it.
 *
 * The person affected is the person who pressed it. Nothing on the device says the alarm did not
 * leave.
 *
 * These assertions are on source because the two halves are in different languages and the rules half
 * needs the emulator. The emulator suite (`rules-test/firestore.rules.test.mjs`) executes both cases:
 * an unassigned job's owner may raise, and a non-participant asserting the provider field cannot.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (relative) => readFileSync(new URL(`../../${relative}`, import.meta.url), "utf8");

/** The `match /sosIncidents/{incidentId}` block, extracted so an assertion cannot pass on another rule. */
function sosBlock() {
  const source = read("firestore.rules");
  // Anchor on the KEYWORD, not the full header: a comment above the block also mentions
  // `{incidentId}`, and matching that first slices a comment instead of a rule.
  const start = source.indexOf("match /sosIncidents/");
  assert.notEqual(start, -1, "the sosIncidents rule block is gone; re-point these tests");
  // Walk braces from the opening brace of the block so it ends where the block ends, not at the next
  // `match`. `depth` starts at 0 and the first character IS that opening brace, so the loop must count
  // it before testing for the close -- getting this wrong returns an empty slice, and an empty slice
  // makes `doesNotMatch` pass for the wrong reason.
  // The match HEADER contains braces (`{incidentId}`) AND its trailing comment mentions method names
  // with parentheses, so neither "first {" nor "first (" after the keyword is the block. The block's
  // opening brace is the LAST one on the header line; take that.
  const lineEnd = source.indexOf("\n", start);
  let depth = 0;
  let index = source.lastIndexOf("{", lineEnd);
  const bodyStart = index;
  for (; index < source.length; index += 1) {
    if (source[index] === "{") depth += 1;
    else if (source[index] === "}") {
      depth -= 1;
      if (depth === 0) break;
    }
  }
  assert.ok(index - bodyStart > 100, `sosIncidents block extraction looks wrong (${index - bodyStart} chars)`);
  return source.slice(bodyStart, index + 1);
}

test("the SOS read rule derives the provider from the job, not from the incident document", () => {
  const block = sosBlock();
  const readRule = block.slice(block.indexOf("allow read:"), block.indexOf("allow create:"));
  assert.match(
    readRule,
    /isJobParticipant\(\s*resource\.data\.jobId\s*\)/,
    "read access must be decided by the job document's assignment"
  );
  assert.doesNotMatch(
    readRule,
    /resource\.data\.assignedProviderUid\s*==/,
    "the client-supplied provider uid must not authorize a read -- it is forgeable and often absent"
  );
});

test("no sosIncidents rule compares a field that the client may write as null", () => {
  const block = sosBlock();
  // A comparison against a possibly-absent client field inside the CREATE path is the bug: a
  // missing key or a null is an evaluation error, so the write is denied rather than judged false.
  const createRule = block.slice(block.indexOf("allow create:"), block.indexOf("allow update:"));
  for (const field of ["assignedProviderUid", "jobOwnerUid", "postedByUid"]) {
    assert.doesNotMatch(
      createRule,
      new RegExp(`request\\.resource\\.data\\.${field}\\s*==`),
      `create must not compare ${field}: it is client-written and may be null on an unassigned job`
    );
  }
  assert.match(createRule, /isJobParticipant\(\s*request\.resource\.data\.jobId\s*\)/);
  assert.match(createRule, /exists\(/);
});

test("the client mirror does not send a null provider uid", () => {
  const source = read("app/src/main/java/com/example/data/remote/FirebaseService.kt");
  const start = source.indexOf("suspend fun syncSosIncidentToFirestore");
  assert.notEqual(start, -1, "the SOS mirror is gone; re-point these tests");
  const body = source.slice(start, source.indexOf("// ----", start) > start ? source.indexOf("// ----", start) : undefined);

  for (const field of ["assignedProviderUid", "assignedProviderId"]) {
    assert.match(
      body,
      new RegExp(`"${field}"\\s+to\\s+\\(incident\\.${field}\\s*\\?:\\s*""\\)`),
      `the mirror must send ${field} as "" when absent, matching syncJobToFirestore`
    );
    assert.doesNotMatch(
      body,
      new RegExp(`"${field}"\\s+to\\s+incident\\.${field}\\s*[,)]`),
      `${field} must not be sent raw: a Kotlin null reaches Firestore as a null field`
    );
  }
});

test("an unassigned job is a possible input, so the null case is reachable", () => {
  // If every SOS could only be raised on an assigned job, the null would be theoretical and the
  // argument above would be pedantry. It is not: raiseSos reads the provider straight off the job,
  // and a job in REQUESTED/QUOTED has none.
  const source = read("app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt");
  const start = source.indexOf("private suspend fun raiseSos(");
  assert.notEqual(start, -1, "raiseSos is gone; re-point these tests");
  const body = source.slice(start, start + 3000);
  assert.match(
    body,
    /assignedProviderUid\s*=\s*job\.assignedProviderUid/,
    "the incident takes the job's provider uid, which is null until a worker is assigned"
  );
});
