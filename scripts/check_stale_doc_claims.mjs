#!/usr/bin/env node
/**
 * A document may not call a feature BROKEN on the strength of a method that was superseded.
 *
 * `docs/SKILLS_EXCHANGE_IMPLEMENTATION_STATUS.md` said identity verification submission was
 * "BROKEN — no client writes it", and `docs/SKILLS_EXCHANGE_REMAINING_WORK.md` carried the same finding
 * as **GAP-002, priority P0**. Both cited `uploadKycDocument` being "defined and never called", and one
 * cited two comments in `functions/src/index.ts` as corroboration.
 *
 * Every part of that was wrong, in a way worth preserving as a rule:
 *
 *   * `uploadKycDocument` IS uncalled — correctly. Its docstring marks it SUPERSEDED, because it writes
 *     `users/{uid}/kyc/` while the `worker_kyc` creation rule checks the `users/{uid}/guarantors/`
 *     prefix. An uncalled method is not evidence of a missing feature when the method says it was
 *     replaced.
 *   * The real chain existed the whole time: `uploadKycVerificationPhoto` →
 *     `submitWorkerKycApplication` (which CREATES `worker_kyc/{uid}`) ← `submitKycDocuments` ←
 *     `MainScreen`. Nobody had followed it.
 *   * The backend comments the status row quoted ("the app does not mirror `worker_kyc` ... yet",
 *     "the app never creates `worker_kyc`") were themselves stale. A stale comment in production code
 *     became evidence in an audit became a P0 in a roadmap. That is the chain this guard cuts.
 *
 * So the rule: if a document marks a row BROKEN and names a method as its evidence, then either that
 * method must actually be uncalled, or the row must not be BROKEN. A method that is now called proves
 * the claim stale; a method that is uncalled but marked SUPERSEDED in its own docstring is not evidence
 * of anything and is refused here too.
 *
 * Usage: node scripts/check_stale_doc_claims.mjs [--selftest]
 */
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..");

/** Documents that carry verdict rows about client wiring. */
const DOCS = [
  "docs/SKILLS_EXCHANGE_IMPLEMENTATION_STATUS.md",
  "docs/SKILLS_EXCHANGE_REMAINING_WORK.md",
];

/** Client source, where "is it called" is decided. */
const APP = "app/src/main/java";

let root = repoRoot;

/** Every `.kt` file under `dir`, as {path, text}. */
function kotlinSources(dir) {
  const out = [];
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true, recursive: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith(".kt")) continue;
    const path = join(entry.parentPath ?? entry.path, entry.name);
    out.push({ path, text: readFileSync(path, "utf8") });
  }
  return out;
}

/**
 * Strip Kotlin comments so a mention inside a docstring is not counted as a call site.
 *
 * The first version counted every textual occurrence, so `uploadKycDocument` appeared to have 4
 * "callers" when every one of them was a comment ABOUT it. That matters both ways: it would hide a
 * genuine "defined and never called" claim behind its own documentation, and it would make this guard
 * fire on a method that really is uncalled.
 */
