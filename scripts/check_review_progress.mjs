#!/usr/bin/env node
/**
 * R30: the audit's own progress line must be derived from its own table.
 *
 * `audit/REVIEW_INDEX.md` ends with:
 *
 *     **Progress:** 11 of 30 `REPORT VERIFIED` · 0 `IN PROGRESS` · 19 `NOT STARTED`
 *
 * The table above it held 24 verified. It had drifted for fifteen reviews, because the status row is
 * edited by hand at the end of each review and the summary line is not — so the one sentence a reader
 * checks to see whether the audit is finished was the one sentence nothing maintained.
 *
 * That is the exact failure this audit keeps finding in the product: a status artefact that describes
 * a state nobody re-derives. It would be an odd omission to leave it in the audit itself.
 *
 * Usage: node scripts/check_review_progress.mjs [--selftest]
 */
import fs from "node:fs";

const INDEX = "audit/REVIEW_INDEX.md";

/**
 * Count the status column of the reviewer table.
 * @param {string} markdown
 * @returns {{verified:number, investigation:number, notStarted:number, total:number}|null}
 */
export function tally(markdown) {
  const counts = { verified: 0, investigation: 0, notStarted: 0, total: 0 };
  for (const line of markdown.split("\n")) {
    const match = /^\|\s*(\d+)\s*\|([^|]*)\|([^|]*)\|/.exec(line);
    if (!match) continue;
    counts.total++;
    const status = match[3].replace(/\*/g, "").trim().toUpperCase();
    if (status === "REPORT VERIFIED") counts.verified++;
    else if (status === "INVESTIGATION COMPLETE") counts.investigation++;
    else if (status === "NOT STARTED") counts.notStarted++;
  }
  return counts.total === 0 ? null : counts;
}

/**
 * Compare the stated progress line against the table.
 * @param {string} markdown
 * @returns {string[]} problems
 */
export function audit(markdown) {
  const counts = tally(markdown);
  if (counts === null) return ["REVIEW_INDEX.md has no reviewer table to count"];

  // The line may or may not carry an `INVESTIGATION COMPLETE` segment, so read each count by the
  // label that follows it rather than by position. A count is "the number before its own label".
  const progress = /^\*\*Progress:\*\*(.*)$/m.exec(markdown);
  if (!progress) return ["REVIEW_INDEX.md no longer states a progress line"];

  // The line is a list of "N `LABEL`" segments separated by "·", and one segment may read
  // "N of M `LABEL`". Split on the separator so a segment's own label decides which segment it is.
  const segments = progress[1].split("·");
  const countFor = (label) => {
    for (const segment of segments) {
      if (!segment.includes("`" + label + "`")) continue;
      const pair = /(\d+)\s*of\s*(\d+)/.exec(segment);
      const single = /(\d+)/.exec(segment);
      const found = pair === null ? single : pair;
      return found === null ? null : Number(found[1]);
    }
    return null;
  };

  const statedVerified = countFor("REPORT VERIFIED");
  const statedNotStarted = countFor("NOT STARTED");
  const totals = [...progress[1].matchAll(/\bof\s+(\d+)/g)];
  const statedTotal = totals.length === 0 ? null : Number(totals[totals.length - 1][1]);
  if (statedVerified === null || statedNotStarted === null || statedTotal === null) {
    return ["REVIEW_INDEX.md's progress line does not state verified/total/not-started"];
  }

  const problems = [];

  if (statedVerified !== counts.verified) {
    problems.push(`progress line says ${statedVerified} verified, the table holds ${counts.verified}`);
  }
  if (statedTotal !== counts.total) {
    problems.push(`progress line says ${statedTotal} reviews, the table has ${counts.total} rows`);
  }
  if (statedNotStarted !== counts.notStarted) {
    problems.push(`progress line says ${statedNotStarted} not started, the table has ${counts.notStarted}`);
  }

  // Every reviewer 1..30 should be present exactly once, or the totals mean nothing.
  const seen = new Map();
  for (const line of markdown.split("\n")) {
    const match = /^\|\s*(\d+)\s*\|/.exec(line);
    if (match) seen.set(match[1], (seen.get(match[1]) ?? 0) + 1);
  }
  for (const [number, times] of seen) {
    if (times > 1) problems.push(`reviewer ${number} appears ${times} times in the index`);
  }
  const missing = [];
  for (let i = 1; i <= counts.total; i++) if (!seen.has(String(i))) missing.push(i);
  if (missing.length) problems.push(`the index has no row for reviewer(s) ${missing.join(", ")}`);

  return problems;
}

// ---------------------------------------------------------------- selftest

function selftest() {
  const fails = [];
  const check = (label, markdown, wantProblems) => {
    const got = audit(markdown).length;
    const bad = wantProblems ? got === 0 : got !== 0;
    if (bad) fails.push(`${label}: expected ${wantProblems ? "problems" : "none"}, got ${got}`);
  };

  const row = (n, status) => `| ${n} | Area ${n} | ${status} | \`audit/REVIEWER_${n}.md\` |`;
  const footer = (v, t, p, n) =>
    `\n**Progress:** ${v} of ${t} \`REPORT VERIFIED\` · ${p} \`IN PROGRESS\` · ${n} \`NOT STARTED\`\n`;

  const consistent = [row(1, "**REPORT VERIFIED**"), row(2, "NOT STARTED")].join("\n") + footer(1, 2, 0, 1);
  check("a consistent index passes", consistent, false);

  const stale = [row(1, "**REPORT VERIFIED**"), row(2, "NOT STARTED")].join("\n") + footer(1, 2, 0, 1);
  check("a consistent index passes (control)", stale, false);

  const wrongVerified = [row(1, "**REPORT VERIFIED**"), row(2, "**REPORT VERIFIED**")].join("\n") + footer(1, 2, 0, 0);
  check("an understated verified count is caught", wrongVerified, true);

  const wrongTotal = [row(1, "**REPORT VERIFIED**")].join("\n") + footer(1, 2, 0, 1);
  check("a wrong total is caught", wrongTotal, true);

  const duplicate = [row(1, "**REPORT VERIFIED**"), row(1, "NOT STARTED")].join("\n") + footer(1, 2, 0, 1);
  check("a duplicated reviewer row is caught", duplicate, true);

  const gap = [row(1, "**REPORT VERIFIED**"), row(3, "NOT STARTED")].join("\n") + footer(1, 2, 0, 1);
  check("a missing reviewer row is caught", gap, true);

  check("an index with no table is caught", "no table here", true);

  if (fails.length) {
    for (const f of fails) console.error("  FAIL " + f);
    console.error(`check_review_progress --selftest: ${fails.length} failed`);
    process.exit(1);
  }
  console.log("check_review_progress --selftest: OK (consistent, understated, wrong total, duplicate, gap, empty)");
}

// ---------------------------------------------------------------- main

if (process.argv.includes("--selftest")) {
  selftest();
} else if (!fs.existsSync(INDEX)) {
  console.error(`check_review_progress: ${INDEX} is missing`);
  process.exit(1);
} else {
  const problems = audit(fs.readFileSync(INDEX, "utf8"));
  if (problems.length) {
    for (const p of problems) console.error(`  ${p}`);
    console.error(`\ncheck_review_progress: ${problems.length} problem(s) with the audit's own progress line`);
    process.exit(1);
  }
  const counts = tally(fs.readFileSync(INDEX, "utf8"));
  console.log(
    `check_review_progress: OK (${counts.verified} of ${counts.total} verified, ${counts.investigation} investigation complete, ${counts.notStarted} not started)`
  );
}
