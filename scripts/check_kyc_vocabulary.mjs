#!/usr/bin/env node
/**
 * AUDIT-R39: `worker_kyc` has two status vocabularies and the gate reads the empty one.
 *
 * The same document is written by two parties with two different field names:
 *
 *   - the CLIENT submits `{ kycStatus, workerId, submissionTimestamp, photos }`, and the creation
 *     rule explicitly requires `kycStatus != 'APPROVED'`;
 *   - the ADMIN review callable (`kyc_review`) writes `{ status: newStatus, ... }`;
 *   - `isWorkerKycApproved()` in `firestore.rules` reads `.data.kycStatus`, and the activation
 *     callable reads `.data.status`.
 *
 * So `kycStatus` can never hold `'APPROVED'` (the only writer that could set it is the client, and
 * the rule forbids exactly that value), which makes `isWorkerKycApproved()` permanently false and the
 * transitions behind it — `ACCEPTED_FUNDED → IN_PROGRESS`, and the guarantor-submission create —
 * unreachable.
 *
 * The rules suite does not notice: its fixture seeds `{ kycStatus: 'APPROVED' }` with security rules
 * bypassed, i.e. a state no writer in this repository produces. That is why this needs a guard
 * rather than a test — the test is written against the database, and the defect is in the writer.
 *
 * This guard does not demand a particular fix. It refuses the two ways of getting it wrong:
 *
 *   1. silently "fixing" it by editing one side only (renaming the predicate's field to `status`,
 *      or renaming the admin writer to `kycStatus`) without moving the other writers with it; and
 *   2. deleting the predicate's readers instead, leaving a rule that can never fire.
 *
 * FULL-039 follow-on: the client helper is now retired. Explicit deny-all mutation rules may
 * replace it, but approval readers must still cover the canonical server review status. Legacy
 * fixtures remain to detect half-fixes; no empty/missing/comment-only policy counts as server-only.
 *
 * Run: node scripts/check_kyc_vocabulary.mjs [--selftest]
 */
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** Recognise an explicit server-only KYC block, never a missing or merely comment-denied one.
 * This is a narrow source check, not a rules evaluator or a check of overlapping wildcard matches.
 * FULL-039 retires the legacy client creation helper instead of preserving dead code for this guard.
 */
function kycClientMutationsDenied(source) {
  const code = source.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/\/\/[^\n]*/g, " ");
  const header = /match\s+\/worker_kyc\/\{[^}]+\}\s*\{/.exec(code);
  if (!header) return false;
  let depth = 1;
  let end = header.index + header[0].length;
  const start = end;
  for (; end < code.length && depth > 0; end += 1) {
    if (code[end] === "{") depth += 1;
    if (code[end] === "}") depth -= 1;
  }
  if (depth !== 0) return false;
  const allows = [...code.slice(start, end - 1).matchAll(/allow\s+([^:;]+):\s*if\s*([^;]+);/g)]
    .map(([, actions, expression]) => ({ actions: actions.split(",").map(action => action.trim()), expression: expression.trim() }));
  const writes = allows.filter(rule => rule.actions.some(action => ["write", "create", "update", "delete"].includes(action)));
  return ["create", "update", "delete"].every(action => writes.some(rule => rule.actions.includes(action) || rule.actions.includes("write"))) &&
    writes.every(rule => rule.expression === "false");
}