export function stripKotlinComments(text) {
  return text
    .replace(/\/\*[\s\S]*?\*\//g, "")   // block comments, including KDoc
    .replace(/\/\/[^\n]*/g, "");         // line comments
}

/**
 * Call sites for a method the CLIENT declares, or `null` if the client declares no such method.
 *
 * The `null` case is the important one. A row can name a backend or SDK call (`create(`, `update(`,
 * `where(`) as evidence; those are not client methods and the client cannot "call" them in the sense
 * this guard means. Only a name the app itself declares can be "defined and never called".
 */
export function callSites(sources, name) {
  const declRe = new RegExp("fun[ \\t]+" + name + "[ \\t]*[(]");
  const named = new RegExp("\\b" + name + "\\b", "g");
  let total = 0;
  let decls = 0;
  for (const { text } of sources) {
    const code = stripKotlinComments(text);
    total += (code.match(named) ?? []).length;
    decls += (code.match(declRe) ?? []).length;
  }
  if (decls === 0) return null;
  return { total, decls, callers: total - decls };
}

/** Whether the method's own KDoc says it was replaced, so its zero callers are correct. */
export function isSuperseded(sources, name) {
  for (const { text } of sources) {
    const at = text.indexOf("fun " + name + "(");
    if (at === -1) continue;
    // Walk back over the contiguous KDoc/comment block immediately above the declaration.
    const head = text.slice(0, at);
    const start = Math.max(head.lastIndexOf("*/") - 4000, head.lastIndexOf("}\n") + 1, 0);
    const doc = head.slice(Math.max(0, start));
    if (/superseded/i.test(doc)) return true;
  }
  return false;
}

/** SDK and backend names that a client row cannot be proven wrong about. */
const NOT_CLIENT_METHODS = new Set([
  "create", "update", "set", "get", "where", "delete", "add", "document", "collection",
]);

export function brokenRowsWithMethodEvidence(text) {
  const found = [];
  // Backticked identifier followed by an optional closing backtick and an open paren.
  // Built from a string so there is exactly one level of escaping to reason about. The documents
  // write `name` (…) -- the backtick closes BEFORE the paren -- and matching only the other form
  // silently found nothing, which made this guard pass on the exact row it was written to catch.
  const methodRe = new RegExp("`([A-Za-z_][A-Za-z0-9_]*)`?[ \\t]*[(]", "g");
  const backendRe = new RegExp("`(functions/src/[A-Za-z]+[.]ts|index[.]ts)", "");
  for (const line of text.split("\n")) {
    if (!line.startsWith("|")) continue;
    if (!line.includes("BROKEN")) continue;
    // A CLOSED/FIXED row quotes "BROKEN" as history -- the record of the correction, not a live
    // claim. Without this, correcting a document would fail the guard that asked for the correction.
    if (line.includes("~~") || /\b(CLOSED|FIXED|RESOLVED)\b/.test(line) || /corrected/i.test(line)) continue;
    // A row whose evidence is a backend file is out of scope: this guard checks CLIENT wiring.
    if (backendRe.test(line)) continue;
    for (const match of line.matchAll(methodRe)) {
      if (NOT_CLIENT_METHODS.has(match[1])) continue;
      found.push({ method: match[1], line: line.slice(0, 120) });
    }
  }
  return found;
}

export function check(dir) {
  const errors = [];
  const sources = kotlinSources(join(dir, APP));
  if (sources.length === 0) return [`${APP} holds no Kotlin sources under ${dir}`];

  for (const doc of DOCS) {
    let text;
    try {
      text = readFileSync(join(dir, doc), "utf8");
    } catch {
      errors.push(`${doc} is missing`);
      continue;
    }
    for (const { method, line } of brokenRowsWithMethodEvidence(text)) {
      const sites = callSites(sources, method);
      if (!sites) continue; // not a method the client declares — nothing to check
      const { callers } = sites;
      if (callers > 0) {
        errors.push(
          `${doc} calls something BROKEN and names \`${method}\` as evidence, but ${method} HAS ` +
            `${callers} call site(s) in ${APP}. Follow the chain before marking a feature broken: ` +
            `this exact defect put a finished feature at P0 in the roadmap. Row: ${line}…`,
        );
        continue;
      }
      if (isSuperseded(sources, method)) {
        errors.push(
          `${doc} calls something BROKEN and names \`${method}\` as evidence, but ${method} is ` +
            `marked SUPERSEDED in its own docstring — an uncalled replacement is not evidence of a ` +
            `missing feature. Name the method that is supposed to be called, or follow the chain that ` +
            `exists. Row: ${line}…`,
        );
      }
    }
  }
  return errors;
}

function selftest() {
  const failures = [];
  const sources = kotlinSources(join(repoRoot, APP));
  if (sources.length < 10) {
    failures.push(`only ${sources.length} Kotlin files found; the scan is not reading the tree`);
  } else {
    // The live tree must pass: a guard that only ever sees a fixture proves nothing about the repo.
    const real = check(repoRoot);
    for (const m of real) failures.push(`real tree: ${m}`);

    // And the detector must actually fire. `uploadKycDocument` is uncalled AND superseded, which is
    // precisely the shape the guard refuses, so a synthetic row naming it must be caught.
const synthetic =
      "| x | y | **BROKEN** | `uploadKycDocument` (FirebaseService.kt:1458) is defined and never called | z |";
    const rows = brokenRowsWithMethodEvidence(synthetic);
    if (rows.length !== 1 || rows[0].method !== "uploadKycDocument") {
      failures.push(`the row parser did not extract the method from: ${synthetic}`);
    } else {
      const sites = callSites(sources, "uploadKycDocument");
      if (!sites) failures.push("uploadKycDocument is no longer declared in the client; the fixture premise is stale");
      else if (sites.callers !== 0) failures.push(`uploadKycDocument now has ${sites.callers} callers; the fixture premise is stale`);
      if (!isSuperseded(sources, "uploadKycDocument")) {
        failures.push("uploadKycDocument no longer says SUPERSEDED; the fixture premise is stale");
      }
    }
  }

  if (failures.length > 0) {
    console.error("check_stale_doc_claims selftest FAILED:");
    for (const m of failures) console.error(`  - ${m}`);
    process.exit(1);
  }
  console.log(
    "check_stale_doc_claims --selftest: OK (the live documents pass, an uncalled-and-superseded method " +
      "is refused as evidence, and the row parser extracts the method it names)",
  );
}

if (process.argv.includes("--selftest")) {
  selftest();
  process.exit(0);
}

const found = check(repoRoot);
if (found.length) {
  for (const error of found) console.error(`  \u2716 ${error}`);
  console.error(`\ncheck_stale_doc_claims: FAILED (${found.length} problem(s))`);
  process.exit(1);
}
console.log(
  `check_stale_doc_claims: OK (no document marks a feature BROKEN on the evidence of a method that is ` +
    `called or superseded; ${DOCS.length} document(s) checked against ${APP})`,
);
