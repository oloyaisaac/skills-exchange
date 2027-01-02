#!/usr/bin/env node
// TASK-19: fields that establish WHO a person is must not be client-writable once verified.
//
// `fullName` is the only place an approved legal name is stored -- `worker_kyc` carries photographs and
// no name -- so while it was owner-writable a verified worker could change the identity their KYC was
// approved against, from the client SDK, with no request and no audit record.
//
// The failure mode this guards is not the field that is missing today; it is the field someone adds
// tomorrow. A new identity-bearing field is invisible to every test, because no test knows it exists.
// So this check names the fields that establish identity and requires each to appear in BOTH privileged
// lists in firestore.rules, which is what makes a client write to them a permission error.
//
// The legitimate route is unaffected: `requestDataCorrection` writes through the Admin SDK, which rules
// do not govern, and records a DATA_CORRECTION audit entry.
//
// Run: node scripts/check_identity_fields_protected.mjs

import { readFileSync } from "node:fs";

const RULES = "firestore.rules";

/**
 * Fields that establish identity rather than describe a circumstance.
 *
 * Deliberately a short, argued list. `district`/`neighborhood`/`email` are NOT here: the person is the
 * authority on where they live, and a wrong value is a clerical error rather than a claim about who
 * they are. Adding a field here means saying "the platform must not let a client move this".
 */
export const IDENTITY_FIELDS = ["fullName", "phoneNumber"];

/**
 * Fields a client may NEVER write, verified or not.
 *
 * These are not "frozen until verified" -- they are decisions the server makes about an account
 * (a payout destination, a verification verdict), and no client write to them is legitimate at any
 * stage. They live in the blanket privileged list rather than the narrower identity guard.
 */
export const NEVER_WRITABLE_FIELDS = ["phoneVerified", "momoNumberVerified", "momoNumber", "momoNumberUpdatedAt"];

/** Legacy restriction markers remain protected across profile sync and delete/recreate attempts. */
export const LEGACY_HOLD_FIELDS = ["suspended", "isSuspended", "isRestricted"];

/** The body of a rules helper, from its `function` line to the closing brace at the same indentation. */
function helperBody(source, name) {
  const start = source.indexOf(`function ${name}()`);
  if (start === -1) return null;
  const end = source.indexOf("\n    }", start);
  return end === -1 ? null : source.slice(start, end);
}

