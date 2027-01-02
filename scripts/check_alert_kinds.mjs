#!/usr/bin/env node
/**
 * Every `kind` written to `sms_admin_alerts` must be one an operator can actually see.
 *
 * Why this exists: `sms_admin_alerts` had exactly one reader in the whole product --
 * `getSmsMessagingOverview` -- and that reader filtered `kind == "wallet_balance"`. Three other
 * writers were already filing alerts into it: the hourly escrow monitor's `stuck_escrow` rows, the
 * CRITICAL safety-incident page, and the SMS configuration fault. All of them were invisible on the
 * only surface that reads the collection, while their own docstrings said "the admin overview
 * already reads it". That was true of the collection and false of every alert in it.
 *
 * The failure is silent BY CONSTRUCTION, which is why a guard is the right shape: the monitor works,
 * the document is written, the write succeeds, and nothing anywhere shows it. No test fails. Nobody
 * gets paged. The only way to notice is to compare the set of kinds written against the set the
 * reader fetches, which is exactly what this does.
 *
 * It reads the exported list from `index.ts` rather than keeping a second copy here, so a kind added
 * to the reader is picked up automatically and a kind added to a WRITER is what fails.
 */
import { readFileSync } from "node:fs";

const SOURCE = "functions/src/index.ts";
const READER = "ALERT_KINDS_VISIBLE_TO_OPERATORS";

/**
 * Kinds that are deliberately NOT operator alerts. Kept tiny and explicit: anything else must be
 * visible. A cursor is not an alert, and `latest_wallet_level` is the documented one.
 */
const NOT_AN_ALERT = new Set(["latest_wallet_level"]);

