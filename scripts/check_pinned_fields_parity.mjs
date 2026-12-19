#!/usr/bin/env node
/**
 * GAP-026: the collection's field-pinning list and the test double's copy must be identical.
 *
 * ## The defect this exists for
 *
 * `reserveCollectionTransaction` re-validates a collection INSIDE the transaction and then compares a
 * pinned field list between the freshly-read job and the job the caller validated against. That list is
 * what stops a price changing between "we checked this" and "we committed it".
 *
 * When the pricing snapshot was introduced, the real list was extended to cover `customerTotalUgx`,
 * `workerNetEarningsUgx` and `pricingSnapshotVersion` -- `escrowRelease` reconciles a payout against
 * those, so a snapshot rewritten mid-collection would have produced a collection priced against one
 * snapshot and a release against another, with neither side noticing.
 *
 * The test double in `momoCollection.test.mjs` keeps its own copy of that list. It was NOT extended.
 * A double that pins fewer fields than production does not merely miss a case: it PASSES on input
 * production would REFUSE, so the suite reports green while the real path is unprotected. That is
 * strictly worse than having no test, because it buys confidence it has not earned.
 *
 * ## Why this compares lists rather than trusting a comment
 *
 * The comment in the test file already said "MIRRORS `pinnedFields` in src/collectionReservation.ts".
 * It was wrong within the same commit that wrote it. A comment cannot fail; this can.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SOURCE = join(ROOT, "functions/src/collectionReservation.ts");
const DOUBLE = join(ROOT, "functions/test/momoCollection.test.mjs");

/** Pull the quoted field names out of a `[...]` list that starts at `anchor`. */
function fieldsAfter(source, anchor) {
  const start = source.indexOf(anchor);
  if (start === -1) return { problem: `could not find ${JSON.stringify(anchor)}` };
  // Skip past an EMPTY `[]` -- that is the type annotation (`(keyof JobRecord)[]`), not the value list.
  // Taking the first bracket found returned the annotation and then reported "no quoted field names",
  // which is how this guard failed its own selftest on its first run.
  let open = -1;
  for (let i = source.indexOf("[", start); i !== -1; i = source.indexOf("[", i + 1)) {
    if (source[i + 1] !== "]") { open = i; break; }
  }
  if (open === -1) return { problem: `no list opened after ${JSON.stringify(anchor)}` };
  // Walk to the matching bracket rather than searching for "];": the list wraps across lines and a
  // "]" inside a string would end the scan early.
  let depth = 0;
  let end = -1;
  for (let i = open; i < source.length; i += 1) {
    if (source[i] === "[") depth += 1;
    else if (source[i] === "]") {
      depth -= 1;
      if (depth === 0) { end = i; break; }
    }
  }
  if (end === -1) return { problem: `unbalanced list after ${JSON.stringify(anchor)}` };
  const body = source.slice(open + 1, end);
  const names = [...body.matchAll(/"([A-Za-z0-9_]+)"/g)].map((m) => m[1]);
  if (names.length === 0) return { problem: `no quoted field names in the list after ${JSON.stringify(anchor)}` };
  return { names };
}

/** Compare two field lists, returning human-readable problems (empty means they agree). */
export function comparePinnedFields(production, double) {
  const problems = [];
  const prod = new Set(production);
  const dbl = new Set(double);
  const missing = production.filter((f) => !dbl.has(f));
  const extra = double.filter((f) => !prod.has(f));
  if (missing.length > 0) {
    problems.push(
      `the test double pins FEWER fields than production; missing: ${missing.join(", ")}. ` +
        `Those fields can change underneath a collection and the suite would not notice.`
    );
  }
  if (extra.length > 0) {
    problems.push(
      `the test double pins fields production does not: ${extra.join(", ")}. ` +
        `The double would refuse a change the real path allows, so its failures cannot be trusted.`
    );
  }
  return problems;
}

function selftest() {
  const problems = [];
  const ok = comparePinnedFields(["a", "b", "c"], ["a", "b", "c"]);
  if (ok.length !== 0) problems.push("selftest: identical lists were reported as different");

  const short = comparePinnedFields(["a", "b", "c"], ["a", "b"]);
  if (short.length !== 1 || !short[0].includes("FEWER")) problems.push("selftest: a missing field was not reported");

  const longer = comparePinnedFields(["a", "b"], ["a", "b", "c"]);
  if (longer.length !== 1 || !longer[0].includes("production does not")) {
    problems.push("selftest: an extra field was not reported");
  }

  // The extractor must survive the list wrapping across lines, which is how both real lists are written.
  const wrapped = 'const fields: X[] = ["one","two",\n  "three"];\nrest();';
  const extracted = fieldsAfter(wrapped, "const fields");
  if (!extracted.names || extracted.names.join(",") !== "one,two,three") {
    problems.push(`selftest: a wrapped list was not extracted (${JSON.stringify(extracted)})`);
  }

  if (problems.length > 0) {
    console.error("check_pinned_fields_parity: SELFTEST FAILED");
    for (const p of problems) console.error(`  - ${p}`);
    process.exit(1);
  }
  console.log("check_pinned_fields_parity --selftest: OK (parity, both drift directions, and a wrapped list)");
}

function main() {
  if (process.argv.includes("--selftest")) return selftest();

  const problems = [];
  const source = readFileSync(SOURCE, "utf8");
  const double = readFileSync(DOUBLE, "utf8");

  const prod = fieldsAfter(source, "const pinnedFields");
  const dbl = fieldsAfter(double, "const fields");

  if (prod.problem) problems.push(`${SOURCE}: ${prod.problem}`);
  if (dbl.problem) problems.push(`${DOUBLE}: ${dbl.problem}`);

  if (problems.length === 0) {
    problems.push(...comparePinnedFields(prod.names, dbl.names));
  }

  if (problems.length > 0) {
    console.error("check_pinned_fields_parity: FAILED");
    for (const p of problems) console.error(`  - ${p}`);
    console.error(
      "\n  Both lists must name the same fields. Update BOTH, and think about whether the field is one a\n" +
        "  concurrent write could change under a collection in progress."
    );
    process.exit(1);
  }
  console.log(
    `check_pinned_fields_parity: OK (${prod.names.length} pinned fields, production and the test double agree)`
  );
}

main();
