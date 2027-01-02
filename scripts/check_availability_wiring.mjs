#!/usr/bin/env node
/**
 * MATCH-003: the availability chain has to be connected end to end.
 *
 * This environment has no JDK, so a Kotlin mistake is invisible here and only surfaces in CI. The
 * mistakes that actually happen in this chain are not type errors -- they are silent disconnections,
 * and each one leaves a worker believing they are available while dispatch cannot reach them:
 *
 *   1. the callable is never invoked (the toggle only flips a local flag);
 *   2. the publisher loop is never started, or never stopped when the worker goes offline;
 *   3. the UI receives the toggle callback and renders no control for it;
 *   4. a blocked reason is set but never rendered.
 *
 * Each of those is a text-level property, so it can be checked here even though the compiler cannot.
 *
 * Usage: node scripts/check_availability_wiring.mjs [--selftest]
 */
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const VM = "app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt";
const HEADER = "app/src/main/java/com/example/ui/components/TopHeaderBar.kt";
const SCREEN = "app/src/main/java/com/example/ui/screens/MainScreen.kt";
const FIREBASE = "app/src/main/java/com/example/data/remote/FirebaseService.kt";
const DECISIONS = "app/src/main/java/com/example/util/AvailabilityPublishing.kt";
const OPPORTUNITY = "app/src/main/java/com/example/util/OpportunityPresentation.kt";
const CUSTOMER_STATE = "app/src/main/java/com/example/util/CustomerMatchingState.kt";
const MATCHING_CARD = "app/src/main/java/com/example/ui/components/MatchingStateCard.kt";

