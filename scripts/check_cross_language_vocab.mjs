#!/usr/bin/env node
/**
 * R10/R12: the app and the server must agree on the vocabularies that cross the wire.
 *
 * The app mirrors three server-side allow-lists as Kotlin constants. Nothing at compile time connects
 * them, so they drift silently, and every drift has the same shape of consequence for the user:
 *
 * - `ReportCategories` vs `REPORT_CATEGORIES` — a category the app offers that the server rejects is a
 *   dead end for someone trying to report an emergency or a fraud.
 * - `ReportCategories.DECISIONS` vs the triage statuses — an unknown status is a report whose outcome
 *   the safety desk cannot render.
 * - `AdminQueueDecisions.VALID_DECISIONS` vs `GUARANTOR_DECISIONS` — a button that always fails.
 *
 * `SafetyOutcomes.kt` claimed `scripts/check_safety_categories.mjs` enforced the first of these. That
 * file did not exist; this one does. Each pair is asserted against the real source of truth rather
 * than a hard-coded copy, so bumping the server list without the app fails here.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const ROOT = process.cwd();

const KOTLIN = "app/src/main/java/com/example/data/remote/SafetyOutcomes.kt";
const ADMIN_DECISIONS = "app/src/main/java/com/example/util/AdminQueueDecisions.kt";
const REPORTS_TS = "functions/src/reports.ts";
const GUARANTOR_TS = "functions/src/guarantorReview.ts";

/** Parse a TS `export const NAME = [ "A", "B", ... ] as const` into its string members. */
function tsStringArray(source, name) {
  const match = new RegExp(`export const ${name}\\b[^=]*=\\s*\\[([^\\]]*)\\]`).exec(source);
  if (match === null) return null;
  return [...match[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);
}

/** Parse a TS enum-ish object `export const NAME = { a: "A", ... }` into its values. */
function tsObjectValues(source, name) {
  const match = new RegExp(`export const ${name}\\b[^=]*=\\s*\\{([^}]*)\\}`).exec(source);
  if (match === null) return null;
  return [...match[1].matchAll(/:\s*"([^"]+)"/g)].map((m) => m[1]);
}

/**
 * Parse Kotlin `val NAME = listOf(...)` / `setOf(...)` into its members.
 *
 * The list holds a mix of literals and references to `const val` names — `ALL` is written as
 * `listOf(SAFETY, FRAUD, ...)`. Resolving references is not optional: treating them as literals
 * silently yields an empty list, which reads as "the app renders nothing" rather than as a bug in
 * the guard. That is the failure mode this file exists to catch, so it must not have it itself.
 */
function kotlinStringList(source, name) {
  const consts = new Map();
  for (const m of source.matchAll(/const val\s+(\w+)\s*=\s*"([^"]*)"/g)) consts.set(m[1], m[2]);

  const match = new RegExp(`val ${name}\\b[^=]*=\\s*(?:listOf|setOf)\\(([^)]*)\\)`).exec(source);
  if (match === null) return null;
  const values = [];
  for (const m of match[1].matchAll(/"([^"]+)"|\b([A-Z][A-Z0-9_]*)\b/g)) {
    if (m[1] !== undefined) values.push(m[1]);
    else if (consts.has(m[2])) values.push(consts.get(m[2]));
    else values.push(`<unresolved:${m[2]}>`);
  }
  return values;
}

/**
 * `mode` "equal" means either side offering something the other cannot handle is a defect.
 * "subset" means the app may render fewer values than the server can hold — a server status with no
 * app-side decision attached is a normal state, but a decision the app offers that the server does not
 * know is a button that always fails.
 */
function compare(label, appVals, serverVals, problems, mode = "equal") {
  if (appVals === null) {
    problems.push(`${label}: could not find the app-side list — the guard has gone stale`);
    return;
  }
  if (serverVals === null) {
    problems.push(`${label}: could not find the server-side list — the guard has gone stale`);
    return;
  }
  const app = new Set(appVals);
  const server = new Set(serverVals);
  for (const value of app) {
    if (!server.has(value)) {
      problems.push(`${label}: the app offers "${value}", which the server does not accept`);
    }
  }
  if (mode === "equal") {
    for (const value of server) {
      if (!app.has(value)) {
        problems.push(`${label}: the server accepts "${value}", which the app cannot render`);
      }
    }
  }
}

function audit(root = ROOT) {
  const problems = [];
  const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");

  const kotlin = read(KOTLIN);
  const admin = read(ADMIN_DECISIONS);
  const reports = read(REPORTS_TS);
  const guarantor = read(GUARANTOR_TS);

  compare(
    "report categories",
    kotlinStringList(kotlin, "ALL"),
    tsStringArray(reports, "REPORT_CATEGORIES"),
    problems
  );
  // Subset, not equality: `OPEN` is the state a report is in before anyone triages it, so it has no
  // decision in the app by design. Every decision the app offers, though, must be a status the server
  // understands.
  compare(
    "triage decisions",
    kotlinStringList(kotlin, "DECISIONS"),
    tsObjectValues(reports, "REPORT_STATUS"),
    problems,
    "subset"
  );
  compare(
    "guarantor decisions",
    kotlinStringList(admin, "VALID_DECISIONS"),
    tsStringArray(guarantor, "GUARANTOR_DECISIONS"),
    problems
  );

  return problems;
}

