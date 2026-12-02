#!/usr/bin/env node
/**
 * MATCH-016: "implemented, tested and deployed are stated separately"; "no deployment is claimed".
 *
 * A readiness document is only useful if it is still true. Two ways it stops being true:
 *
 *   1. someone adds a sentence saying the matching backend is deployed, running or live, when no
 *      deploy has happened -- the document then argues for a state that does not exist;
 *   2. the story table drifts from `prd.json`, so the document's list of open work is wrong.
 *
 * Both are checked against the tree. The deploy claim check is deliberately about *affirmative*
 * phrasing: "not deployed", "nothing is deployed" and "before deploying" are the correct sentences
 * and must not be flagged, or the guard would push authors toward vagueness.
 *
 * Usage: node scripts/check_matching_readiness_claims.mjs [--selftest]
 */
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const READINESS = path.join(root, "docs", "ops", "MATCHING_READINESS.md");
const PRD = path.join(root, "prd.json");

/** Sentences that claim a live matching backend without hedging. */
export function deployClaims(text) {
  const hits = [];
  // Headings name a category ("what is deployed") and are not claims about the world, so they are
  // dropped before the sentence split. Dropping them also removes the table of contents, which
  // repeats headings verbatim.
  const body = text
    .split("\n")
    .filter((line) => !/^\s*#/.test(line))
    .join("\n");
  const sentences = body.split(/(?<=[.!?])\s+/);
  for (const sentence of sentences) {
    const s = sentence.replace(/\s+/g, " ").trim();
    if (s.length === 0) continue;
    // A hedged sentence says what is NOT true and is exactly what this document should say.
    if (/\bnot\b|\bno\b|\bnothing\b|\bnone\b|\bunverified\b|\bbefore\b|\bmust\b|\bcannot\b/i.test(s)) continue;
    if (/\bis deployed\b|\bare deployed\b|\bis live\b|\bare live\b|\brunning in production\b|\bhas shipped\b|\bin production\b/i.test(s)) {
      hits.push(s.slice(0, 140));
    }
  }
  return hits;
}

const readiness = fs.readFileSync(READINESS, "utf8");
const findings = [];

const claims = deployClaims(readiness);
for (const c of claims) findings.push(`unhedged deploy claim: "${c}"`);

// The open-story table must agree with prd.json.
const prd = JSON.parse(fs.readFileSync(PRD, "utf8"));
const open = prd.stories
  .filter((s) => /^MATCH-/.test(s.id) && s.status !== "DONE")
  .map((s) => s.id);
for (const id of open) {
  if (!readiness.includes(`| ${id} |`)) {
    findings.push(`${id} is not DONE in prd.json but has no row in the readiness table`);
  }
}

if (process.argv.includes("--selftest")) {
  const bad = "The matching backend is deployed to the production project.";
  const good = "No function, rule, index or rule change in this phase has been deployed.";
  const heading = "## 2. Deployed: nothing";
  const tmp = `${heading}\n${bad}\n${good}\nBefore deploying, run the gate.`;
  const hits = deployClaims(tmp);
  if (hits.length !== 1) {
    console.error(`check_matching_readiness_claims --selftest: expected 1 hit, got ${hits.length}`);
    process.exit(1);
  }
  if (!hits[0].includes("is deployed")) {
    console.error("check_matching_readiness_claims --selftest: flagged the wrong sentence");
    process.exit(1);
  }
  console.log("check_matching_readiness_claims --selftest: OK (claim flagged, hedged sentence and 'before deploying' accepted)");
  process.exit(0);
}

if (findings.length) {
  for (const f of findings) console.error(`  ✖ ${f}`);
  console.error(`\ncheck_matching_readiness_claims: ${findings.length} problem(s)`);
  process.exit(1);
}
console.log(`Matching-readiness check passed: no unhedged deploy claim, and all ${open.length} open MATCH stories listed.`);
