#!/usr/bin/env node
/**
 * R16: a local notification may only be addressed to an account this device holds.
 *
 * `notifications` carries `ForeignKey(user_profiles.id, onDelete = CASCADE)` and the drawer reads
 * only the signed-in uid's rows. Six call sites in the repository (and two in the ViewModel) were
 * addressed to *other people*:
 *
 *   updateEscrowStatus                  -> assignedProviderId
 *   applyServerConfirmedEscrowRelease   -> the job's assignedProviderId
 *   respondToQuoteInternal              -> the worker who quoted
 *   updateDisputeStatus                 -> the dispute's reportedBy
 *   fileDispute (ViewModel)             -> the other party
 *   a job-status change (ViewModel)     -> assignedProviderId
 *
 * On the actor's own device none of those ids has a `user_profiles` row — providers are seeded into
 * `service_providers`, and a profile exists only for an account that has signed in here — so the
 * insert violated the foreign key. `updateEscrowStatus` is not transactional and its ViewModel
 * caller is a bare `viewModelScope.launch`, so the resulting `SQLiteConstraintException` propagated
 * to the coroutine *after* the escrow transition had been written.
 *
 * The fix is one guard inside `createNotification`, which is why this check is about that function:
 * every caller now goes through it, and a new caller cannot opt out of the rule by constructing an
 * entity with somebody else's id.
 *
 * Usage: node scripts/check_notification_recipient.mjs [--selftest]
 */
import fs from "node:fs";

const REPOSITORY = "app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt";

/**
 * Audit the `createNotification` implementation.
 * @param {string} source repository source
 * @returns {string[]} problems
 */
export function audit(source) {
  const problems = [];
  const at = source.indexOf("suspend fun createNotification(");
  if (at === -1) return ["createNotification is missing from the repository"];

  // Take the body by brace balance.
  const open = source.indexOf("{", at);
  let depth = 0;
  let close = open;
  for (; close < source.length; close++) {
    if (source[close] === "{") depth++;
    else if (source[close] === "}") {
      depth--;
      if (depth === 0) break;
    }
  }
  const body = source.slice(open, close);

  // 1. It must ask whether this device holds the account before inserting.
  if (!/profileExists\s*\(/.test(body)) {
    problems.push(
      "createNotification inserts without checking that this device holds the recipient account, " +
        "so a row for another user violates the notifications.userId foreign key"
    );
  }

  // 2. A blank recipient must be refused (it can never satisfy the foreign key).
  if (!/isBlank\(\)/.test(body)) {
    problems.push("createNotification does not refuse a blank recipient");
  }

  // 3. The insert must come after the checks, not before them.
  const insertAt = body.indexOf("insertNotification(");
  const guardAt = Math.max(body.indexOf("profileExists("), body.indexOf("isBlank()"));
  if (insertAt >= 0 && guardAt >= 0 && insertAt < guardAt) {
    problems.push("createNotification inserts before it checks the recipient");
  }

  return problems;
}

// ---------------------------------------------------------------- selftest

function selftest() {
  const fails = [];
  const eq = (label, got, want) => {
    if (got !== want) fails.push(`${label}: expected ${want}, got ${got}`);
  };

  const fixed = `
    suspend fun createNotification(notification: NotificationEntity): Boolean {
        val recipient = notification.userId
        if (recipient.isBlank()) return false
        if (db.userProfileDao().profileExists(recipient) == 0) return false
        db.notificationDao().insertNotification(notification)
        return true
    }`;
  eq("the fixed function passes", audit(fixed).length, 0);

  const unguarded = `
    suspend fun createNotification(notification: NotificationEntity) {
        db.notificationDao().insertNotification(notification)
    }`;
  eq("an unguarded insert is caught", audit(unguarded).length > 0, true);

  const noBlank = `
    suspend fun createNotification(notification: NotificationEntity): Boolean {
        if (db.userProfileDao().profileExists(notification.userId) == 0) return false
        db.notificationDao().insertNotification(notification)
        return true
    }`;
  eq("a missing blank check is caught", audit(noBlank).some((p) => p.includes("blank")), true);

  const wrongOrder = `
    suspend fun createNotification(notification: NotificationEntity): Boolean {
        db.notificationDao().insertNotification(notification)
        if (notification.userId.isBlank()) return false
        if (db.userProfileDao().profileExists(notification.userId) == 0) return false
        return true
    }`;
  eq("an insert before the checks is caught", audit(wrongOrder).length > 0, true);

  eq("a missing function is reported", audit("fun other() {}").length, 1);

  if (fails.length) {
    for (const f of fails) console.error("  FAIL " + f);
    console.error(`check_notification_recipient --selftest: ${fails.length} failed`);
    process.exit(1);
  }
  console.log("check_notification_recipient --selftest: OK (fixed, unguarded, no-blank, wrong order, missing)");
}

// ---------------------------------------------------------------- main

if (process.argv.includes("--selftest")) {
  selftest();
} else if (!fs.existsSync(REPOSITORY)) {
  console.error(`check_notification_recipient: ${REPOSITORY} is missing`);
  process.exit(1);
} else {
  const problems = audit(fs.readFileSync(REPOSITORY, "utf8"));
  if (problems.length > 0) {
    for (const p of problems) console.error(`  ${p}`);
    console.error(`\ncheck_notification_recipient: ${problems.length} problem(s)`);
    process.exit(1);
  }
  console.log(
    "check_notification_recipient: OK (a local notification is only stored for an account this device holds)"
  );
}
