#!/usr/bin/env node
/**
 * R15: notification read state, and developer affordances that ship to users.
 *
 * Two defects, both about the app telling the user something it should not.
 *
 * 1. OPENING ONE NOTIFICATION CLEARED EVERY BADGE.
 *
 *    The drawer had no per-row read path. Its click handler called
 *    `markAllNotificationsRead()`, so tapping a single "your quote was accepted" marked every other
 *    unread message read as well -- including ones the user never saw. The unread badge is the only
 *    signal that a message arrived, so clearing it silently is how a user misses a message without
 *    ever being told there was one.
 *
 *    The correct primitive (`repository.markNotificationRead`) already existed and had zero
 *    callers. A primitive with no caller is not a feature; it is a latent fix.
 *
 * 2. A TEST BUTTON WAS IN THE SHIPPED APP.
 *
 *    `NotificationDrawer` rendered "Trigger Test OS Notification", which posts a hardcoded
 *    "Plumbing repair request in Sunnyside with UGX 150,000 budget in Escrow" through the real
 *    system-notification channel. For a resident elsewhere in the country that is a fabricated job
 *    alert indistinguishable from a true one.
 *
 * Usage: node scripts/check_notification_read_state.mjs [--selftest]
 */
import fs from "node:fs";

const DRAWER = "app/src/main/java/com/example/ui/components/NotificationDrawer.kt";
const MAIN = "app/src/main/java/com/example/ui/screens/MainScreen.kt";
const VM = "app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt";

/** Remove line and block comments so prose is never read as code. */
function stripComments(source) {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
}

/**
 * @param {{drawer: string, main: string, vm: string}} files
 * @returns {string[]} problems
 */
export function audit(files) {
  const problems = [];
  const main = stripComments(files.main);
  const drawer = stripComments(files.drawer);
  const vm = stripComments(files.vm);

  // 1. A notification click must read that one notification, not all of them.
  const clickHandler = /fun handleNotificationClick\([^)]*\)\s*\{([\s\S]*?)\n    \}/.exec(main);
  if (clickHandler === null) {
    problems.push("could not find the notification click handler in MainScreen");
  } else {
    const body = clickHandler[1];
    if (/markAllNotificationsRead\s*\(/.test(body)) {
      problems.push(
        "the notification click handler marks every notification read, so one tap clears badges " +
          "the user never opened"
      );
    }
    if (!/markNotificationRead\s*\(\s*notification\.id\s*\)/.test(body)) {
      problems.push("the click handler does not mark the tapped notification itself read");
    }
  }

  // 2. The per-row read must exist and be ownership-scoped.
  const perRow = /fun markNotificationRead\(notificationId: String\)\s*\{([\s\S]*?)\n    \}/.exec(vm);
  if (perRow === null) {
    problems.push("the view model has no per-notification read path");
  } else if (!/userId/.test(perRow[1]) || !/\.userId\s*==\s*userId/.test(perRow[1])) {
    problems.push(
      "the per-notification read is not scoped to the authenticated user's own rows"
    );
  }

  // 3. Developer affordances must not reach a release build.
  if (/Trigger Test OS Notification/.test(drawer)) {
    const gated = /hasSystemPermission\s*&&\s*BuildConfig\.DEBUG/.test(drawer);
    if (!gated) {
      problems.push(
        "the drawer ships a button that posts a fake job alert; it must be gated on BuildConfig.DEBUG"
      );
    }
  }

  return problems;
}

// ---------------------------------------------------------------- selftest

function selftest() {
  const fails = [];
  const eq = (label, got, want) => {
    if (got !== want) fails.push(`${label}: expected ${want}, got ${got}`);
  };

  const fixed = {
    drawer: `if (hasSystemPermission && BuildConfig.DEBUG) { Text("Trigger Test OS Notification") }`,
    main: `    fun handleNotificationClick(notification: NotificationEntity) {
        viewModel.markNotificationRead(notification.id)
        viewModel.setNotificationDrawerOpen(false)
    }`,
    vm: `    fun markNotificationRead(notificationId: String) {
        viewModelScope.launch {
            val owned = notifications.value.any { it.id == notificationId && it.userId == userId }
        }
    }`,
  };
  eq("the fix passes", audit(fixed).length, 0);

  const markAll = {
    ...fixed,
    main: `    fun handleNotificationClick(notification: NotificationEntity) {
        viewModel.markAllNotificationsRead()
    }`,
  };
  eq(
    "marking all read on one tap is caught",
    audit(markAll).some((p) => p.includes("marks every notification read")),
    true
  );

  const noPerRow = {
    ...fixed,
    main: `    fun handleNotificationClick(notification: NotificationEntity) {
        viewModel.setNotificationDrawerOpen(false)
    }`,
  };
  eq(
    "a click that reads nothing is caught",
    audit(noPerRow).some((p) => p.includes("does not mark the tapped")),
    true
  );

  const unscoped = {
    ...fixed,
    vm: `    fun markNotificationRead(notificationId: String) {
        viewModelScope.launch {
            repository.markNotificationRead(notificationId)
        }
    }`,
  };
  eq(
    "an unscoped per-row read is caught",
    audit(unscoped).some((p) => p.includes("not scoped")),
    true
  );

  const ungated = {
    ...fixed,
    drawer: `if (hasSystemPermission) { Text("Trigger Test OS Notification") }`,
  };
  eq(
    "a release-build test button is caught",
    audit(ungated).some((p) => p.includes("fake job alert")),
    true
  );

  const noButton = { ...fixed, drawer: `Column { Text("Notifications") }` };
  eq("a drawer with no test button passes", audit(noButton).length, 0);

  if (fails.length) {
    for (const f of fails) console.error("  FAIL " + f);
    console.error(`check_notification_read_state --selftest: ${fails.length} failed`);
    process.exit(1);
  }
  console.log(
    "check_notification_read_state --selftest: OK (fix, mark-all, no read, unscoped, ungated test button, no button)"
  );
}

// ---------------------------------------------------------------- main

if (process.argv.includes("--selftest")) {
  selftest();
} else {
  for (const path of [DRAWER, MAIN, VM]) {
    if (!fs.existsSync(path)) {
      console.error(`check_notification_read_state: ${path} is missing`);
      process.exit(1);
    }
  }
  const problems = audit({
    drawer: fs.readFileSync(DRAWER, "utf8"),
    main: fs.readFileSync(MAIN, "utf8"),
    vm: fs.readFileSync(VM, "utf8"),
  });
  if (problems.length > 0) {
    for (const p of problems) console.error(`  ${p}`);
    console.error(`\ncheck_notification_read_state: ${problems.length} problem(s) with read state`);
    process.exit(1);
  }
  console.log(
    "check_notification_read_state: OK (one tap clears one badge; test alerts are debug-only)"
  );
}
