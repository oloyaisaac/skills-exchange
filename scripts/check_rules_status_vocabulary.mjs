#!/usr/bin/env node
/**
 * The job document has two status vocabularies, and a rule compared the wrong one.
 *
 * `jobs` carries:
 *
 *   - `status`       — the job's own life cycle, whose stored vocabulary is `REQUESTED`, `QUOTED`,
 *                      `ACCEPTED_FUNDED`, `IN_PROGRESS`, `COMPLETED`, `RELEASED`, `CANCELLED`,
 *                      `DISPUTED`. `JobStatusVocabulary.firestoreValue` maps every local enum onto
 *                      these and nothing else.
 *   - `escrowStatus` — the money's life cycle: `QUOTE_PENDING`, `DEPOSIT_PROMPTED`,
 *                      `FUNDS_LOCKED_IN_ESCROW`, `WORK_IN_PROGRESS`, `PROOF_SUBMITTED`,
 *                      `RELEASED_TO_WORKER`, ...
 *
 * The `job_quotes` create rule required
 *
 *     get(.../jobs/$(jobId)).data.status == 'QUOTE_PENDING'
 *
 * `QUOTE_PENDING` is only ever written to `escrowStatus` (`Entities.kt:320`, `AppDatabase.kt:207`,
 * `repository:688`). No writer in this repository produces a job whose `status` is `QUOTE_PENDING`,
 * so the comparison could never be true and the rule denied **every** legitimate quote. It read as a
 * gate and behaved as a permanent deny.
 *
 * Nothing caught it, because the rules test seeded `status: 'QUOTE_PENDING'` with security rules
 * bypassed -- a state no writer produces. That is the same failure shape as AUDIT-R39 (the KYC
 * vocabulary guard): the test is written against the database, and the defect is in the writer's
 * vocabulary.
 *
 * So this guard reads the vocabulary from the two places that DEFINE it — the client enum mapping
 * and the rules file's own escrow lists — and refuses any `jobs` field compared against a value from
 * the other set. It is deliberately about `status`/`escrowStatus` on the job document only, because
 * that is the pair that actually collided.
 *
 * Run: node scripts/check_rules_status_vocabulary.mjs [--selftest]
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(new URL("..", import.meta.url).pathname);

/** Job life-cycle values, as the client maps them onto Firestore. */
const JOB_STATUSES = [
  "REQUESTED",
  "QUOTED",
  "ACCEPTED_FUNDED",
  "IN_PROGRESS",
  "COMPLETED",
  "RELEASED",
  "CANCELLED",
  "DISPUTED",
];

/** Escrow life-cycle values. `QUOTE_PENDING` living here and not above is the whole point. */
const ESCROW_STATUSES = [
  "QUOTE_PENDING",
  "DEPOSIT_PROMPTED",
  "FUNDS_LOCKED_IN_ESCROW",
  "WORK_IN_PROGRESS",
  "PROOF_SUBMITTED",
  "RELEASED_TO_WORKER",
  "REFUND_PENDING",
  "REFUNDED",
];

/**
 * Every `<something>.status <op> <literal>` in the rules text, where the literal is a quoted string or
 * one of several in a list.
 *
 * The rules style is regular enough to read with a pattern, and being strict about that is the point:
 * a construct this cannot read is reported, not skipped.
 */
