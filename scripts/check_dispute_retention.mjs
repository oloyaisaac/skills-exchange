#!/usr/bin/env node
/**
 * REM-037: a complaint must outlive the account it is about.
 *
 * The bug this guards against was a single line in `QUERY_DELETIONS`: `disputes` listed by
 * `reportedUserId` as well as `reportedBy`. That one entry meant deleting an account destroyed every
 * complaint filed **against** it -- so a worker with complaints could close their account and take the
 * complaints with them, and the arbitration history of a job disappeared with whoever deleted first.
 *
 * It is the kind of line that looks like thoroughness. A purge list is *supposed* to be complete, and
 * adding a collection to it reads as diligence; the question of whether the row is the departing
 * person's data or somebody else's is not answered by the list, and no test observed the difference.
 *
 * Three things are pinned, because any one of them alone can be true while the record is still lost:
 *   1. `disputes` is not in the delete list, by either field.
 *   2. The deletion path calls the redaction, rather than merely not deleting.
 *   3. The published erasure checklist and the retention notice describe the redaction, so the document
 *      the user can read does not claim a deletion the code does not perform.
 */
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import * as fs from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const DELETION = "functions/src/accountDeletion.ts";
const DISPUTE_MODULE = "functions/src/disputeRetention.ts";
const CALLABLE = "functions/src/index.ts";
const DSAR = "docs/privacy/DSAR.md";

function check(root = process.cwd()) {
  const problems = [];
  const read = (file) => {
    try {
      return readFileSync(`${root}/${file}`, "utf8");
    } catch {
      problems.push(`${file} is missing, so dispute retention cannot be checked`);
      return "";
    }
  };

  const deletion = read(DELETION);
  const disputeModule = read(DISPUTE_MODULE);
  const callable = read(CALLABLE);
  const dsar = read(DSAR);

  // 1. Not deleted, by either field. Parsed rather than grepped so a comment naming `disputes` does not
  //    pass for a rule that deletes it -- or fail for one that does not.
  const ruleBlock = /QUERY_DELETIONS\s*=\s*\[([\s\S]*?)\]\s*as const/.exec(deletion);
  if (ruleBlock === null) {
    problems.push(`${DELETION}: QUERY_DELETIONS could not be read, so the purge list is unverified`);
  } else {
    for (const match of ruleBlock[1].matchAll(/collection:\s*"([^"]+)"\s*,\s*field:\s*"([^"]+)"/g)) {
      if (match[1] === "disputes") {
        problems.push(
          `${DELETION}: disputes are purged by "${match[2]}". A dispute is a record about the job and ` +
            `the other party, not only about the departing account — redact it instead`
        );
      }
    }
  }

  // 2. Redaction actually happens in the deletion path.
  if (!/redactDisputeForDeletion\(/.test(callable)) {
    problems.push(`${CALLABLE}: deleteMyAccount does not call redactDisputeForDeletion`);
  }
  if (!/"disputes"\)\s*\.where\(field/.test(callable)) {
    problems.push(`${CALLABLE}: the deletion path never queries disputes, so nothing is redacted`);
  }
  if (!/disputesRedactionPending/.test(callable)) {
    problems.push(
      `${CALLABLE}: a failed redaction is not counted. Unfinished erasure that is not counted reads as a clean deletion`
    );
  }

  // 3. The documents the user reads agree with the code.
  if (!/redactDisputeForDeletion|REDACTED/.test(disputeModule)) {
    problems.push(`${DISPUTE_MODULE}: the redaction helper is missing`);
  }
  if (!/Redact -- not delete -- disputes/.test(deletion)) {
    problems.push(`${DELETION}: the erasure checklist does not describe the redaction step`);
  }
  if (!/Complaint and dispute records/.test(dsar)) {
    problems.push(`${DSAR}: the retained-categories table does not list complaint records`);
  }

  return problems;
}

function selftest() {
  const goodDeletion = `export const QUERY_DELETIONS = [
    { collection: "guarantors", field: "workerKycId" },
  ] as const;
  "Redact -- not delete -- disputes on either side"`;
  const goodCallable = `db.collection("disputes").where(field, "==", uid);
    redactDisputeForDeletion(doc.data(), uid);
    let disputesRedactionPending = 0;`;
  const goodModule = `export const REDACTED = "[deleted account]";`;
  const goodDsar = `| Complaint and dispute records | 7 years |`;

  const cases = [
    {
      name: "a correct tree passes",
      deletion: goodDeletion,
      callable: goodCallable,
      module: goodModule,
      dsar: goodDsar,
      expect: 0,
    },
    {
      name: "purging disputes by reportedUserId fails",
      deletion: `export const QUERY_DELETIONS = [
        { collection: "disputes", field: "reportedUserId" },
      ] as const;
      "Redact -- not delete -- disputes"`,
      callable: goodCallable,
      module: goodModule,
      dsar: goodDsar,
      expect: 1,
    },
    {
      name: "not deleting but also not redacting fails",
      deletion: goodDeletion,
      callable: `// nothing here`,
      module: goodModule,
      dsar: goodDsar,
      expect: 3,
    },
    {
      name: "a failed redaction that is not counted fails",
      deletion: goodDeletion,
      callable: `db.collection("disputes").where(field, "==", uid);
        redactDisputeForDeletion(doc.data(), uid);`,
      module: goodModule,
      dsar: goodDsar,
      expect: 1,
    },
    {
      name: "a DSAR that omits complaint records fails",
      deletion: goodDeletion,
      callable: goodCallable,
      module: goodModule,
      dsar: `| Payment records | 7 years |`,
      expect: 1,
    },
  ];

  let failures = 0;
  for (const testCase of cases) {
    const dir = mkdtempSync(path.join(tmpdir(), "dispute-retention-"));
    const write = (file, content) => {
      mkdirSync(path.join(dir, file).replace(/\/[^/]+$/, ""), { recursive: true });
      writeFileSync(path.join(dir, file), content);
    };
    write(DELETION, testCase.deletion);
    write(CALLABLE, testCase.callable);
    write(DISPUTE_MODULE, testCase.module);
    write(DSAR, testCase.dsar);
    const found = check(dir).length;
    const ok = found === testCase.expect;
    if (!ok) failures += 1;
    console.log(`  ${ok ? "ok  " : "FAIL"} ${testCase.name} (expected ${testCase.expect}, got ${found})`);
  }
  if (failures > 0) {
    console.error(`check_dispute_retention selftest: ${failures} case(s) wrong`);
    process.exit(1);
  }
  console.log("check_dispute_retention selftest: OK");
}

if (process.argv.includes("--selftest")) selftest();
else {
  const problems = check();
  if (problems.length > 0) {
    for (const problem of problems) console.error(`  ✖ ${problem}`);
    console.error(`\ncheck_dispute_retention: ${problems.length} problem(s)`);
    process.exit(1);
  }
  console.log(
    "Dispute-retention check passed: disputes are redacted rather than purged, a failed redaction counts " +
      "as pending, and the erasure checklist and DSAR table describe what the code does."
  );
}