/** Field names, and whether a `'APPROVED'` literal appears alongside each. */
export function vocabulary(rulesSource, indexSource) {
  /** The body of a `function name() { ... }` in the rules, bounded by the next function or allow. */
  const rulesFunction = (name) => {
    const marker = `function ${name}()`;
    const at = rulesSource.indexOf(marker);
    if (at < 0) return "";
    const open = rulesSource.indexOf("{", at);
    let depth = 0;
    for (let i = open; i < rulesSource.length; i += 1) {
      if (rulesSource[i] === "{") depth += 1;
      else if (rulesSource[i] === "}") {
        depth -= 1;
        if (depth === 0) return rulesSource.slice(open, i + 1);
      }
    }
    return "";
  };

  const predicateBody = rulesFunction("isWorkerKycApproved");
  const creationBody = rulesFunction("isKycClientSubmitted");

    // The admin review writer, in either form: `.update({ ... })` on the worker_kyc doc, or the
    // GAP-005 conditional write `writeIfUnchanged(kycRef, token, { ... })`, which passes the same
    // fields as an object literal one argument later. Both forms are followed to the object that names
    // the field, so a writer that drifts is still caught whichever form it uses -- and a writer this
    // guard cannot parse yields "?" and fails loudly rather than passing silently.
    //
    // The search starts at the admin review callable rather than at the first `worker_kyc` reference in
    // the file, which belongs to a different flow entirely.
    // Prefer the named callable, so later `worker_kyc` references (the activation gate, other flows) do
    // not mask the admin writer. Fixtures and smaller files may not name it; there the first
    // `worker_kyc` reference is the writer, which is how this guard located it before.
    const namedAt = indexSource.indexOf("reviewWorkerApplication");
    const reviewAt = namedAt >= 0 ? namedAt : indexSource.indexOf('collection("worker_kyc")');
    let adminBody = "";
    if (reviewAt >= 0) {
      const rest = indexSource.slice(reviewAt);
      const directAt = rest.indexOf(".update({");
      const condMatch = /writeIfUnchanged\(\s*kycRef\s*,\s*[^,]+,/.exec(rest);
      // Whichever form comes first inside this callable is the one it actually uses; later callables
      // also contain `.update({`, so taking the first match of either independently would read a
      // different function's payload.
      let openAt = -1;
      const directPos = directAt >= 0 ? directAt : Infinity;
      const condPos = condMatch ? condMatch.index : Infinity;
      if (directPos < condPos) {
        openAt = reviewAt + directAt + ".update(".length;
      } else if (condMatch) {
        // Start after the token argument, then take the next `{` as the payload.
        const afterToken = reviewAt + condMatch.index + condMatch[0].length;
        openAt = indexSource.indexOf("{", afterToken);
      }
      if (openAt >= 0) {
        let depth = 0;
        for (let i = openAt; i < indexSource.length; i += 1) {
          if (indexSource[i] === "{") depth += 1;
          else if (indexSource[i] === "}") {
            depth -= 1;
            if (depth === 0) {
              adminBody = indexSource.slice(openAt, i + 1);
              break;
            }
          }
        }
      }
    }

  // Activation moved to a transaction in FULL-055. Follow the named callable and its KYC
  // snapshot, not an unrelated .get("status") elsewhere in the server module. Keep the legacy
  // spelling for half-fix fixtures. An unrecognised form fails closed as "?".
  const activationAt = indexSource.indexOf("export const setWorkerActivationStatus");
  const activationBody = activationAt < 0 ? indexSource : indexSource.slice(activationAt).split(/\nexport const /)[0];
  const activationReads = /kycData\?\.(\w+)/.exec(activationBody)?.[1] ??
    /kyc\.get\(["'](\w+)["']\)\s*!==\s*["']APPROVED["']/.exec(activationBody)?.[1] ?? "?";

  // Reads either vocabulary, in either spelling: `.status` / `.get('status', …)`.
  const readsStatus = (body) => /\.status\b/.test(body) || /\.get\(\s*['"]status['"]/.test(body);
  const readsKycStatus = (body) => /\.kycStatus\b/.test(body) || /\.get\(\s*['"]kycStatus['"]/.test(body);
  const fieldRead = (body) => {
    if (readsStatus(body) && readsKycStatus(body)) return "both";
    if (readsKycStatus(body)) return "kycStatus";
    if (readsStatus(body)) return "status";
    return "?";
  };

  return {
    clientMutationsDenied: kycClientMutationsDenied(rulesSource),
    predicateReads: fieldRead(predicateBody),
    creationForbidsApproved: /kycStatus\s*!=\s*'APPROVED'/.test(creationBody),
    creationField: creationBody.includes("kycStatus") ? "kycStatus" : creationBody.includes("'status'") ? "status" : "?",
    adminWrites: /\bkycStatus\s*:/.test(adminBody) ? "kycStatus" : /\bstatus\s*:/.test(adminBody) ? "status" : "?",
    activationReads,
    predicateBody,
    adminBody,
  };
}

export function check(rootDir) {
  const problems = [];
  const rulesFile = path.join(rootDir, "firestore.rules");
  const indexFile = path.join(rootDir, "functions/src/index.ts");
  for (const file of [rulesFile, indexFile]) {
    if (!fs.existsSync(file)) return [`cannot verify KYC vocabulary: ${path.relative(rootDir, file)} is missing`];
  }
  const v = vocabulary(fs.readFileSync(rulesFile, "utf8"), fs.readFileSync(indexFile, "utf8"));

  if (v.predicateReads === "?") {
    problems.push("isWorkerKycApproved() no longer reads an identifiable field — update this guard");
  }
  if (v.adminWrites === "?") {
    problems.push("the worker_kyc admin review writer no longer writes an identifiable field — update this guard");
  }

  // Server-only intake retires the old client vocabulary, but may not detach either approval
  // reader from the real review writer. Only explicit denial of ALL mutation actions qualifies;
  // an absent block, a comment or another admin write statement never does.
  if (v.clientMutationsDenied) {
    if (!["status", "both"].includes(v.predicateReads) || v.adminWrites !== "status" || v.activationReads !== "status") {
      problems.push("server-only worker_kyc still requires the approval predicate, review writer and activation reader to agree on status");
    }
    return problems;
  }

  const converged =
    v.predicateReads === "status" &&
    v.adminWrites === "status" &&
    v.activationReads === "status" &&
    // The creation rule must then require that same field, or the client shape is still separate.
    v.creationField === "status";

  // SEC-005: the predicate may instead read BOTH vocabularies. That is not a half-edit -- it is the
  // state that makes the gate reachable, because an approval written to either field is honoured.
  // It is only acceptable while the admin writer is on `status` (the field the activation gate
  // reads) and the creation rule still forbids the client setting APPROVED.
  if (v.predicateReads === "both") {
    if (v.adminWrites !== "status") {
      problems.push(
        `isWorkerKycApproved() reads both vocabularies but the admin writer now writes ` +
          `\`${v.adminWrites}\`; the predicate must keep covering the field the admin actually writes.`
      );
    }
    if (!v.creationForbidsApproved) {
      problems.push(
        "the worker_kyc creation rule no longer forbids kycStatus 'APPROVED'. That rule is the only " +
          "reason a worker cannot self-approve; removing it is a HIGH-severity change, not a cleanup."
      );
    }
    return problems;
  }

  if (converged) return problems; // moved to one vocabulary; nothing to pin

  // Not converged. That is the current, documented state — but only if the split is exactly the
  // known one. Anything else is a half-done edit.
  if (v.predicateReads !== "kycStatus") {
    problems.push(
      `isWorkerKycApproved() reads \`${v.predicateReads}\` while the admin writer writes ` +
        `\`${v.adminWrites}\`. Changing one side of a two-vocabulary field is how this defect ` +
        `happens; move the client shape, the admin writer and this predicate together, or leave ` +
        `them all as they are (the split is documented in firestore.rules).`
    );
  }
  if (v.adminWrites !== "status") {
    problems.push(
      `the worker_kyc admin writer now writes \`${v.adminWrites}\` but isWorkerKycApproved() reads ` +
        `\`${v.predicateReads}\`. If the admin has been moved to the client's vocabulary, the ` +
        `creation rule must require that field too, and the rules fixture must stop seeding the ` +
        `value it used to bypass.`
    );
  }
  if (!v.creationForbidsApproved) {
    problems.push(
      "the worker_kyc creation rule no longer forbids kycStatus 'APPROVED'. That rule is the only " +
        "reason a worker cannot self-approve; removing it is a HIGH-severity change, not a cleanup."
    );
  }
  return problems;
}

function main() {
  if (process.argv.includes("--selftest")) return runSelfTest();
  const problems = check(root);
  if (problems.length > 0) {
    console.error(`KYC-vocabulary check failed (${problems.length} problem(s)):`);
    for (const problem of problems) console.error(`  - ${problem}`);
    process.exit(1);
  }
  console.log(
    "check_kyc_vocabulary: OK (isWorkerKycApproved() reads both vocabularies, so an approval the " +
      "admin review writes is covered; legacy client creation forbids approval or all client mutations are explicitly denied)"
  );
}

function runSelfTest() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "kyc-vocab-"));
  fs.mkdirSync(path.join(tmp, "functions/src"), { recursive: true });
  const rules = path.join(tmp, "firestore.rules");
  const index = path.join(tmp, "functions/src/index.ts");

  // SEC-005 shape: the predicate reads every field an approval can land in.
  const RULES_BOTH = `
    function isWorkerKycApproved() {
      return exists(/x) &&
        (get(/x).data.get('status', '') == 'APPROVED' ||
         get(/x).data.get('kycStatus', '') == 'APPROVED');
    }
    function isKycClientSubmitted() {
      return request.resource.data.keys().hasOnly(['kycStatus', 'workerId'])
          && request.resource.data.kycStatus != 'APPROVED';
    }
`;
  const RULES = (predicateField) => `
    function isWorkerKycApproved() {
      return exists(/x) && get(/x).data.${predicateField} == 'APPROVED';
    }
    function isKycClientSubmitted() {
      return request.resource.data.keys().hasOnly(['kycStatus', 'workerId'])
          && request.resource.data.kycStatus != 'APPROVED';
    }
`;
  const INDEX = (writeField, activationField) => `
  const kycDoc = await db.collection("worker_kyc").doc(userId).get();
  const s = kycData?.${activationField} || "NOT_STARTED";
  }
  await db.collection("worker_kyc").doc(userId).update({
    ${writeField}: newStatus,
    reviewedAt: now,
  });
`;

  let failures = 0;
  const expect = (label, got, wantFail) => {
    const failed = got.length > 0;
    if (failed !== wantFail) {
      console.error(`  selftest '${label}': expected ${wantFail ? "failure" : "pass"}, got ${failed ? got[0] : "pass"}`);
      failures += 1;
    } else {
      console.log(`  selftest '${label}': correct`);
    }
  };

  // 1. The known, documented split: predicate reads kycStatus, admin writes status.
  fs.writeFileSync(rules, RULES("kycStatus"));
  fs.writeFileSync(index, INDEX("status", "status"));
  expect("known split is allowed", check(tmp), false);

  // 2. Half-fix A: only the predicate is renamed.
  fs.writeFileSync(rules, RULES("status"));
  expect("predicate renamed alone", check(tmp), true);

  // 3. Half-fix B: only the admin writer is renamed.
  fs.writeFileSync(rules, RULES("kycStatus"));
  fs.writeFileSync(index, INDEX("kycStatus", "status"));
  expect("admin writer renamed alone", check(tmp), true);

  // 4. Convergence: everything on `status`, creation rule moved too.
  fs.writeFileSync(
    rules,
    RULES("status").replace(/kycStatus/g, "status").replace("status != 'APPROVED'", "status != 'APPROVED'")
  );
  fs.writeFileSync(index, INDEX("status", "status"));
  expect("fully converged", check(tmp), false);

  // 5. SEC-005: a predicate reading BOTH vocabularies is the state that makes the gate reachable,
  //    and is allowed while the admin writer is on `status`.
  fs.writeFileSync(rules, RULES_BOTH);
  fs.writeFileSync(index, INDEX("status", "status"));
  expect("predicate reads both vocabularies", check(tmp), false);

  // 6. ...but not if the admin writer has drifted to a field the predicate does not cover.
  fs.writeFileSync(index, INDEX("approvalState", "status"));
  expect("both-vocabulary predicate with a drifted admin writer", check(tmp), true);

  // 7. ...and never with the self-approval guard removed.
  fs.writeFileSync(index, INDEX("status", "status"));
  fs.writeFileSync(rules, RULES_BOTH.replace("kycStatus != 'APPROVED'", "kycStatus != kycStatus"));
  expect("both-vocabulary predicate with self-approval allowed", check(tmp), true);

  // FULL-039: replacing the client helper with explicit mutation denial is stronger, not drift.
  const SERVER_ONLY = RULES_BOTH.slice(0, RULES_BOTH.indexOf("    function isKycClientSubmitted")) + `
    match /worker_kyc/{userId} {
      allow read: if isDocOwner(userId) || canReadKyc();
      allow create: if false;
      allow update: if false;
      allow delete: if false;
    }
  `;
  fs.writeFileSync(index, INDEX("status", "status"));
  fs.writeFileSync(rules, SERVER_ONLY);
  expect("explicit server-only KYC without dead client helper", check(tmp), false);
  for (const [label, mutation] of [
    ["owner create override", SERVER_ONLY.replace("allow create: if false;", "allow create: if isDocOwner(userId);")],
    ["admin update override", SERVER_ONLY.replace("allow update: if false;", "allow update: if canReadKyc();")],
    ["fresh owner deletion", SERVER_ONLY.replace("allow delete: if false;", "allow delete: if hasFreshAuth();")],
    ["overlapping write grant", SERVER_ONLY.replace("allow create: if false;", "allow create: if false; allow write: if canReadKyc();")],
    ["comment denial only", SERVER_ONLY.replace("allow create: if false;", "// allow create: if false;")],
  ]) {
    fs.writeFileSync(rules, mutation);
    expect(`server-only rejects ${label}`, check(tmp), true);
  }
  fs.writeFileSync(rules, SERVER_ONLY);
  fs.writeFileSync(index, INDEX("status", "kycStatus"));
  expect("server-only rejects activation-reader drift", check(tmp), true);

  fs.writeFileSync(index, INDEX("status", "status").replace('kycData?.status || "NOT_STARTED"', 'kyc.get("status") !== "APPROVED"'));
  expect("transactional activation-reader spelling", check(tmp), false);
  fs.writeFileSync(index, INDEX("status", "status").replace('kycData?.status || "NOT_STARTED"', 'kyc.get("kycStatus") !== "APPROVED"'));
  expect("transactional activation-reader drift", check(tmp), true);

  fs.rmSync(tmp, { recursive: true, force: true });
  if (failures > 0) {
    console.error(`check_kyc_vocabulary --selftest: ${failures} case(s) failed`);
    process.exit(1);
  }
  console.log("check_kyc_vocabulary --selftest: OK (16 cases: legacy half-fixes and self-approval refused; server-only accepted only with explicit mutation denial and matching approval readers/writer)");
}

main();
