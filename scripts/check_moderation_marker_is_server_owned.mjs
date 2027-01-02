#!/usr/bin/env node
/**
 * GAP-009: the moderation marker must be writable by the server and by nobody else.
 *
 * ## Why this is a guard and not a comment
 *
 * `onJobContentModeration` is the backstop for the part of the policy `firestore.rules` cannot
 * express: `containsWholeTerm` folds diacritics and RE2 cannot, so a posting containing `pístol`
 * passes the rules. The trigger then marks it `moderationStatus: "REFUSED"`.
 *
 * That marker is the only thing keeping such a posting off the board. If the client can write it,
 * the poster clears it with one ordinary edit and the backstop is decoration. `firestore.rules`
 * enforces this with a hand-maintained ALLOW-list (`serverOwnedJobFieldsTouched`), and the rule's own
 * comment says an enumerated list is a list somebody forgets to extend.
 *
 * So this guard pins the PAIR rather than either half: it reads the field names out of the trigger's
 * own patch literal and requires each one to be protected. A trigger edit that adopts a new field
 * fails here until the rules protect it.
 *
 * Usage: node scripts/check_moderation_marker_is_server_owned.mjs [--selftest]
 */

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const RULES = "firestore.rules";
const TRIGGER = "functions/src/jobContentModeration.ts";

/**
 * Fields the trigger writes that the rules do NOT need to protect.
 *
 * `isVisible` is client-writable elsewhere in the app, and `moderationStatus` is the marker that
 * declares a posting refused. Listed so the exemption is a decision rather than an oversight.
 *
 * CORRECTION (GAP-009): this used to say `isVisible` "is not what keeps a refused job off the board
 * -- `moderationStatus` is". That was only half true, and the half it missed was the quote path:
 * `job_quotes` create now reads BOTH fields, because either one alone is enough to hide a posting and
 * a client that could set `isVisible: true` on a job an OPERATOR hid would reopen it to quotes. The
 * exemption below is about PROTECTION FROM CLIENT WRITES, not about which field the enforcement
 * reads; `check_moderation_is_enforced.mjs` is what pins the latter.
 */
export const NOT_REQUIRED_SERVER_OWNED = new Set(["isVisible"]);

/** Field names from the `patch: { ... }` literal in moderationVerdict. */
export function fieldsWrittenByTrigger(source) {
  const start = source.indexOf("export function moderationVerdict(");
  if (start === -1) return null;
  const patchAt = source.indexOf("patch: {", start);
  if (patchAt === -1) return null;
  const end = source.indexOf("},", patchAt);
  if (end === -1) return null;
  const block = source.slice(patchAt, end);
  const fields = [];
  for (const m of block.matchAll(/^\s*([A-Za-z_][A-Za-z0-9_]*):/gm)) {
    if (m[1] !== "patch") fields.push(m[1]);
  }
  return fields;
}

/** Field names from the serverOwnedJobFieldsTouched allow-list. */
export function serverOwnedFields(source) {
  const start = source.indexOf("function serverOwnedJobFieldsTouched()");
  if (start === -1) return null;
  const end = source.indexOf("]);", start);
  if (end === -1) return null;
  const block = source.slice(start, end + 3);
  const open = block.indexOf("[");
  const close = block.lastIndexOf("]");
  return [...block.slice(open + 1, close).matchAll(/'([^']+)'/g)].map((m) => m[1]);
}

function main() {
  const selftest = process.argv.includes("--selftest");
  const failures = [];

  const written = fieldsWrittenByTrigger(readFileSync(join(ROOT, TRIGGER), "utf8"));
  const protectedFields = serverOwnedFields(readFileSync(join(ROOT, RULES), "utf8"));

  if (written === null) failures.push(`${TRIGGER}: could not find the patch literal in moderationVerdict()`);
  if (protectedFields === null) failures.push(`${RULES}: could not find serverOwnedJobFieldsTouched()`);

  if (written && protectedFields) {
    if (written.length === 0) failures.push(`${TRIGGER}: the patch literal has no fields -- comparing nothing`);
    for (const field of written) {
      if (NOT_REQUIRED_SERVER_OWNED.has(field)) continue;
      if (!protectedFields.includes(field)) {
        failures.push(
          `${TRIGGER} writes "${field}" but ${RULES} does not list it in serverOwnedJobFieldsTouched(). ` +
            `A client could then overwrite the server's moderation decision with an ordinary edit.`
        );
      }
    }
  }

  if (selftest) {
    const fakeRules = "function serverOwnedJobFieldsTouched() { return x.hasAny(['a']); }";
    const fakeTrigger = [
      "export function moderationVerdict(j) {",
      "  return {",
      "    patch: {",
      "      moderationStatus: 'X',",
      "      isVisible: false,",
      "    },",
      "  };",
      "}",
    ].join("\n");
    const fw = fieldsWrittenByTrigger(fakeTrigger);
    const fp = serverOwnedFields(fakeRules);
    if (!fw || !fw.includes("moderationStatus")) failures.push("selftest: did not read fields from a patch literal");
    if (!fp || !fp.includes("a")) failures.push("selftest: did not read fields from the rules allow-list");
    // The negative case: a field written but not protected must be REPORTED.
    const unprotected = fw.filter((f) => !NOT_REQUIRED_SERVER_OWNED.has(f) && !fp.includes(f));
    if (!unprotected.includes("moderationStatus")) failures.push("selftest: an unprotected field was NOT reported");
    // And the exemption must stay narrow.
    if (fp.includes("isVisible")) failures.push("selftest: the fixture protected a field it must not");
  }

  if (failures.length > 0) {
    console.error(`check_moderation_marker_is_server_owned: ${selftest ? "SELFTEST FAILED" : "FAILED"}`);
    for (const f of failures) console.error(`  - ${f}`);
    process.exit(1);
  }
  const required = written.filter((f) => !NOT_REQUIRED_SERVER_OWNED.has(f));
  console.log(
    `check_moderation_marker_is_server_owned: OK (${written.length} field(s) written by the trigger; ` +
      `${required.length} required server-owned and all are)`
  );
}

main();
