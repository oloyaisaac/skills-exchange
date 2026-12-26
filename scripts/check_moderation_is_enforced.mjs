#!/usr/bin/env node
/**
 * GAP-009: a marker the server writes must actually be READ by the gates that matter.
 *
 * ## The defect this exists for
 *
 * `onJobContentModeration` is the backstop for prohibited services that `firestore.rules` cannot
 * express (`containsWholeTerm` folds diacritics; RE2 cannot). It marks a refused posting with
 * `moderationStatus: "REFUSED"` and `isVisible: false`, and DELIBERATELY does not rewrite `status`,
 * which stays `"REQUESTED"`.
 *
 * Meanwhile the `job_quotes` create rule required `status in ['REQUESTED','QUOTED']`. Every word of
 * that was true for exactly the posting the platform had refused. So the marker was written, and
 * nothing on the quote path read it: a worker could take a financial stake in a job the platform had
 * screened out as a prohibited service.
 *
 * `check_moderation_marker_is_server_owned` pins the WRITE side (a client cannot clear the marker).
 * This pins the READ side, which is the half that was missing. The two are not substitutes: a marker
 * nobody reads is as useless as one anybody can clear.
 *
 * ## What it asserts
 *
 *  1. Both markers the trigger writes appear in `firestore.rules`.
 *  2. The `job_quotes` create rule reads the job's markers, not merely its status.
 *  3. Missing fields default to the SAFE value -- `moderationStatus` to `''` and `isVisible` to
 *     `true` -- because every posting that predates moderation carries neither field, and a default
 *     of `false` would close the quote path on the entire existing board.
 *
 * ## Why a source check rather than only the emulator test
 *
 * `rules-test/firestore.rules.test.mjs` now proves both refusals for real, and that is the stronger
 * evidence. But that suite needs the emulator, so it does not run on every machine; this does. The
 * emulator test can also be deleted silently, while this fails if the marker stops being read.
 *
 * Usage: node scripts/check_moderation_is_enforced.mjs [--selftest]
 */

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const RULES = "firestore.rules";
const TRIGGER = "functions/src/jobContentModeration.ts";

/** The two markers the trigger's patch literal writes that decide visibility. */
export const VISIBILITY_MARKERS = ["moderationStatus", "isVisible"];

/**
 * The text of the `job_quotes` create rule, from `allow create:` to the `;` that ends it.
 *
 * Extracted rather than grepped across the whole file on purpose: `moderationStatus` DOES appear
 * elsewhere in firestore.rules (in the server-owned field list), so a whole-file grep would pass
 * while the quote rule read nothing. That is the same "grep hit is not a caller" trap this
 * repository has hit before.
 */
export function quoteCreateRule(source) {
  const at = source.indexOf("match /job_quotes/{quoteId}");
  if (at === -1) return null;
  const start = source.indexOf("allow create:", at);
  if (start === -1) return null;
  const end = source.indexOf(";", start);
  if (end === -1) return null;
  return source.slice(start, end);
}

export function check({ rules, trigger }) {
  const problems = [];
  const rule = quoteCreateRule(rules);
  if (rule === null) {
    problems.push("firestore.rules: could not locate the job_quotes create rule");
  } else {
    if (!rule.includes("moderationStatus")) {
      problems.push(
        "the job_quotes create rule never reads moderationStatus -- a job the content moderator " +
          "REFUSED has status 'REQUESTED', so the status check alone admits a quote on it"
      );
    }
    if (!rule.includes("isVisible")) {
      problems.push(
        "the job_quotes create rule never reads isVisible -- a posting hidden for a non-policy " +
          "reason stays open to quotes"
      );
    }
    // The defaults decide what happens to every posting that predates moderation.
    if (!/\.data\.get\('moderationStatus', ''\)/.test(rule)) {
      problems.push(
        "moderationStatus is not read with a '' default -- every pre-moderation posting would fail " +
          "the comparison and the quote path would close on the whole existing board"
      );
    }
    if (!/\.data\.get\('isVisible', true\)/.test(rule)) {
      problems.push(
        "isVisible is not read with a `true` default -- a missing field would be treated as hidden " +
          "and close the quote path on every pre-moderation posting"
      );
    }
  }

  // The trigger is the source of truth for WHICH fields mark a posting hidden. If it grows a third
  // visibility field, this guard should not silently keep checking only two.
  const patchAt = trigger.indexOf("patch: {");
  const patchEnd = patchAt === -1 ? -1 : trigger.indexOf("},", patchAt);
  if (patchAt === -1 || patchEnd === -1) {
    problems.push("could not locate the trigger's patch literal");
  } else {
    const block = trigger.slice(patchAt, patchEnd);
    for (const marker of VISIBILITY_MARKERS) {
      if (!block.includes(marker)) {
        problems.push(`the trigger's patch literal no longer writes ${marker}`);
      }
    }
  }
  return problems;
}