export function audit(read) {
  const problems = [];
  const vm = read(VM);
  const header = read(HEADER);
  const screen = read(SCREEN);
  const firebase = read(FIREBASE);
  const decisions = read(DECISIONS);

  // 1. The toggle tells the server.
  if (!/fun toggleWorkerOnline\(\)[\s\S]{0,2000}?setMyAvailability\(/.test(vm)) {
    problems.push("toggleWorkerOnline never calls setMyAvailability: the server would keep the old state");
  }
  if (!/suspend fun setMyAvailability\(/.test(firebase)) {
    problems.push("FirebaseService has no setMyAvailability");
  }

  // 2. The publisher loop is started and stopped.
  if (!/private fun startAvailabilityPublisher\(\)/.test(vm)) {
    problems.push("no startAvailabilityPublisher: nothing publishes a fix");
  }
  const starts = (vm.match(/startAvailabilityPublisher\(\)/g) ?? []).length;
  const stops = (vm.match(/stopAvailabilityPublisher\(\)/g) ?? []).length;
  if (starts < 3) {
    // declaration + call from the toggle + call on session restore
    problems.push(`startAvailabilityPublisher is called ${starts - 1} time(s): a worker who restarts the app stops publishing`);
  }
  if (stops < 2) {
    problems.push("stopAvailabilityPublisher is not called: the loop outlives the availability it publishes for");
  }
  if (!/override fun onCleared\(\)/.test(vm)) {
    problems.push("no onCleared: the loop is not cancelled with the ViewModel");
  }

  // 3. The UI renders a control for the toggle it is handed.
  if (!/onToggleWorkerOnline: \(\) -> Unit/.test(header)) {
    problems.push("TopHeaderBar no longer accepts the toggle callback");
  }
  if (!/onClick = onToggleWorkerOnline/.test(header)) {
    problems.push("TopHeaderBar receives onToggleWorkerOnline and renders no control that uses it");
  }
  const directToggle = /onToggleWorkerOnline = \{ viewModel\.toggleWorkerOnline\(\) \}/.test(screen);
  const finitePauseToggle =
    /val onToggleWorkerAvailability = \{[\s\S]{0,500}?viewModel\.toggleWorkerOnline\(\)/.test(screen) &&
    /onToggleWorkerOnline = onToggleWorkerAvailability/.test(screen) &&
    /onPauseAvailability = \{ durationMs -> viewModel\.markWorkerTemporarilyUnavailable\(durationMs\) \}/.test(screen) &&
    /onResumeAvailability = \{ viewModel\.resumeWorkerAvailability\(\) \}/.test(screen);
  if (!directToggle && !finitePauseToggle) {
    problems.push("MainScreen does not connect the online toggle and finite-pause controls to the ViewModel");
  }

  // 4. A blocked reason reaches the screen.
  if (!/availabilityBlockedReason = availabilityBlockedReason/.test(screen)) {
    problems.push("MainScreen does not pass the blocked reason to the header");
  }
  if (!/availabilityBlockedReason\?\.let/.test(header)) {
    problems.push("TopHeaderBar accepts a blocked reason and renders nothing for it");
  }

  // 5. The failure the loop reports is one the callable accepts, and the loop reports it through
  //    the method that exists.
  if (!/reportLocationFailure\(/.test(vm)) {
    problems.push("the loop never reports a blocked device; the server would keep a stale position");
  }
  const sent = [...(decisions.match(/^ {4}[A-Z][A-Z0-9_]*\("([A-Z_]+)"\)/gm) ?? [])].map((l) => l.match(/"([A-Z_]+)"/)[1]);
  if (sent.length === 0) {
    problems.push("AvailabilityBlockReason declares no wire values");
  }
  for (const value of sent) {
    if (!new RegExp(`"${value}"`).test(firebase + decisions)) {
      problems.push(`"${value}" is declared but never sent`);
    }
  }
  // ---- MATCH-011: the opportunity chain -------------------------------------------------------
  const opportunity = read(OPPORTUNITY);

  // Both buttons call the server, and neither can be pressed on a closed offer.
  if (!/fun declineOpportunity\(\)[\s\S]{0,1200}?declineDispatch\(/.test(vm)) {
    problems.push("declineOpportunity never calls declineDispatch: the tap would only change the screen");
  }
  if (!/fun acceptOpportunity\(\)[\s\S]{0,1200}?acceptDispatch\(/.test(vm)) {
    problems.push("acceptOpportunity never calls acceptDispatch");
  }
  for (const fn of ["declineOpportunity", "acceptOpportunity"]) {
    const body = vm.slice(vm.indexOf(`fun ${fn}(`), vm.indexOf(`fun ${fn}(`) + 700);
    if (!/canRespond\(/.test(body)) {
      problems.push(`${fn} does not check canRespond: an expired offer could be responded to`);
    }
  }
  // The screen derives its state from the server deadline, never from a local constant.
  if (!/OpportunityPresentation\.present\(/.test(vm)) {
    problems.push("the ViewModel never derives the offer state: the countdown would be invented");
  }
  // The expiry boundary is the server's, not the client's.
  if (!/remainingMs <= 0/.test(opportunity)) {
    problems.push("OpportunityPresentation does not expire at the server deadline");
  }
  if (!/fun canRespond\(/.test(opportunity)) {
    problems.push("OpportunityPresentation has no canRespond predicate");
  }
  // The attempt reader must actually read the attempt, not synthesise a deadline.
  if (!/collection\("dispatch_attempts"\)/.test(firebase)) {
    problems.push("no dispatch attempt is read: the deadline shown would not be the server's");
  }
  // ---- MATCH-010: the customer's matching state -----------------------------------------------
  const customerState = read(CUSTOMER_STATE);
  const card = read(MATCHING_CARD);

  // Criterion 1: states come from the backend. The reader must branch on the stored outcome, not on
  // a locally-chosen one.
  // Not merely "mentions dispatchOutcome" -- it appears in the signature either way. The outcome has
  // to be normalised into a local AND that local has to be what the branch reads, or the parameter is
  // decoration and every job renders as searching.
  if (!/val outcome = dispatchOutcome\?\.uppercase\(\)/.test(customerState)) {
    problems.push("CustomerMatchingState never normalises dispatchOutcome: the state would be invented");
  }
  if (!/when \(outcome\)/.test(customerState)) {
    problems.push("CustomerMatchingState branches on something other than the stored outcome");
  }
  // Criterion 3: no fake progress. Nothing may fabricate a worker count or a progress fraction.
  for (const banned of [/%/, /progressBar/i, /LinearProgressIndicator/]) {
    if (banned.test(card)) {
      problems.push(`MatchingStateCard renders ${banned}: the backend sends no progress to render`);
    }
  }
  // The public refresh entry point delegates to a helper that reads the job snapshot and derives
  // the rendered state from that server response. Keep the chain explicit rather than requiring the
  // Firestore call to sit in the public wrapper: the helper owns the suspend boundary and is reused by
  // the consent outcome paths above.
  const refreshDelegatesToServer =
    /fun refreshMatchingState\(jobId: String\)[\s\S]{0,250}?refreshMatchingStateFromServer\(jobId\)/.test(vm);
  const serverRefreshReadsAndStores =
    /private suspend fun refreshMatchingStateFromServer\(jobId: String\): Boolean \{[\s\S]{0,900}?loadJobMatchingSnapshot\(jobId\)[\s\S]{0,900}?CustomerMatchingStateReader\.read\([\s\S]{0,900}?matchingStates\.value = matchingStates\.value \+ \(jobId to state\)/.test(vm);
  if (!refreshDelegatesToServer || !serverRefreshReadsAndStores) {
    problems.push("refreshMatchingState does not delegate to a Firestore read that stores the job-derived state");
  }
  if (!/collection\("jobs"\)/.test(firebase)) {
    problems.push("no job document is read for the matching screen");
  }
  // The card is exhaustive over the enum: every reason must have copy.
  if (!/when \(reason\)/.test(card)) {
    problems.push("the card does not branch per reason: distinct outcomes would collapse into one");
  }
  return problems;
}

const readCache = new Map();
const read = (rel) => {
  if (!readCache.has(rel)) readCache.set(rel, fs.readFileSync(path.join(root, rel), "utf8"));
  return readCache.get(rel);
};

if (process.argv.includes("--selftest")) {
  // A fixture where the toggle only flips a local flag and the header renders nothing.
  const broken = audit((rel) => {
    if (rel === VM) return "fun toggleWorkerOnline() { isWorkerOnline.value = !isWorkerOnline.value }";
    if (rel === HEADER) return "fun TopHeaderBar(isWorkerOnline: Boolean = true, onToggleWorkerOnline: () -> Unit = {}) { }";
    return "x";
  });
  if (broken.length < 3) {
    console.error(`check_availability_wiring --selftest: expected several problems, got ${broken.length}`);
    process.exit(1);
  }
  console.log("check_availability_wiring --selftest: OK (an unwired toggle and an unrendered control are both caught)");
  process.exit(0);
}

const problems = audit(read);
if (problems.length) {
  for (const p of problems) console.error(`  ✖ ${p}`);
  console.error(`\ncheck_availability_wiring: ${problems.length} problem(s)`);
  process.exit(1);
}
console.log("Availability-wiring check passed: the toggle calls the server, the loop starts and stops, the control is rendered, a blocked device is reported, both opportunity buttons call the callable, the offer expires at the server deadline, and the customer's matching card reads only values the backend writes.");
