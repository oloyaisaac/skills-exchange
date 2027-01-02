#!/usr/bin/env node
/**
 * TESTED BUT UNREACHABLE: a policy module nothing imports is a proposal, not a policy.
 *
 * ## The defect class, seen four times in this repository
 *
 * A well-written, well-tested module decides something that matters, and NO PRODUCTION CODE CALLS IT.
 * Its tests pass, so the suite is green and the evidence note can honestly say "19/19 executed".
 * What no test can say is whether the code runs.
 *
 * The same shape produced the prohibited-services gap (a 36-term policy with no caller until
 * `onJobContentModeration`), the age gap (no policy at all), and the fee gap (`commission.ts`
 * unused while every live path hard-codes a rate). Each was found by accident, by following a
 * different question.
 *
 * ## What this guard does, and deliberately does not do
 *
 * It does NOT forbid an unreachable module. That would fail the build for work in progress and for
 * modules waiting on a product decision, and both are legitimate. It makes the condition VISIBLE and
 * PINNED: the set is listed below with a reason, and a NEW unreachable module fails until somebody
 * writes down why it is allowed to be unreachable.
 *
 * That is the difference between "nobody noticed" and "somebody decided". A stale entry -- one that
 * has since been wired -- also fails, so the list cannot quietly become fiction.
 *
 * Usage: node scripts/check_policy_modules_are_reachable.mjs [--selftest]
 */

import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = join(ROOT, "functions/src");

/**
 * Modules nothing imports, and why that is currently allowed. Each entry is a debt note: wiring the
 * module, deleting it, or deciding against it should delete the line.
 */
export const KNOWN_UNREACHABLE = {
  "pricing.ts":
    "RETIRED, and must never be wired. It implements the CUSTOMER-SURCHARGE model that D-2026-11-24-48 " +
    "replaced: `computeQuote` returns labour + materials + fee, so importing it into a live path would " +
    "over-charge the customer by the whole fee while the worker is still deducted -- the platform would " +
    "take 20,000 on a 100,000 job. It became unreachable when four DEAD imports of it were removed from " +
    "index.ts; `check_platform_fee_single_source` now refuses any live import of it. Kept rather than " +
    "deleted because `decideFeeStamp` is still the reference for the stamp rules firestore.rules enforces.",
  "enforcementReconciliation.ts":
    "Deliberately not imported by the deployed Functions entry point. It is consumed only by " +
    "scripts/reconcile_enforcement_states.mjs, whose guard requires a loopback Firestore Emulator and " +
    "a demo-* project for both dry-run and explicit --apply. No emulator reconciliation was run; do not " +
    "wire this operator-only tool into a production callable or use it on real records without separate approval.",
  "commission.ts":
    "the configurable, effective-dated fee-policy resolver. The MODEL question this used to block is " +
    "ANSWERED (D-2026-11-24-48: worker pays 5% + 5% of labour, customer pays nothing). What remains is " +
    "narrower: this module records ONE composite rate and cannot express two separately identifiable 5% " +
    "charges, so wiring it would mean replacing it. The live path uses workerDeductedQuote.ts, whose " +
    "rate is an owner-approved constant, so a rate change is still a code change -- by design.",
  "consentLedger.ts":
    "the version-addressed consent event ledger. Consent is recorded through compliance.ts " +
    "buildConsentRecord today; this module's history model is not wired (SAFETY-004).",
  "reconciliation.ts":
    "money-reconciliation decisions. Reconciliation CASES exist (reconciliationCase.ts, imported); " +
    "this report/decision layer is not wired.",
  "generated/serviceCatalog.ts":
    "generated canonical catalogue data only. It is deliberately not imported until a separate owner-approved integration decision; this infrastructure task must not activate service eligibility or alter Functions behavior.",
  "restoreValidation.ts":
    "assesses whether a backup restore is safe. Only meaningful once a restore path exists, which " +
    "is an owner/ops action rather than application code.",
};

function tsFiles(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) tsFiles(full, out);
    else if (name.endsWith(".ts") && !name.endsWith(".d.ts")) out.push(full);
  }
  return out;
}

/** Every module under functions/src that no other module imports. `index` is the entry point. */
export function unreachableModules(root = SRC) {
  const files = tsFiles(root);
  const texts = new Map(files.map((f) => [f, readFileSync(f, "utf8")]));
  const specifier = /from\s+"([^"]+)"/g;
  const result = [];
  for (const [file, _text] of texts) {
    const mod = relative(root, file).split("\\").join("/");
    const base = mod.replace(/\.ts$/, "").split("/").pop();
    if (base === "index") continue;
    let imported = false;
    for (const [other, otherText] of texts) {
      if (other === file) continue;
      // Imports are written with a `.js` extension in this codebase; accept both forms.
      for (const [, spec] of otherText.matchAll(specifier)) {
        const last = spec.split("/").pop();
        if (last === base || last === `${base}.js`) {
          imported = true;
          break;
        }
      }
      if (imported) break;
    }
    if (!imported) result.push(mod);
  }
  return result.sort();
}

function main() {
  const selftest = process.argv.includes("--selftest");
  const failures = [];

  const unreachable = unreachableModules();
  if (unreachable.length === 0) {
    // A detector that finds nothing is usually broken, not a clean tree.
    failures.push("found NO unreachable modules, which contradicts the known list -- the detector is broken");
  }

  const known = new Set(Object.keys(KNOWN_UNREACHABLE));
  for (const mod of unreachable) {
    if (!known.has(mod)) {
      failures.push(
        `${mod} is imported by NOTHING and is not in KNOWN_UNREACHABLE. A policy module no ` +
          `production code calls still passes its own tests -- that is exactly how three dead ` +
          `policies were shipped here. Wire it, delete it, or record why it is allowed to wait.`
      );
    }
  }
  for (const mod of known) {
    if (!unreachable.includes(mod)) {
      failures.push(`${mod} is in KNOWN_UNREACHABLE but IS reachable now -- the entry is stale, delete it.`);
    }
  }

  if (selftest) {
    const found = unreachableModules();
    // The detector must find a module nothing imports...
    if (!found.includes("commission.ts")) failures.push("selftest: did not detect commission.ts as unreachable");
    // ...and must NOT flag an imported one, or it would cry wolf on every module.
    if (found.includes("platformFee.ts")) failures.push("selftest: flagged platformFee.ts, which IS imported");
    // ...and the entry point is not a module.
    if (found.includes("index.ts")) failures.push("selftest: flagged index.ts, the entry point");
  }

  if (failures.length > 0) {
    console.error(`check_policy_modules_are_reachable: ${selftest ? "SELFTEST FAILED" : "FAILED"}`);
    for (const f of failures) console.error(`  - ${f}`);
    process.exit(1);
  }
  console.log(
    `check_policy_modules_are_reachable: OK (${unreachable.length} module(s) reachable by nothing, each ` +
      `with a recorded reason: ${unreachable.join(", ")})`
  );
}

main();