function main() {
  const selftest = process.argv.includes("--selftest");
  const rules = readFileSync(join(ROOT, RULES), "utf8");
  const trigger = readFileSync(join(ROOT, TRIGGER), "utf8");

  if (selftest) {
    const failures = [];
    // The faithful fixture must PASS -- the baseline case the other fixtures corrupt.
    if (check({ rules, trigger }).length > 0) failures.push("selftest: the faithful fixture did not pass");

    // 1. Strip the moderationStatus line: the guard must notice.
    const withoutMarker = rules.replace(
      /\n\s*&& get\([^\n]*\)\.data\.get\('moderationStatus', ''\) != 'REFUSED'/,
      ""
    );
    if (withoutMarker === rules) failures.push("selftest: could not remove the moderationStatus line");
    else if (check({ rules: withoutMarker, trigger }).length === 0)
      failures.push("selftest: a rule that stopped reading moderationStatus was NOT reported");

    // 2. Strip the isVisible line: the guard must notice.
    const withoutVisible = rules.replace(
      /\n\s*&& get\([^\n]*\)\.data\.get\('isVisible', true\) == true/,
      ""
    );
    if (withoutVisible === rules) failures.push("selftest: could not remove the isVisible line");
    else if (check({ rules: withoutVisible, trigger }).length === 0)
      failures.push("selftest: a rule that stopped reading isVisible was NOT reported");

    // 3. The `false` default: worse than no check, because it silently closes the whole board.
    const unsafeDefault = rules.replace(
      /\.data\.get\('isVisible', true\)/,
      ".data.get('isVisible', false)"
    );
    if (unsafeDefault === rules) failures.push("selftest: could not change the isVisible default");
    else if (check({ rules: unsafeDefault, trigger }).length === 0)
      failures.push("selftest: an unsafe (false) default for isVisible was NOT reported");

    // 4. A WHOLE-FILE mention must not satisfy it: put the marker back somewhere else, and the
    //    quote rule itself must still be the thing judged.
    const movedMention = withoutMarker.replace(
      "match /job_quotes/{quoteId}",
      "// moderationStatus appears here and nowhere useful\n    match /job_quotes/{quoteId}"
    );
    if (check({ rules: movedMention, trigger }).length === 0)
      failures.push("selftest: a mention OUTSIDE the quote rule satisfied the check");

    if (failures.length > 0) {
      console.error("check_moderation_is_enforced: SELFTEST FAILED");
      for (const f of failures) console.error(`  - ${f}`);
      process.exit(1);
    }
    console.log(
      "check_moderation_is_enforced --selftest: OK (a faithful fixture passes; a rule that drops " +
        "either marker, an unsafe default, and a mention outside the rule are each refused)"
    );
    return;
  }

  const problems = check({ rules, trigger });
  if (problems.length > 0) {
    console.error("check_moderation_is_enforced: FAILED");
    for (const p of problems) console.error(`  - ${p}`);
    process.exit(1);
  }
  console.log(
    "check_moderation_is_enforced: OK (the job_quotes create rule reads both visibility markers " +
      "the moderation trigger writes, each with the safe default for a posting that predates it)"
  );
}

main();