function main() {
  const args = process.argv.slice(2);
  if (args.includes("--selftest")) return selftest();
  const problems = audit();
  if (problems.length > 0) {
    for (const problem of problems) console.error(`  - ${problem}`);
    console.error(`\ncheck_cross_language_vocab: ${problems.length} mismatch(es) between app and server`);
    process.exit(1);
  }
  console.log("check_cross_language_vocab: OK (report categories, triage decisions and guarantor " +
    "decisions agree across app and server)");
}

function selftest() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "clv-"));
  const write = (rel, body) => {
    const full = path.join(tmp, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, body);
  };
  // The fixtures omit the guard's own file names from the scan, so build a minimal tree.
  const base = () => {
    fs.rmSync(tmp, { recursive: true, force: true });
    fs.mkdirSync(tmp, { recursive: true });
  };

  const cases = [];
  const run = (name, overrides, expectFail) => {
    base();
    write(KOTLIN, `object ReportCategories {
    const val SAFETY = "SAFETY"
    const val FRAUD = "FRAUD"
    val ALL = listOf(SAFETY, FRAUD)
    val DECISIONS = listOf("TRIAGING", "ACTIONED", "DISMISSED")
}`);
    write(ADMIN_DECISIONS, `object AdminQueueDecisions {
    val VALID_DECISIONS = setOf("APPROVE", "REJECT", "CHANGES_REQUIRED")
}`);
    write(REPORTS_TS, `export const REPORT_CATEGORIES = [
  "SAFETY",
  "FRAUD",
] as const;
export const REPORT_STATUS = {
  triaging: "TRIAGING",
  actioned: "ACTIONED",
  dismissed: "DISMISSED",
};`);
    write(GUARANTOR_TS, `export const GUARANTOR_DECISIONS: readonly string[] = ["APPROVE", "REJECT", "CHANGES_REQUIRED"];`);
    for (const [rel, body] of Object.entries(overrides)) write(rel, body);
    const found = audit(tmp);
    cases.push({ name, ok: expectFail ? found.length > 0 : found.length === 0, detail: found.join("; ") });
  };

  run("agreeing vocabularies pass", {}, false);

  run(
    "an extra app category is caught",
    { [KOTLIN]: `object ReportCategories {
    const val SAFETY = "SAFETY"
    const val FRAUD = "FRAUD"
    const val SUPERSTITION = "SUPERSTITION"
    val ALL = listOf(SAFETY, FRAUD, SUPERSTITION)
    val DECISIONS = listOf("TRIAGING", "ACTIONED", "DISMISSED")
}` },
    true
  );

  run(
    "a constant reference the guard cannot resolve is caught, not silently dropped",
    { [KOTLIN]: `object ReportCategories {
    val ALL = listOf(MISSING_CONSTANT)
    val DECISIONS = listOf("TRIAGING", "ACTIONED", "DISMISSED")
}` },
    true
  );

  run(
    "a server status the app has no decision for is allowed (subset)",
    { [REPORTS_TS]: `export const REPORT_CATEGORIES = ["SAFETY", "FRAUD"] as const;
export const REPORT_STATUS = { open: "OPEN", triaging: "TRIAGING", actioned: "ACTIONED", dismissed: "DISMISSED", archived: "ARCHIVED" };` },
    false
  );

  run(
    "a server category the app cannot render is caught",
    { [REPORTS_TS]: `export const REPORT_CATEGORIES = ["SAFETY", "FRAUD", "DOXXING"] as const;
export const REPORT_STATUS = { triaging: "TRIAGING", actioned: "ACTIONED", dismissed: "DISMISSED" };` },
    true
  );

  run(
    "a renamed guarantor decision is caught",
    { [ADMIN_DECISIONS]: `object AdminQueueDecisions {
    val VALID_DECISIONS = setOf("APPROVE", "REJECT")
}` },
    true
  );

  run(
    "a stale guard (list renamed upstream) is caught rather than silently passing",
    { [REPORTS_TS]: `export const SOMETHING_ELSE = ["SAFETY"] as const;
export const REPORT_STATUS = { triaging: "TRIAGING", actioned: "ACTIONED", dismissed: "DISMISSED" };` },
    true
  );

  fs.rmSync(tmp, { recursive: true, force: true });

  const failed = cases.filter((c) => !c.ok);
  for (const c of cases) {
    console.log(`  ${c.ok ? "ok  " : "FAIL"} ${c.name}${c.ok ? "" : ` — ${c.detail}`}`);
  }
  if (failed.length > 0) {
    console.error(`check_cross_language_vocab --selftest: ${failed.length} failed`);
    process.exit(1);
  }
  console.log(`check_cross_language_vocab --selftest: OK (${cases.length} cases)`);
}

main();
