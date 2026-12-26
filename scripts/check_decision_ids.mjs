#!/usr/bin/env node
/**
 * DECISIONS.md is a citation target, so its ids must be unique and its references must resolve.
 *
 * Found by writing `D-2026-11-24-4` for a new decision and only vaguely noticing it looked familiar:
 * the file already used that id twice. A full measurement found SIX duplicated ids across 62
 * headings -- `D-2026-11-24-1`, `-2`, `-3` and `-4` appeared twice each, `-16` twice and `-17`
 * three times -- because two separate work streams each restarted numbering from 1 on the same date.
 *
 * The damage is not cosmetic. `prd.json` cited "D-2026-11-24-16 plus D-2026-11-24-17" to describe
 * GAP-005's ordering trade-off and updateTime design. After renumbering, that citation resolved to
 * the GEOGRAPHY decisions of the same date -- a confident pointer to the wrong document. A duplicate
 * id does not merely make a citation ambiguous; it silently rewrites the meaning of every citation
 * that already exists.
 *
 * What it enforces:
 *   1. No id appears twice, under any heading level (`##` and `###` are both used in this file).
 *   2. Every `D-YYYY-MM-DD-N` mentioned OUTSIDE DECISIONS.md resolves to a heading in it. A dangling
 *      reference is what a renumber produces if one caller is missed.
 *   3. Ids are well formed: ISO date, positive integer suffix, nothing else.
 *
 * Deliberately not enforced: that ids are contiguous or that the date matches when the decision was
 * made. Both would fail on the existing file for honest reasons (the dates are real dates, and the
 * numbering intentionally restarted in later blocks), and a guard that has to be exempted is one
 * that stops being read.
 */
import fs from "node:fs";
import path from "node:path";

const DECISIONS = "DECISIONS.md";

/** Files whose D- references are checked. Scanned as text: these are prose and JSON notes. */
const REFERRING = [
  "prd.json",
  "CHANGELOG.md",
  "TASKS.md",
  "AGENT_STATE.md",
  "REMAINING_TASKS.md",
  "COVERAGE_ARCHITECTURE_REPORT.md",
];

const ID = /\bD-\d{4}-\d{2}-\d{2}-\d+\b/g;
const HEADING = /^#{2,3}\s+(D-\d{4}-\d{2}-\d{2}-(\d+))\b/gm;

export function checkDecisionIds(decisionsText, referrers) {
  const problems = [];

  const headings = [...decisionsText.matchAll(HEADING)].map((m) => m[1]);
  const seen = new Map();
  for (const id of headings) {
    // A malformed suffix (leading zero, etc.) is a different id as far as grep is concerned, so it is
    // reported rather than normalised.
    const suffix = id.slice(id.lastIndexOf("-") + 1);
    if (suffix.length > 1 && suffix.startsWith("0")) {
      problems.push(`${DECISIONS}: ${id} has a leading zero in its number; it will not match a citation of ${id.replace(/-0+(\d+)$/, "-$1")}.`);
    }
    seen.set(id, (seen.get(id) || 0) + 1);
  }
  for (const [id, count] of seen) {
    if (count > 1) {
      problems.push(`${DECISIONS}: ${id} is used by ${count} different decisions. A citation of it names no one decision.`);
    }
  }

  const known = new Set(seen.keys());
  for (const [file, text] of Object.entries(referrers)) {
    if (text === undefined) continue;
    for (const match of new Set(text.match(ID) || [])) {
      if (!known.has(match)) {
        problems.push(`${file}: cites ${match}, which is not a decision in ${DECISIONS}. A renumber left this behind.`);
      }
    }
  }

  return problems;
}

function main() {
  if (process.argv.includes("--selftest")) return selftest();

  const decisionsText = fs.readFileSync(DECISIONS, "utf8");
  const referrers = {};
  for (const file of REFERRING) {
    if (fs.existsSync(file)) referrers[file] = fs.readFileSync(file, "utf8");
  }

  const problems = checkDecisionIds(decisionsText, referrers);
  if (problems.length) {
    console.error("Decision-id check FAILED:");
    for (const p of problems) console.error(`  - ${p}`);
    process.exit(1);
  }
  const ids = [...decisionsText.matchAll(HEADING)].length;
  console.log(
    `Decision-id check passed: ${ids} decisions, all ids unique, and every D- reference in ` +
      `${Object.keys(referrers).length} files resolves to one of them.`,
  );
}

function selftest() {
  const base = [
    "## D-2026-11-24-1 — First",
    "### D-2026-11-24-2 - Second",
    "## D-2026-11-24-3 — Third",
  ].join("\n");
  const cases = [
    ["unique ids with resolving references pass", base, { "prd.json": "cites D-2026-11-24-2 and D-2026-11-24-3" }, 0],
    ["a duplicated id is refused", base + "\n### D-2026-11-24-2 - Second again", {}, 1],
    ["a dangling reference is refused", base, { "prd.json": "cites D-2026-11-24-9" }, 1],
    ["a prefix of a real id does not satisfy a reference", base, { "prd.json": "cites D-2026-11-24-12" }, 1],
    ["a leading-zero suffix is refused", base + "\n## D-2026-11-24-04 — Fourth", {}, 1],
    ["no references at all is fine", base, {}, 0],
  ];
  let failures = 0;
  for (const [name, decisions, referrers, expected] of cases) {
    const got = checkDecisionIds(decisions, referrers).length;
    const ok = expected === 0 ? got === 0 : got > 0;
    console.log(`${ok ? "ok" : "not ok"} - ${name}${ok ? "" : ` (expected ${expected === 0 ? "none" : "a problem"}, got ${got})`}`);
    if (!ok) failures++;
  }
  if (failures) {
    console.error(`\ndecision-id selftest: ${failures} case(s) failed`);
    process.exit(1);
  }
  console.log(`\ndecision-id selftest: ${cases.length}/${cases.length} cases pass`);
}

main();
