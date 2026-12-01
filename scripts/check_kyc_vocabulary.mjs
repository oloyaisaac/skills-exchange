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
 * Run: node scripts/check_kyc_vocabulary.mjs [--selftest]
 */
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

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

  // The admin review writer: `.update({ ... })` on the worker_kyc doc.
  const adminAt = indexSource.indexOf('collection("worker_kyc")');
  let adminBody = "";
  if (adminAt >= 0) {
    const rest = indexSource.slice(adminAt);
    const updateAt = rest.indexOf(".update({");
    if (updateAt >= 0) {
      const open = adminAt + updateAt + ".update(".length;
      let depth = 0;
      for (let i = open; i < indexSource.length; i += 1) {
        if (indexSource[i] === "{") depth += 1;
        else if (indexSource[i] === "}") {
          depth -= 1;
          if (depth === 0) {
            adminBody = indexSource.slice(open, i + 1);
            break;
          }
        }
      }
    }
  }

  // The activation gate: the read of the same document followed by the field it consults.
  let activationReads = "?";
  for (const line of indexSource.split("\n")) {
    const match = /kycData\?\.(\w+)/.exec(line);
    if (match) {
      activationReads = match[1];
      break;
    }
  }

  const fieldRead = (body) => (body.includes(".kycStatus") ? "kycStatus" : body.includes(".status") ? "status" : "?");

  return {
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

  const converged =
    v.predicateReads === "status" &&
    v.adminWrites === "status" &&
    v.activationReads === "status" &&
    // The creation rule must then require that same field, or the client shape is still separate.
    v.creationField === "status";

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
    "check_kyc_vocabulary: OK (the two vocabularies are unchanged and the split is documented; " +
      "isWorkerKycApproved() is unreachable until they converge)"
  );
}

function runSelfTest() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "kyc-vocab-"));
  fs.mkdirSync(path.join(tmp, "functions/src"), { recursive: true });
  const rules = path.join(tmp, "firestore.rules");
  const index = path.join(tmp, "functions/src/index.ts");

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

  fs.rmSync(tmp, { recursive: true, force: true });
  if (failures > 0) {
    console.error(`check_kyc_vocabulary --selftest: ${failures} case(s) failed`);
    process.exit(1);
  }
  console.log("check_kyc_vocabulary --selftest: OK (4 cases: both half-fixes caught, convergence allowed)");
}

main();
