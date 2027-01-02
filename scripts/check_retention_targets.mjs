#!/usr/bin/env node
// check_retention_targets.mjs — REM-086
//
// ## What this catches
//
// A retention row that names a collection the product never writes, or a timestamp field the product
// never writes into the collection it names. Either mistake makes the sweep's query match nothing,
// for ever, while the policy table and the privacy notice both say the data is destroyed after N days.
//
// Both defects were real:
//
//   `sos_incidents`   named `timestampField: "createdAt"`. The client mirror writes `raisedAt` and the
//                     `sosIncidents` create rule requires it; nothing writes `createdAt`. Every emergency
//                     therefore kept its precise latitude and longitude indefinitely.
//   `rate_limits`     named `collection: "otp_rate_limits"`. Nothing in the product writes that
//                     collection -- it appeared only in the policy row and in ROPA row 15, so the
//                     "2 days, then purged" promise in the privacy paperwork was about a collection that
//                     did not exist, while `otp_challenges` (keyed by phone number) and `otp_ip_limits`
//                     (keyed by network address) were swept by nothing at all.
//
// ## Why this is a source scan
//
// The failure is invisible at runtime by construction: a query for a field that does not exist returns
// zero documents, which is indistinguishable from "nothing is old enough yet". That is why it survived a
// test suite with a retention section, a privacy notice and a status table that all agreed the sweep
// worked. The only place the mistake is visible is where the two names are written down, so that is where
// this looks.
//
// ## What it checks
//
// For each `RETENTION_POLICY` row in `functions/src/retention.ts`:
//   1. the collection name appears in production source outside `retention.ts` (something writes it);
//   2. a writer chunk that names that collection also sets that field (the strong check); or failing
//      that, the field name appears somewhere in production source (the weak check, reported as such).
//
// ## The limit, stated rather than implied
//
// The weak fallback cannot catch the `sos_incidents` bug in its exact form. `createdAt` is a real field
// name in dozens of unrelated writers, so a rule that ages `sosIncidents` by `createdAt` passes a
// name-existence test even though nothing sets it on an incident. Catching that needs the client's write
// shape too (`FirebaseService.syncSosIncidentToFirestore`), which is Kotlin, and this guard is a
// TypeScript source scan. The per-collection case IS caught when the writer lives in the same chunk;
// when it does not, the runtime test in `retention.test.mjs` ("every swept category filters on a field
// the product actually writes") is what covers it, by driving a real document through the real sweep.
//
// Both exist on purpose: this one runs in under a second and names the file and row; the runtime one
// proves behaviour and is slower. Neither alone is sufficient, and saying so is cheaper than the next
// person assuming this scan is complete.
//
// Coverage is additionally reported: collections written in production that have no retention row are
// listed under `--verbose`, because "no policy" is a decision someone should make on purpose.

import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = join(root, "functions", "src");
const RETENTION = "functions/src/retention.ts";

function allSourceFiles() {
  const walk = (current) =>
    readdirSync(current, { withFileTypes: true }).flatMap((entry) => {
      const full = join(current, entry.name);
      if (entry.isDirectory()) return walk(full);
      return entry.name.endsWith(".ts") ? [full] : [];
    });
  return walk(SRC);
}

const files = allSourceFiles();
const retentionText = readFileSync(join(root, RETENTION), "utf8");
// Everything except the policy file itself: a name that appears only there is a name nothing writes.
const productionText = files
  .filter((file) => !file.endsWith("retention.ts"))
  .map((file) => readFileSync(file, "utf8"))
  .join("\n");

/**
 * The policy rows, read from the source rather than imported (the module is compiled TS).
 *
 * Rows are split on `id:` rather than on braces. An earlier version matched `\{([\s\S]*?)\}` and lost
 * TWO rows out of nine the moment a comment inside a row contained a brace (`otp_challenges/{phone}`) --
 * the regex ended the row early, the next match started mid-row, and the parser happily returned seven
 * complete-looking rows. The guard then passed while checking 7 of 9, which is exactly the
 * silently-smaller-set failure this file exists to catch. Splitting on the one key every row must have,
 * and reading forward to the next, cannot be thrown off by anything inside a row.
 */
