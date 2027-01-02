#!/usr/bin/env node
/**
 * GAP-008 AC3: the age-eligibility decision exists, is correct, and is called from ONE place.
 *
 * ## Why record a gap instead of fixing it
 *
 * GAP-008 has been IN_PROGRESS for rounds with a note that said AC3 -- "server-side operations check
 * eligibility; a direct callable invocation from an unconfirmed account is rejected" -- had never
 * been audited as a whole. Audited on 2026-11-24, and it is NOT met: `decideAgeEligibility` has
 * exactly one caller, the KYC-APPROVE branch of the admin review. Every other callable accepts an
 * account that has never confirmed its age.
 *
 * Fixing it properly is a policy decision, not a patch: the affirmation has to be captured at
 * REGISTRATION and stored on `users/{uid}` with a timestamp and policy version, a shared
 * `requireAgeEligible(uid)` has to gate the resident- and money-side callables, and somebody has to
 * decide what happens to accounts that predate the rule. Inventing that answer inside a verification
 * pass would be worse than recording the gap.
 *
 * ## What this guard does
 *
 * It pins today's measured state so the gap cannot silently change in EITHER direction:
 *
 *   - If the call count grows, someone has begun closing the gap: this fails, and the note must be
 *     updated to say where. That is the failure mode that matters, because a half-closed gate on a
 *     minor-protection control reads as closed.
 *   - If the call count drops to zero, the ONE protection that exists has been removed and the gap is
 *     now total.
 *
 * It also asserts the predicate keeps its fail-closed ORDER, because "refuse when unconfirmed" is
 * the property AC3 is about and it is one `if` away from being reordered behind a permissive branch.
 *
 * A guard that merely asserted "the file exists" would pass forever and mean nothing.
 *
 * Usage: node scripts/check_age_eligibility_callers.mjs [--selftest]
 */

import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = join(ROOT, "functions", "src");

/**
 * The measured call sites OUTSIDE the defining file:2, in KYC approval and initial submission.
 * FULL-036 validates submitted age evidence before filing; approval still independently rechecks it.
 *
 * Declared as an exact number, not a minimum, on purpose. "At least one" would let a second caller
 * appear without anyone noticing the note change; this makes each new gate a deliberate edit here.
 */
export const EXPECTED_CALL_SITES = 2;

/** Every `decideAgeEligibility(` call in `functions/src`, excluding the definition and the import. */
export function findCallSites(dir = SRC) {
  const sites = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      sites.push(...findCallSites(full));
      continue;
    }
    if (!name.endsWith(".ts")) continue;
    if (name === "ageEligibility.ts") continue; // the definition lives here
    const source = readFileSync(full, "utf8");
    source.split("\n").forEach((line, i) => {
      // The import names the symbol without calling it: `import { decideAgeEligibility } from ...`.
      if (!line.includes("decideAgeEligibility(")) return;
      if (/^\s*import\b/.test(line)) return;
      sites.push({ file: `functions/src/${name}`, line: i + 1 });
    });
  }
  return sites;
}

/**
 * The ORDER of the refusals in `decideAgeEligibility`.
 *
 * `adultConfirmed !== true` must be the FIRST branch: a person who has not affirmed their age is not
 * asked for a date of birth, and a missing affirmation must never reach a code path that could allow.
 */
export function refusalOrder(source) {
  const at = source.indexOf("export function decideAgeEligibility(");
  if (at === -1) return null;
  const body = source.slice(at);
  const order = [];
  for (const [marker, label] of [
    ["input.adultConfirmed !== true", "NOT_CONFIRMED"],
    ["input.dateOfBirth", "DOB"],
    ["parseIsoDate(", "PARSE"],
  ]) {
    const i = body.indexOf(marker);
    if (i !== -1) order.push({ label, at: i });
  }
  return order.sort((a, b) => a.at - b.at).map((o) => o.label);
}

export function check({ sites, order }) {
  const problems = [];
  if (sites === null) {
    problems.push("could not locate the age-eligibility predicate");
  } else if (sites.length !== EXPECTED_CALL_SITES) {
    problems.push(
      `${sites.length} call site(s) of decideAgeEligibility outside its own file, expected exactly ` +
        `${EXPECTED_CALL_SITES} (was: the KYC-approve branch). GAP-008 AC3 is an open, RECORDED gap -- ` +
        `if this number changed, the note in prd.json is now wrong in the direction that matters: a ` +
        `half-closed age gate reads as a closed one. Update the note, then this number.`
    );
  }
  if (order === null) {
    problems.push("could not read the refusal order of decideAgeEligibility");
  } else if (order[0] !== "NOT_CONFIRMED") {
    problems.push(
      `decideAgeEligibility no longer refuses on an unconfirmed affirmation FIRST -- order is ` +
        `[${order.join(", ")}]. A missing affirmation must never reach a branch that could allow.`
    );
  }
  return problems;
}

function main() {
  const selftest = process.argv.includes("--selftest");
  const predicate = readFileSync(join(SRC, "ageEligibility.ts"), "utf8");
  const sites = findCallSites();
  const order = refusalOrder(predicate);

  if (selftest) {
    const failures = [];
    // The faithful fixture must pass.
    if (check({ sites, order }).length > 0) failures.push("selftest: the faithful fixture did not pass");

    // 1. A new caller must be REPORTED, not silently accepted.
    const extra = [...sites, { file: "functions/src/elsewhere.ts", line: 1 }];
    if (check({ sites: extra, order }).length === 0)
      failures.push("selftest: an extra call site was NOT reported");

    // 2. Zero callers -- the gap became total -- must also be reported.
    if (check({ sites: [], order }).length === 0)
      failures.push("selftest: losing the only call site was NOT reported");

    // 3. Reordering the predicate so the affirmation is not checked first must be reported.
    const reordered = predicate.replace(
      "if (input.adultConfirmed !== true) {",
      "if (false) {"
    );
    const reorderedOrder = refusalOrder(reordered);
    if (check({ sites, order: reorderedOrder }).length === 0)
      failures.push("selftest: dropping the unconfirmed refusal was NOT reported");

    if (failures.length > 0) {
      console.error("check_age_eligibility_callers: SELFTEST FAILED");
      for (const f of failures) console.error(`  - ${f}`);
      process.exit(1);
    }
    console.log(
      "check_age_eligibility_callers --selftest: OK (faithful fixture passes; a new caller, a lost " +
        "caller and a dropped unconfirmed-refusal are each refused)"
    );
    return;
  }

  const problems = check({ sites, order });
  if (problems.length > 0) {
    console.error("check_age_eligibility_callers: FAILED");
    for (const p of problems) console.error(`  - ${p}`);
    process.exit(1);
  }
  console.log(
    `check_age_eligibility_callers: OK (the predicate refuses an unconfirmed affirmation FIRST, and ` +
      `is called from exactly ${EXPECTED_CALL_SITES} places -- initial KYC submission and approval. ` +
      `Registration-affirmation gates are separate; this count does not verify all age authorization.)`
  );
}

main();
