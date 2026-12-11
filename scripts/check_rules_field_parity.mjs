#!/usr/bin/env node
/**
 * AUDIT-R19 (Admin): the two privileged-user-field guards in `firestore.rules` must stay identical.
 *
 * `touchesPrivilegedUserFields()` guards `update` (a diff against the stored document) and
 * `createsPrivilegedUserFields()` guards `create` (no stored document exists yet, so it checks the
 * incoming keys directly). Firestore rules have no array constants, so the field list is written
 * twice by necessity.
 *
 * If the lists drift, one half of the write path silently accepts a field the other half forbids --
 * exactly the asymmetry that let a brand-new account be created already carrying `admin: true`.
 * The rules emulator tests would catch a *listed* field, but they cannot catch a field that nobody
 * thought to add to the test either. This guard fails on the divergence itself.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const RULES = "firestore.rules";

const errors = [];

function read(relative) {
  try {
    return readFileSync(join(root, relative), "utf8");
  } catch {
    errors.push(`${relative} is missing`);
    return null;
  }
}

/** Pull the quoted field names out of a named helper's `.hasAny([...])` call. */
function fieldsFor(source, helperName) {
  const start = source.indexOf(`function ${helperName}()`);
  if (start === -1) {
    errors.push(`${RULES}: helper ${helperName}() not found`);
    return null;
  }
  // The helper body is short and ends at the first `}` after the declaration; the field list is
  // always the last thing before it. Slicing to the next `function `/`match ` header is NOT safe
  // here because the helpers sit back to back, so bound it on the closing brace of the helper.
  const body = source.slice(start, source.indexOf("}", start));
  const list = /\.hasAny\(\[([^\]]*)\]\)/.exec(body);
  if (!list) {
    errors.push(`${RULES}: ${helperName}() has no .hasAny([...]) field list`);
    return null;
  }
  return list[1]
    .split(",")
    .map((f) => f.trim().replace(/^['"]|['"]$/g, ""))
    .filter(Boolean)
    .sort();
}

const rules = read(RULES);
if (rules !== null) {
  const updateSide = fieldsFor(rules, "touchesPrivilegedUserFields");
  const createSide = fieldsFor(rules, "createsPrivilegedUserFields");

  if (updateSide && createSide) {
    const missingFromCreate = updateSide.filter((f) => !createSide.includes(f));
    const missingFromUpdate = createSide.filter((f) => !updateSide.includes(f));
    if (missingFromCreate.length || missingFromUpdate.length) {
      errors.push(
        `${RULES}: the create and update privileged-field guards have drifted. ` +
          `Missing from create: [${missingFromCreate.join(", ")}]; ` +
          `missing from update: [${missingFromUpdate.join(", ")}]. ` +
          `A field guarded on one write path but not the other is a privilege-escalation gap.`
      );
    }
    if (createSide.length === 0) {
      errors.push(`${RULES}: the privileged-field list is empty, so neither guard protects anything`);
    }
  }

  // The create rule must actually consult the guard; a helper nobody calls is dead code.
  // The guarantee, not the spelling: an `allow create` on users/{userId} must be owner-only AND consult
  // the privileged-field guard, in whatever order the other conditions appear. The older pattern pinned
  // `if isDocOwner(...) && !createsPrivilegedUserFields()` exactly, so adding a maintenance condition in
  // front of it (item C) failed a check whose message said the guard had been REMOVED -- misleading in
  // exactly the situation where the reader must not be misled.
  const createRule = /allow create: if ([^;]+);/.exec(
    rules.slice(rules.indexOf("match /users/{userId}"))
  );
  const consultsCreateGuard =
    createRule !== null &&
    createRule[1].includes("isDocOwner(userId)") &&
    // Must be a NEGATION: `&& createsPrivilegedUserFields()` would invert the guard entirely.
    /!createsPrivilegedUserFields\(\)/.test(createRule[1]);
  if (!consultsCreateGuard) {
    errors.push(
      `${RULES}: users/{userId} allow-create no longer calls createsPrivilegedUserFields(). ` +
        `An owner-only create with no field restriction lets a new account be born with admin/KYC flags.`
    );
  }
}

if (errors.length) {
  for (const error of errors) console.error(`  ✖ ${error}`);
  console.error(`\ncheck_rules_field_parity: FAILED (${errors.length} problem(s))`);
  process.exit(1);
}

console.log("check_rules_field_parity: OK (create/update privileged-field guards match)");