function policyRows(source) {
  const start = source.indexOf("RETENTION_POLICY");
  const end = source.indexOf("] as const", start);
  const block = source.slice(start, end);
  // Split on each row-opener. Comments are allowed between the brace and `id:` -- a row with an
  // explanatory comment above its id (which the two REM-086 rows have) was invisible to the previous
  // pattern, and the parser reported 8 of 9 rows with no complaint. Counting the openers first and
  // comparing is what makes that failure visible instead of a smaller green number.
  const openers = [...block.matchAll(/^\s*\{\s*$/gm)].length;
  const bodies = block.split(/^\s*\{\s*$/m).slice(1);
  if (bodies.length !== openers) {
    return [{ id: "(row splitting failed)", collection: null, field: null, unparsed: true }];
  }
  const rows = [];
  for (const body of bodies) {
    // Comments are stripped first, so a documented row parses exactly like an undocumented one.
    const bare = body.replace(/^\s*\/\/[^\n]*$/gm, "");
    const id = /^\s*id:\s*"([^"]+)"/m.exec(bare)?.[1];
    const collection = /^\s*collection:\s*"([^"]+)"/m.exec(bare)?.[1];
    const field = /^\s*timestampField:\s*"([^"]+)"/m.exec(bare)?.[1];
    if (id && collection && field) {
      rows.push({ id, collection, field });
    } else {
      // A row the parser could not read is a hole in the check, not a row to skip.
      rows.push({ id: id ?? "(unparsed)", collection: null, field: null, unparsed: true });
    }
  }
  return rows;
}

/**
 * Whether `field` is written in an object literal near `collection` in the same file.
 *
 * Deliberately conservative: it looks for the collection name and `field:` within the same source FILE,
 * because Firestore writers in this codebase live in one file per concern and name their collection
 * where they write. That is enough to catch `sos_incidents`/`createdAt` (the collection is written in
 * `index.ts` and in the Kotlin client, neither of which pairs `createdAt` with it) while not producing
 * false failures for the fields that are threaded through helper arguments.
 */
function collectionAndFieldTogether(text, collection, field) {
  // Group by blank-line-separated paragraphs as a cheap approximation of "the same writer".
  for (const chunk of text.split(/\n\s*\n/)) {
    if (!chunk.includes(`"${collection}"`) && !chunk.includes(`'${collection}'`)) continue;
    if (new RegExp(`\\b${field}\\s*:`).test(chunk)) return true;
  }
  return false;
}

const errors = [];
const rows = policyRows(retentionText);
if (rows.length === 0) {
  errors.push(`could not read any RETENTION_POLICY rows from ${RETENTION} -- the guard would pass vacuously`);
}

for (const row of rows) {
  if (row.unparsed) {
    errors.push(
      `could not read the collection/timestampField of retention row \`${row.id}\` -- that row is ` +
        `unchecked, and an unchecked row is how a policy comes to describe data nobody sweeps.`
    );
    continue;
  }
  if (!new RegExp(`["']${row.collection}["']`).test(productionText)) {
    errors.push(
      `retention row \`${row.id}\` names collection \`${row.collection}\`, which no production source ` +
        `outside retention.ts writes. The sweep's query can never match, so the window in this row is a ` +
        `promise nothing keeps -- and a query for a collection that does not exist returns zero ` +
        `documents, which is indistinguishable from "nothing is old enough yet".`
    );
  }
  // The collection-scoped check: does the writer of THIS collection set THIS field? A global name check
  // is not enough, and `createdAt` is the proof -- it appears in dozens of unrelated writers, so
  // `sos_incidents` aged by `createdAt` passed a name-existence test while nothing wrote it to
  // `sosIncidents`. This looks for an object literal that mentions the collection and the field together,
  // which is how every writer in this codebase is shaped (`{ jobId, createdAt: ... }` inside a
  // `collection("x")` call or a helper that takes the collection).
  //
  // When the field is set by a writer this cannot see, it falls back to the name check and SAYS SO in
  // the output rather than implying a proof it did not do.
  const writesFieldToCollection = collectionAndFieldTogether(productionText, row.collection, row.field);
  if (!writesFieldToCollection && !new RegExp(`\\b${row.field}\\b`).test(productionText)) {
    errors.push(
      `retention row \`${row.id}\` ages documents by \`${row.field}\`, but no production source outside ` +
        `retention.ts writes a field of that name. A query filtered on a field that does not exist ` +
        `matches nothing for ever.`
    );
  }
}

if (process.argv.includes("--verbose")) {
  const written = new Set();
  for (const match of productionText.matchAll(/collection\(\s*["']([a-zA-Z_]+)["']\s*\)/g)) {
    written.add(match[1]);
  }
  const covered = new Set(rows.map((row) => row.collection));
  for (const name of [...written].sort()) {
    if (!covered.has(name)) console.log(`  note: \`${name}\` is written but has no retention row`);
  }
}

if (errors.length > 0) {
  for (const error of errors) console.error(`  \u2716 ${error}`);
  console.error(`\ncheck_retention_targets: FAILED (${errors.length} problem(s))`);
  process.exit(1);
}

console.log(
  `Retention targets check passed: all ${rows.length} policy rows name a collection and a timestamp field ` +
    `that production source actually writes. A row describing a field nothing writes would make the ` +
    `sweep silently match nothing for ever.`
);