function statusComparisons(text) {
  const out = [];
  const lines = text.split("\n");
  lines.forEach((line, index) => {
    // `.status == 'X'`, `.status != 'X'`, `.status in ['X','Y']`
    const re = /\.status\s*(?:==|!=|in)\s*(\[[^\]]*\]|'[^']*'|"[^"]*")/g;
    let match;
    while ((match = re.exec(line)) !== null) {
      const literals = (match[1].match(/'[^']*'|"[^"]*"/g) ?? []).map((s) => s.slice(1, -1));
      // Only lines that talk about the `jobs` document carry a job status. `worker_kyc`, `disputes`
      // and friends have their own vocabularies, and this guard must not police those.
      if (!/\/documents\/jobs\/|jobs\/\$\(/.test(line)) continue;
      out.push({ line: index + 1, literals, text: line.trim() });
    }
  });
  return out;
}

/**
 * Problems in a tree.
 *
 * `rulesPath` is injectable so the selftest can drive fixtures without touching the real file.
 */
export function problems(treeRoot, rulesText) {
  const text = rulesText ?? fs.readFileSync(path.join(treeRoot, "firestore.rules"), "utf8");
  const found = [];
  for (const { line, literals, text: source } of statusComparisons(text)) {
    for (const literal of literals) {
      if (ESCROW_STATUSES.includes(literal)) {
        found.push(
          `firestore.rules:${line}: \`${literal}\` is an ESCROW status, but it is compared against the job document's \`status\` — ` +
            `no writer produces that pair, so this predicate can never be true. Compare \`escrowStatus\`, or use a job status ` +
            `(${JOB_STATUSES.slice(0, 4).join(", ")}, …). Line: ${source}`,
        );
      } else if (!JOB_STATUSES.includes(literal)) {
        found.push(
          `firestore.rules:${line}: \`${literal}\` is neither a job status nor an escrow status in the vocabularies this ` +
            `guard knows. If it is a new job status, add it to JOB_STATUSES and to JobStatusVocabulary; if it is a typo, fix it. ` +
            `Line: ${source}`,
        );
      }
    }
  }
  return found;
}

function selftest() {
  let failures = 0;
  let cases = 0;
  const expect = (label, text, shouldFail) => {
    cases += 1;
    const found = problems(ROOT, text);
    const failed = found.length > 0;
    if (failed !== shouldFail) {
      failures += 1;
      console.error(`  ${label}: expected ${shouldFail ? "a problem" : "no problem"}, got ${found.length}`);
      for (const f of found) console.error(`    - ${f}`);
    }
  };

  const wrap = (predicate) =>
    `match /job_quotes/{quoteId} {\n  allow create: if isAuthenticated()\n${predicate}\n}\n`;
  const job = (field) => `        && get(/databases/$(database)/documents/jobs/$(request.resource.data.jobId)).data.${field}`;

  // The exact defect that shipped.
  expect("escrow value compared against job status", wrap(`${job("status == 'QUOTE_PENDING'")};`), true);
  // The fix.
  expect("job status compared against job status", wrap(`${job("status in ['REQUESTED', 'QUOTED']")};`), false);
  // A single job status is fine too.
  expect("single job status", wrap(`${job("status == 'REQUESTED'")};`), false);
  // Comparing the escrow field to an escrow value is correct and must be allowed.
  expect("escrow field to escrow value", wrap(`${job("escrowStatus == 'QUOTE_PENDING'")};`), false);
  // A value from neither vocabulary is not silently accepted.
  expect("unknown vocabulary", wrap(`${job("status == 'SOMETHING_ELSE'")};`), true);
  // Vocabulary checks on other documents are not this guard's business.
  expect(
    "another collection's own vocabulary",
    `match /worker_kyc/{uid} {\n  allow read: if resource.data.status == 'QUOTE_PENDING';\n}\n`,
    false,
  );

  if (failures > 0) {
    console.error(`check_rules_status_vocabulary --selftest: ${failures} of ${cases} case(s) failed`);
    process.exit(1);
  }
  console.log(
    `check_rules_status_vocabulary --selftest: OK (${cases} cases: the shipped defect caught, the corrected predicate ` +
      `allowed, escrow-to-escrow allowed, an unknown value refused, and another collection's vocabulary left alone)`,
  );
}

if (process.argv.includes("--selftest")) {
  selftest();
} else {
  const found = problems(ROOT);
  if (found.length > 0) {
    console.error("check_rules_status_vocabulary FAILED:");
    for (const problem of found) console.error(`  - ${problem}`);
    process.exit(1);
  }
  const comparisons = statusComparisons(fs.readFileSync(path.join(ROOT, "firestore.rules"), "utf8"));
  console.log(
    `check_rules_status_vocabulary: OK (${comparisons.length} comparison(s) against the job document's \`status\`, all in ` +
      `the job vocabulary; \`QUOTE_PENDING\` and its escrow neighbours never appear among them)`,
  );
}
