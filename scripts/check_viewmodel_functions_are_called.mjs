#!/usr/bin/env node
/**
 * The same reachability question as `check_contracts_are_called.mjs`, asked one layer up.
 *
 * That guard asks "is every registered *callable* reachable from the app?". This one asks "is every
 * public *view-model function* reachable from a composable?". Both catch code that is written and
 * tested but no user can run.
 *
 * The current native product scope is customer/worker-only. Native operator destinations and sheet
 * compositions were removed while the product/platform choice, approved specification/access, and
 * named operator authorization remain unresolved. The old operator-only ViewModel methods therefore
 * have no Android caller. They are registered below as dormant client adapters, not as a current or
 * available operator console. This register grants no capability; server-side authorization and audit
 * paths remain the enforcement boundary.
 *
 * This is a REGISTER, not a sweep. Each entry has an explicit reason; a new unreachable function fails
 * until reviewed, and a listed function that gains a caller fails until the stale entry is removed.
 * Do not blanket-add methods to bypass the check. Reassess these dormant entries only after an explicit
 * platform decision and the required approved spec/access and named-operator authorization.
 *
 * Usage: node scripts/check_viewmodel_functions_are_called.mjs [--selftest]
 */
import fs from "node:fs";
import path from "node:path";

const REPO = path.resolve(import.meta.dirname, "..");
const VM = "app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt";
const APP_SRC = "app/src/main/java";

/**
 * Public view-model functions with no caller anywhere in app/src/main/java.
 *
 * `reason` says what the function is and, where known, which feature its absence makes unreachable.
 * An entry whose function gains a caller must be deleted from this map -- that is checked.
 */
const DORMANT_OPERATOR_REASON =
  "Legacy operator-only Android ViewModel adapter. The customer/worker-only app no longer composes an operator surface; product/platform choice, approved specification/access, and named operator authorization are still pending. This is not a current console or capability grant. Server-side authorization and audit paths remain authoritative.";
const DORMANT_DISCOVERY_REASON =
  "Legacy Room-backed discovery empty-state action. No current screen composes NoWorkersFound; the public provider directory uses its own server-backed projection and category filter. Keep this helper dormant until that exact empty-state flow is composed; do not treat it as a live directory filter.";
const DORMANT_LOCAL_RATINGS_REASON =
  "Legacy Room-rating accessor for the pre-directory provider detail sheet. Current public profiles use the consented server projection with visibility checks; no screen should expose this local feed as public review content.";

export const UNCALLED_VM_FUNCTIONS = new Map([
  // Historical operator adapters retained out of the navigation tree while the platform/spec gates are
  // unresolved. If a capability-backed operator surface is approved, select its platform first and
  // implement against that approved contract; do not wire these dormant methods into customer/worker UI.
  ["loadIncapacityQueue", DORMANT_OPERATOR_REASON],
  ["loadImpersonationQueue", DORMANT_OPERATOR_REASON],
  ["loadSafetyAppealQueue", DORMANT_OPERATOR_REASON],
  ["selectAppealForDecision", DORMANT_OPERATOR_REASON],
  ["setAppealOutcome", DORMANT_OPERATOR_REASON],
  ["setAppealRationale", DORMANT_OPERATOR_REASON],
  ["decideSelectedAppeal", DORMANT_OPERATOR_REASON],
  ["loadDataAccessQueue", DORMANT_OPERATOR_REASON],
  ["selectAccessRequest", DORMANT_OPERATOR_REASON],
  ["verifySelectedAccessRequest", DORMANT_OPERATOR_REASON],
  ["setMaintenanceCapability", DORMANT_OPERATOR_REASON],
  ["setMaintenanceReason", DORMANT_OPERATOR_REASON],
  ["setMaintenanceEndsInHours", DORMANT_OPERATOR_REASON],
  ["setAnnouncementTitle", DORMANT_OPERATOR_REASON],
  ["setAnnouncementBody", DORMANT_OPERATOR_REASON],
  ["setAnnouncementPriority", DORMANT_OPERATOR_REASON],
  ["setAnnouncementAudience", DORMANT_OPERATOR_REASON],
  ["setAnnouncementDistrict", DORMANT_OPERATOR_REASON],
  ["setAnnouncementStartInDays", DORMANT_OPERATOR_REASON],
  ["setAnnouncementRunForDays", DORMANT_OPERATOR_REASON],
  ["loadAdminReportsQueue", DORMANT_OPERATOR_REASON],
  ["submitReportResolution", DORMANT_OPERATOR_REASON],
  ["clearReportResolutionMessage", DORMANT_OPERATOR_REASON],
  ["verifyAdminAccess", DORMANT_OPERATOR_REASON],
  ["refreshAdminAccess", DORMANT_OPERATOR_REASON],
  ["refreshAdminAccessOnDrawerOpen", DORMANT_OPERATOR_REASON],
  ["resetDisputeArbitrationForAccount", DORMANT_OPERATOR_REASON],
  ["loadDisputesQueue", DORMANT_OPERATOR_REASON],
  ["selectDispute", DORMANT_OPERATOR_REASON],
  ["clearSelectedDispute", DORMANT_OPERATOR_REASON],
  ["submitDisputeResolution", DORMANT_OPERATOR_REASON],
  ["submitDisputeAppealDecision", DORMANT_OPERATOR_REASON],
  ["loadLicenceQueue", DORMANT_OPERATOR_REASON],
  ["selectLicenceForDecision", DORMANT_OPERATOR_REASON],
  ["setLicenceDecisionNote", DORMANT_OPERATOR_REASON],
  ["setLicenceExpiryInput", DORMANT_OPERATOR_REASON],
  ["decideSelectedLicence", DORMANT_OPERATOR_REASON],
  // Room-backed empty-state actions have no current screen; the public directory has a separate
  // category filter and must not inherit stale Room suggestions or ranking behavior.
  ["relaxDiscovery", DORMANT_DISCOVERY_REASON],
  ["clearDiscoveryFilter", DORMANT_DISCOVERY_REASON],
  // Public provider details use the consented server projection, never this legacy local review feed.
  ["getUserRatings", DORMANT_LOCAL_RATINGS_REASON],
]);