export function checkIdentityFields(rulesSource) {
  const problems = [];

  // The update-side and create-side twins must both exist; `check_rules_field_parity` enforces that they
  // agree, and this check enforces that identity is in them at all.
  for (const helper of ["touchesPrivilegedUserFields", "createsPrivilegedUserFields"]) {
    const body = helperBody(rulesSource, helper);
    if (body === null) {
      problems.push(`firestore.rules has no readable ${helper}() helper`);
      continue;
    }
    // Find the hasAny([...]) list inside the helper.
    const listStart = body.indexOf("hasAny([");
    if (listStart === -1) {
      problems.push(`firestore.rules ${helper}() has no readable hasAny([...]) list`);
      continue;
    }
    const listEnd = body.indexOf("])", listStart);
    const list = body.slice(listStart, listEnd);

    for (const field of NEVER_WRITABLE_FIELDS) {
      if (!list.includes(`'${field}'`)) {
        problems.push(
          `${helper}() does not protect '${field}', so a signed-in client can rewrite it directly. ` +
            `This is a server decision about an account, not a profile field, and no client write to it ` +
            `is legitimate at any stage.`
        );
      }
    }
  }

  // The identity fields take the NARROWER route: settable during onboarding, frozen once verified.
  // Checked separately because the failure shapes differ -- a missing blanket entry is writable always,
  // while a missing identity guard is writable after verification, which is the case that matters.
  if (!/function changesIdentityField\(\)/.test(rulesSource)) {
    problems.push(
      "firestore.rules has no changesIdentityField() helper, so a verified account's legal name and " +
        "phone number can be rewritten from the client with no request and no audit record"
    );
  } else {
    const body = helperBody(rulesSource, "changesIdentityField");
    for (const field of IDENTITY_FIELDS) {
      if (body === null || !body.includes(`'${field}'`)) {
        problems.push(`changesIdentityField() does not cover '${field}'`);
      }
    }
  }

  // And the guard has to be APPLIED. A helper nothing calls protects nothing.
  if (!/allow update:[^;]*changesIdentityField\(\)/.test(rulesSource)) {
    problems.push("changesIdentityField() is defined but never used in an allow update rule");
  }
  if (!/allow create:[^;]*isVerifiedIdentity\(userId\)/.test(rulesSource)) {
    problems.push(
      "allow create does not consult isVerifiedIdentity, so a verified account can delete its profile " +
        "and recreate it with a different legal name"
    );
  }
  if (!/allow delete:[^;]*isVerifiedIdentity\(userId\)/.test(rulesSource)) {
    problems.push("allow delete does not consult isVerifiedIdentity, so a verified profile can be shed");
  }

  // A protected legacy hold must survive the parent-profile delete path too. The ordinary update guard
  // is not enough: deleting an unverified user document and recreating it would erase the old marker,
  // after which the creation trigger could initialize an empty canonical projection.
  const holdDeleteHelper = helperBody(rulesSource, "hasNoLegacyEnforcementHoldOnProfileDelete");
  if (holdDeleteHelper === null) {
    problems.push("firestore.rules has no hasNoLegacyEnforcementHoldOnProfileDelete() helper");
  } else {
    for (const field of LEGACY_HOLD_FIELDS) {
      if (!holdDeleteHelper.includes(`resource.data.get('${field}', false) == false`)) {
        problems.push(`profile deletion does not preserve the legacy '${field}' hold marker`);
      }
    }
  }
  if (!/allow delete: if isDocOwner\(userId\)[^;]*hasNoLegacyEnforcementHoldOnProfileDelete\(\)/.test(rulesSource)) {
    problems.push("user-profile delete does not apply the fail-closed legacy enforcement-hold guard");
  }
  if (!/allow delete: if isDocOwner\(userId\)[^;]*!accountDeletionLocked\(userId\)/.test(rulesSource)) {
    problems.push("user-profile delete does not respect the server erasure lock");
  }

  // And the predicate has to read BOTH places verification is recorded.
  //
  // This is not hypothetical. `isVerifiedIdentity` read only `worker_kyc`, while the admin review also
  // writes `users/{uid}.workerKycStatus` and the app treats that flag as the answer. An account carrying
  // the APPROVED flag with no `worker_kyc` document -- older rows, or a review that wrote only the
  // profile -- was therefore treated as UNVERIFIED and could rename itself. The rules suite caught it
  // (`a verified worker cannot rewrite the name their KYC was approved against`) only because that test
  // builds precisely that shape; every other test seeds `worker_kyc` and would have passed.
  const predicate = /function isVerifiedIdentity\(uid\) \{([\s\S]*?)\n    \}/.exec(rulesSource);
  if (!predicate) {
    problems.push("firestore.rules has no isVerifiedIdentity(uid) function the guard can read");
  } else {
    const body = predicate[1];
    if (!/documents\/worker_kyc\//.test(body)) {
      problems.push(
        "isVerifiedIdentity does not read `worker_kyc`, the authoritative approval record, so an account " +
          "approved there is treated as unverified"
      );
    }
    if (!/documents\/users\//.test(body) || !/workerKycStatus/.test(body)) {
      problems.push(
        "isVerifiedIdentity does not read `users/{uid}.workerKycStatus`, the flag the admin review and the " +
          "app both use, so an account approved there can still rename itself"
      );
    }
  }

  return problems;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const failures = [];
  const check = (ok, message) => { if (!ok) failures.push(message); };

  const rules = readFileSync(RULES, "utf8");
  for (const problem of checkIdentityFields(rules)) failures.push(`the live tree fails this check: ${problem}`);

  // Selftest 1: the exact defect -- no identity guard at all, so a verified name is rewritable.
  const noGuard = rules.replace(/function changesIdentityField\(\) \{[\s\S]*?\n    \}/, "");
  check(
    checkIdentityFields(noGuard).some((p) => p.includes("changesIdentityField")),
    "the guard did not refuse a tree with no identity-change helper"
  );

  // Selftest 2: the helper exists but is never applied -- a guard that protects nothing.
  const unused = rules.replace(/&& \(!changesIdentityField\(\) \|\| !isVerifiedIdentity\(userId\)\)/, "");
  check(
    checkIdentityFields(unused).some((p) => p.includes("never used")),
    "the guard did not refuse a defined-but-unused identity helper"
  );

  // Selftest 3: the predicate ignores the legacy profile mirror. It is deliberately a fallback only
  // when no canonical `worker_kyc` document exists; removing the full fallback branch must be caught.
  const profileFlagIgnored = rules.replace(
    /\|\|\s*\(!exists\(\/databases\/\$\(database\)\/documents\/worker_kyc\/\$\(uid\)\)[\s\S]*?documents\/users\/\$\(uid\)[\s\S]*?workerKycStatus[\s\S]*?== 'APPROVED'\)/,
    ""
  );
  check(profileFlagIgnored !== rules, "selftest 3 could not remove the profile-flag branch -- it proves nothing");
  check(
    checkIdentityFields(profileFlagIgnored).some((p) => p.includes("workerKycStatus")),
    "the guard did not refuse a predicate that ignores the workerKycStatus flag"
  );

  // Selftest 4: the delete loophole.
  const deletable = rules.replace(
    /(allow delete: if [^;]*&&\s*)!isVerifiedIdentity\(userId\)/,
    "$1true"
  );
  check(
    checkIdentityFields(deletable).some((p) => p.includes("allow delete")),
    "the guard did not refuse a verified profile that can be deleted"
  );

  // Selftest 5: dropping just one legacy hold from the delete predicate is detected.
  const userHoldDeleteBypass = rules.replace(
    "resource.data.get('suspended', false) == false &&",
    "true &&"
  );
  check(
    userHoldDeleteBypass !== rules &&
      checkIdentityFields(userHoldDeleteBypass).some((p) => p.includes("legacy 'suspended' hold marker")),
    "the guard did not refuse a profile-delete predicate that drops the suspended hold"
  );

  // Selftest 6: defining the hold check is not enough; profile deletion must call it.
  const unusedHoldDelete = rules.replace(
    /\s*&&\s*hasNoLegacyEnforcementHoldOnProfileDelete\(\);/,
    ";"
  );
  check(
    unusedHoldDelete !== rules &&
      checkIdentityFields(unusedHoldDelete).some((p) => p.includes("does not apply the fail-closed legacy enforcement-hold guard")),
    "the guard did not refuse a legacy-hold helper that is not applied to profile deletion"
  );

  // Selftest 7: a profile delete cannot run around an active server erasure lock.
  const deleteIgnoresLock = rules.replace(
    /(allow delete: if isDocOwner\(userId\) && )!accountDeletionLocked\(userId\) &&/,
    "$1true &&"
  );
  check(
    deleteIgnoresLock !== rules &&
      checkIdentityFields(deleteIgnoresLock).some((p) => p.includes("does not respect the server erasure lock")),
    "the guard did not refuse a profile-delete rule that bypasses the server erasure lock"
  );

  // Selftest 8: a faithful tree passes, so the guard cannot be satisfied only by failing.
  check(checkIdentityFields(rules).length === 0, "a faithful tree was refused");

  if (failures.length > 0) {
    for (const failure of failures) console.error(`check_identity_fields_protected: ${failure}`);
    process.exit(1);
  }
  console.log(
    `check_identity_fields_protected: OK (${IDENTITY_FIELDS.length} identity field(s) are frozen after verification; ` +
      `${LEGACY_HOLD_FIELDS.length} legacy hold field(s) cannot be changed or erased through profile writes; ` +
      "profile deletion respects the server erasure lock; identity correction remains Admin-SDK-only)"
  );
}