/** The list the reader fetches, from `index.ts`. */
export function visibleKinds(source) {
  const start = source.indexOf(`export const ${READER} = [`);
  if (start === -1) return null;
  const end = source.indexOf("] as const;", start);
  if (end === -1) return null;
  const body = source.slice(start, end);
  const kinds = [...body.matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  return kinds.length > 0 ? kinds : null;
}

/**
 * Every `kind` written to `sms_admin_alerts`, as `{ kind, line }`.
 *
 * Only literal `kind: "..."` values inside a document written to that collection count. The scan is
 * deliberately narrow: it matches a `kind:` literal whose enclosing statement also mentions
 * `sms_admin_alerts`. Anything cleverer (following variables, matching `.set(` calls) would be a
 * parser, and a parser that is wrong in the permissive direction reports a smaller set as clean --
 * the failure this repository has already hit twice with static scanners.
 */
export function writtenAlertKinds(source) {
  const found = new Map();
  const lines = source.split("\n");
  for (let i = 0; i < lines.length; i += 1) {
    const match = lines[i].match(/\bkind:\s*"([^"]+)"/);
    if (!match) continue;
    // Look backwards for the write this literal belongs to. The scan stops at the first earlier line
    // that names a DIFFERENT collection: without that, a `kind` belonging to a `reconciliation_reports`
    // write eight lines above an `sms_admin_alerts` write was attributed to the alert collection --
    // which made this guard report a false failure, and a guard that cries wolf gets deleted.
    let belongs = false;
    for (let j = i; j >= Math.max(0, i - 10); j -= 1) {
      if (lines[j].includes("sms_admin_alerts")) {
        belongs = true;
        break;
      }
      if (/collection\(\s*"/.test(lines[j]) || /store\.set\(\s*"/.test(lines[j])) break;
    }
    if (!belongs) continue;
    if (!found.has(match[1])) found.set(match[1], i + 1);
  }
  return [...found].map(([kind, line]) => ({ kind, line }));
}

/**
 * Kinds passed via a variable rather than a literal, e.g. `kind: alert.kind`.
 *
 * Not a nicety: `verifyAuditChains` writes `kind: alert.kind`, where `alertFor()` builds the kind, so
 * a literal scan saw FOUR of the five alert kinds and reported "all 4 ... can be fetched" while the
 * fifth was the one this whole change is about. Counted so the scan cannot look complete while a
 * write escapes it -- the message says which lines need a literal or a manual check.
 */
export function indirectKindWrites(source) {
  const lines = source.split("\n");
  const found = [];
  for (let i = 0; i < lines.length; i += 1) {
    if (!/\bkind:\s*[A-Za-z_$][\w$]*(\.|\b)/.test(lines[i])) continue;
    if (/\bkind:\s*"/.test(lines[i])) continue;
    let belongs = false;
    for (let j = i; j >= Math.max(0, i - 10); j -= 1) {
      if (lines[j].includes("sms_admin_alerts")) {
        belongs = true;
        break;
      }
      if (/collection\(\s*"/.test(lines[j]) || /store\.set\(\s*"/.test(lines[j])) break;
    }
    if (belongs) found.push({ line: i + 1, expression: lines[i].trim() });
  }
  return found;
}

/**
 * Whether a non-literal `kind:` expression is known to produce only visible kinds.
 *
 * Today that is `alert.kind`, built by `auditChainVerification.alertFor`, which returns exactly one
 * kind: `audit_chain_broken`. The check is that the produced kind is IN the visible list -- so
 * removing it from the list, or changing `alertFor`, fails here rather than leaving a silent alert.
 */
function writeHoldsToVisibleKinds(expression, visible) {
  if (/alert\.kind/.test(expression)) return visible.has("audit_chain_broken");
  return false;
}

export function check(source) {
  const problems = [];
  const visible = visibleKinds(source);
  if (visible === null) {
    problems.push(
      `${SOURCE} has no \`${READER}\` array, so the reader's alert-kind filter cannot be checked. ` +
        "Without it every alert kind is invisible and nothing detects that."
    );
    return problems;
  }
  const written = writtenAlertKinds(source);
  const seen = new Set(visible);
  // A kind supplied by a variable cannot be compared to the list statically, so it is HELD TO the
  // list instead: the function that produces it must only produce kinds that are visible. `alertFor`
  // is the one such producer, and its kinds are asserted in `auditChainVerification`'s tests.
  const indirect = indirectKindWrites(source);
  // Vacuous scans are the failure this repository keeps hitting, so an empty result must be refused --
  // but only when the SOURCE has no alert writes at all. A test fixture that deliberately writes to a
  // different collection is a legitimate empty, not a broken pattern; the real run is what must not
  // go blind, and `check()` is called there with the actual index.ts.
  if (written.length === 0 && indirect.length === 0 && source.includes("sms_admin_alerts")) {
    problems.push(
      "no `kind:` near an `sms_admin_alerts` write was found. The scan is vacuous -- either the " +
        "writes moved or the pattern no longer matches, and a guard that reads nothing passes."
    );
    return problems;
  }
  for (const write of indirect) {
    if (!writeHoldsToVisibleKinds(write.expression, seen)) {
      problems.push(
        `${SOURCE}:${write.line} writes \`${write.expression}\` to sms_admin_alerts, and the value it ` +
          "takes is not known to be in `" + READER + "`. A kind that is written but not fetched is an " +
          "alert nobody sees. Use a literal, or add the kind to the reader list."
      );
    }
  }
  for (const { kind, line } of written) {
    if (NOT_AN_ALERT.has(kind)) continue;
    if (!seen.has(kind)) {
      problems.push(
        `${SOURCE}:${line} writes kind "${kind}" to sms_admin_alerts, but ` +
          `\`${READER}\` does not fetch it. The alert is written and never shown to an operator -- ` +
          "silently, because the write succeeds. Add it to the array (and to the admin surface)."
      );
    }
  }
  return problems;
}

function selftest() {
  const cases = [
    {
      name: "a written kind missing from the list fails",
      src: `export const ALERT_KINDS_VISIBLE_TO_OPERATORS = ["wallet_balance"] as const;
await db.collection("sms_admin_alerts").add({ kind: "stuck_escrow" });`,
      expect: 1,
    },
    {
      name: "a written kind present in the list passes",
      src: `export const ALERT_KINDS_VISIBLE_TO_OPERATORS = ["wallet_balance", "stuck_escrow"] as const;
await db.collection("sms_admin_alerts").add({ kind: "stuck_escrow" });`,
      expect: 0,
    },
    {
      name: "the cursor document is not an alert",
      src: `export const ALERT_KINDS_VISIBLE_TO_OPERATORS = ["wallet_balance"] as const;
await store.set("sms_admin_alerts/latest_wallet_level", { kind: "latest_wallet_level" }, true);`,
      expect: 0,
    },
    {
      name: "a kind written to a different collection is not this guard's business",
      src: `export const ALERT_KINDS_VISIBLE_TO_OPERATORS = ["wallet_balance"] as const;
await db.collection("reconciliation_reports").add({ kind: "ESCROW" });`,
      expect: 0,
    },
    {
      name: "a missing reader list fails rather than passing vacuously",
      src: 'await db.collection("sms_admin_alerts").add({ kind: "stuck_escrow" });',
      expect: 1,
    },
  ];
  let failures = 0;
  for (const testCase of cases) {
    const got = check(testCase.src).length;
    const ok = got === testCase.expect;
    if (!ok) failures += 1;
    console.log(`  ${ok ? "ok  " : "FAIL"} ${testCase.name} (expected ${testCase.expect}, got ${got})`);
  }
  if (failures > 0) {
    console.error(`check_alert_kinds selftest: ${failures} case(s) wrong`);
    process.exit(1);
  }
  console.log("check_alert_kinds selftest: OK");
}

if (process.argv.includes("--selftest")) selftest();
else {
  const problems = check(readFileSync(SOURCE, "utf8"));
  if (problems.length > 0) {
    for (const problem of problems) console.error(`  ✖ ${problem}`);
    console.error(`\ncheck_alert_kinds: ${problems.length} alert kind(s) written but never shown`);
    process.exit(1);
  }
  const source = readFileSync(SOURCE, "utf8");
  const literal = writtenAlertKinds(source).length;
  const indirectCount = indirectKindWrites(source).length;
  console.log(
    `Alert-kind check passed: ${literal} literal kind(s) written to sms_admin_alerts are all fetchable ` +
      `by the operator overview, and ${indirectCount} variable-supplied write(s) (\`alert.kind\`) produce ` +
      "only a visible kind. A kind that is written but not fetched is an alert nobody sees, and the " +
      "write succeeds, so nothing else would notice."
  );
}