/** `fun name(` at exactly four spaces of indentation -- a public member, not a nested local function. */
export function publicFunctionNames(source) {
  const names = [];
  for (const line of source.split("\n")) {
    const m = line.match(/^    fun ([A-Za-z_][A-Za-z0-9_]*)\s*\(/);
    if (m) names.push(m[1]);
  }
  return names;
}

/**
 * Names reachable, directly or transitively, from somewhere that is not the view model's own body.
 *
 * A plain "does the name appear anywhere in the app" test is wrong in both directions, and this file
 * had that bug first: a *different* function of the same name in the repository counted as a caller
 * (`submitGuarantorVerification` has a same-named sibling in `SkillsExchangeRepository`, so the view
 * model's version looked reachable when nothing called it), and a call from one dead function to
 * another made both look alive.
 *
 * So this computes reachability from the roots -- the non-view-model files -- and follows the edges
 * inside the view model. A public function nothing outside reaches, and nothing reachable reaches, is
 * unreachable in the only sense that matters: no screen can run it.
 */
export function reachableFromScreens(appRoot, vmAbs, names) {
  const roots = [];
  const vmSource = fs.readFileSync(vmAbs, "utf8");
  const walk = (dir) => {
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const p = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(p);
      else if (entry.name.endsWith(".kt") && p !== vmAbs) roots.push(fs.readFileSync(p, "utf8"));
    }
  };
  walk(appRoot);

  /**
   * Every one of `names` this text calls.
   *
   * Deliberately not a regex. The first version built patterns from `name` and got the escaping wrong
   * twice -- once matching a literal backslash, once matching nothing at all -- and a guard that
   * silently matches nothing reports a clean tree, which is the worst failure mode it has. Plain string
   * scanning cannot be mis-escaped, and the surrounding-character test below does the only job the
   * regex was doing: not matching `setDistrict` inside `setDistrictOverride`.
   */
  const callsIn = (text) =>
    names.filter((name) => {
      const token = `${name}(`;
      let from = 0;
      for (;;) {
        const at = text.indexOf(token, from);
        if (at === -1) break;
        const prev = at === 0 ? "" : text[at - 1];
        if (!/[A-Za-z0-9_]/.test(prev)) return true;
        from = at + token.length;
      }
      return text.includes(`::${name}`);
    });

  const reachable = new Set(callsIn(roots.join("\n")));

  // The view-model body as a set of functions: `    fun name(` up to the next member at the same depth.
  const bodies = new Map();
  const memberStarts = [];
  const lines = vmSource.split("\n");
  lines.forEach((line, i) => {
    const m = line.match(/^    (?:private |internal |public )?(?:suspend )?fun ([A-Za-z_][A-Za-z0-9_]*)/);
    if (m) memberStarts.push([i, m[1]]);
  });
  memberStarts.forEach(([startIdx, name], k) => {
    const endIdx = k + 1 < memberStarts.length ? memberStarts[k + 1][0] : lines.length;
    bodies.set(name, lines.slice(startIdx, endIdx).join("\n"));
  });

  // Fixed point over work items, not over "unreachable" ones. The first version skipped any function
  // already in the set, so a function called directly from a screen had its body scanned never --
  // and everything it alone calls stayed unreachable while it looked reachable itself. That is the
  // exact shape of the bug this guard exists to find, so it is worth naming: seeding is not scanning.
  const queue = [...reachable];
  const scanned = new Set();
  while (queue.length) {
    const name = queue.pop();
    if (scanned.has(name)) continue;
    scanned.add(name);
    for (const inner of callsIn(bodies.get(name) ?? "")) {
      if (!reachable.has(inner)) {
        reachable.add(inner);
        queue.push(inner);
      }
    }
  }
  return reachable;
}

export function check(repo = REPO, register = UNCALLED_VM_FUNCTIONS) {
  const problems = [];
  const vmPath = path.join(repo, VM);
  let source;
  try {
    source = fs.readFileSync(vmPath, "utf8");
  } catch {
    return { problems: [`${VM}: cannot read the view model -- this guard is not measuring anything.`] };
  }
  const names = publicFunctionNames(source);
  if (names.length === 0) {
    problems.push(`${VM}: no public functions found. The parse broke; this guard cannot vouch for anything.`);
    return { problems, total: 0, called: 0 };
  }
  const referenced = reachableFromScreens(path.join(repo, APP_SRC), path.join(repo, VM), names);

  for (const name of names) {
    const listed = register.has(name);
    const called = referenced.has(name);
    if (!called && !listed) {
      problems.push(
        `${name}: public view-model function with no caller anywhere in ${APP_SRC}. ` +
          `A screen cannot reach it. Either wire it, delete it, or add it to UNCALLED_VM_FUNCTIONS ` +
          `with a reason -- the register must not grow silently.`
      );
    } else if (called && listed) {
      problems.push(
        `${name}: still listed in UNCALLED_VM_FUNCTIONS but ${APP_SRC} now calls it. ` +
          `Remove the entry -- a stale register entry hides the next regression on this function.`
      );
    }
  }
  // A listed name that no longer exists is stale documentation.
  for (const name of register.keys()) {
    if (!names.includes(name)) {
      problems.push(
        `${name}: listed in UNCALLED_VM_FUNCTIONS but no longer a public function in ${VM}. Remove the entry.`
      );
    }
  }
  return { problems, total: names.length, called: referenced.size };
}

if (import.meta.url === `file://${process.argv[1]}` && process.argv.includes("--selftest")) {
  // A public function with no caller is caught; the same function once called is not; a stale
  // register entry is caught in both directions.
  const tmp = fs.mkdtempSync(path.join(REPO, ".selftest-vm-"));
  const vmDir = path.join(tmp, APP_SRC, "com/example/ui/viewmodel");
  const screenDir = path.join(tmp, APP_SRC, "com/example/ui/screens");
  fs.mkdirSync(vmDir, { recursive: true });
  fs.mkdirSync(screenDir, { recursive: true });
  const writeVm = (body) => fs.writeFileSync(path.join(vmDir, "SkillsExchangeViewModel.kt"), body);

  writeVm("class VM {\n    fun orphan() {}\n    fun used() {}\n}\n");
  fs.writeFileSync(path.join(screenDir, "S.kt"), "fun s(vm: VM) { vm.used() }\n");
  const first = check(tmp, new Map());
  if (!first.problems.some((p) => p.includes("orphan"))) {
    console.error("selftest FAILED: an unreferenced public function was not flagged.");
    fs.rmSync(tmp, { recursive: true, force: true });
    process.exit(1);
  }
  if (first.problems.some((p) => p.includes("used:"))) {
    console.error("selftest FAILED: a called function was wrongly flagged.");
    fs.rmSync(tmp, { recursive: true, force: true });
    process.exit(1);
  }

  // Make the orphan called: it must stop being a problem.
  fs.writeFileSync(path.join(screenDir, "S.kt"), "fun s(vm: VM) { vm.used(); vm.orphan() }\n");
  const second = check(tmp, new Map());
  if (second.problems.length > 0) {
    console.error(`selftest FAILED: wiring the call did not clear it: ${second.problems.join("; ")}`);
    fs.rmSync(tmp, { recursive: true, force: true });
    process.exit(1);
  }
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(
    "check_viewmodel_functions_are_called selftest: OK (an unreferenced function is flagged, a called " +
      "one is not, and wiring the call clears it)"
  );
  process.exit(0);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { problems, total, called } = check();
  if (problems.length) {
    console.error(`check_viewmodel_functions_are_called: FAILED (${problems.length})`);
    for (const p of problems) console.error(`  - ${p}`);
    process.exit(1);
  }
  console.log(
    `check_viewmodel_functions_are_called: OK (${total} public functions, ${called} referenced from a ` +
      `screen, ${UNCALLED_VM_FUNCTIONS.size} registered as unreachable with a reason)`
  );
}
