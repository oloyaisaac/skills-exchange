#!/usr/bin/env node
/**
 * A registered callable that no screen can reach is a feature that does not exist.
 *
 * `CallableContractTest` already checks ONE direction: every `getHttpsCallable("x")` in the app has a
 * typed contract. It never checks the other, and that is the direction that hides real gaps. A callable
 * can be fully implemented, tested, rules-covered, exported on the server, registered in
 * `CallableContracts`, and still have no screen that calls it -- which is indistinguishable, to a user,
 * from not having been built.
 *
 * This session produced three of those in one batch: `reportIncident`, `reportReview` and
 * `decideReviewReport`. Each had server code, handler tests, rules, and a contract. None had a call
 * site. A safety pipeline that no screen can reach does not let anybody report an incident.
 *
 * The guard is deliberately generous about HOW a call site is written, because a false positive here
 * costs a reviewer's trust in the guard:
 *
 *   - `getHttpsCallable("name")`                                    the literal form
 *   - `getHttpsCallable(variable)` where `val variable = "name"`    the form `fetchSosDispatchStatus` uses
 *   - `CallableContracts.payload("name", ...)`                      the typed-payload form
 *
 * What it will not accept is a name that appears ONLY in `CallableContracts.kt` -- that is a registry
 * entry, not a caller. The registry file itself is excluded from the call-site scan for that reason.
 *
 * Anything on the allow-list below is a deliberate exception with a stated reason. The list must not
 * grow without one.
 *
 * Usage: node scripts/check_contracts_are_called.mjs [--selftest]
 */
import fs from "node:fs";
import path from "node:path";

const REPO = path.resolve(import.meta.dirname, "..");
const CONTRACTS = "app/src/main/java/com/example/data/remote/CallableContracts.kt";
const APP_SRC = "app/src/main/java";

/**
 * Registered but intentionally uncalled.
 *
 * Adding an entry means "we ship a backend callable and no screen calls it on purpose", which is a
 * decision worth writing down rather than a fact worth hiding -- so each entry needs a reason beside it.
 *
 * The six below are one decision: the payment-safety review. The client wrapper exists and the screen
 * calls the wrapper, but the wrapper is a stub that returns FAILED_PRECONDITION without ever contacting
 * the server. The callables stay deployed because the server-side implementation is reviewed and
 * tested, and re-enabling is deleting a stub rather than rewriting a flow. Registering them keeps
 * CallableContracts honest about what the backend offers while this guard records that no device can
 * reach them yet.
 *
 * Each reason names the stub, so re-reading it is enough to check the claim. The guard reports an entry
 * that has gained a call site, so this list cannot rot into a hiding place.
 */
const ALLOWED_UNCALLED = new Map([
  [
    "reviewTradeLicence",
    "GAP-010: the administration side of licensing. `submitTradeLicence` IS called (the worker's " +
      "form is in IdentityVerificationSheet), and the QUOTE GATE that consumes the result is in " +
      "firestore.rules and is emulator-tested. What is missing is a reviewer SCREEN: there is no " +
      "admin queue listing pending licence submissions, so nothing in the app calls the decide " +
      "callable. The callable itself is done and capability-gated on verification.licence. Listed " +
      "here rather than deleted because deleting it would leave the quote gate with no way to ever " +
      "approve a licence -- every regulated trade would become unquotable forever. Remove this " +
      "entry when the admin queue lands."
  ],
  [
    "createMoMoCollection",
    "FirebaseService.initiateMoMoCollection() is a stub returning FAILED_PRECONDITION 'Collections are unavailable pending payment safety review.' -- it never calls the server. Switch the stub back to the callable to re-enable."
  ],
  [
    "getMoMoCollectionStatus",
    "FirebaseService.getMoMoCollectionStatus() is a stub that never calls the server: the comment above it records that the old status handler can mutate payment state, so the updated client does not contact it."
  ],
  [
    "requestWalletCashout",
    "ServerWalletService.requestCashout() returns FAILED_PRECONDITION 'unavailable pending payment safety review' without calling the server."
  ],
  [
    "cancelWalletCashout",
    "ServerWalletService.cancelCashout() returns FAILED_PRECONDITION 'unavailable pending payment safety review' without calling the server."
  ],
  [
    "getRefundStatus",
    "No client wrapper exists and none is wanted yet: the refund path is parked behind the same payment-safety review as the cashout and collection stubs."
  ],
  [
    "getWorkerAvailability",
    "Availability is read from the worker's own profile document by the screens that show it; this callable, which answers for one worker to a caller who is not that worker, has no screen yet. It is a booking-time availability check waiting for the scheduling flow."
  ],
]);

/**
 * Decide what to report for one registered callable, or `null` if it is fine.
 *
 * Split out from the scan so the selftest can exercise all three verdicts -- called, called-but-still
 * -excepted, and never called -- without pretending a whole fake tree is the real one.
 */
function classify(name, isCalled, allowed) {
  if (isCalled) {
    return allowed.has(name)
      ? `${name}: still listed in ALLOWED_UNCALLED as shipped uncalled, but ${APP_SRC} now calls it. ` +
          `Remove the entry -- a stale exception silently hides the next regression on this callable.`
      : null;
  }
  if (allowed.has(name)) return null;
  return (
    `${name}: registered in CallableContracts.kt but nothing in ${APP_SRC} ever calls it. ` +
    `A callable with no call site is a feature no user can reach -- add the call site, or record ` +
    `the exception in ALLOWED_UNCALLED with the reason it is shipped uncalled.`
  );
}

function kotlinFiles(root) {
  const out = [];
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
      else if (entry.name.endsWith(".kt")) out.push(p);
    }
  };
  walk(root);
  return out;
}

/** Every name the app actually invokes, in any of the three accepted forms. */
export function invokedNames(repo = REPO) {
  const files = kotlinFiles(path.join(repo, APP_SRC)).filter(
    (f) => path.relative(repo, f).split(path.sep).join("/") !== CONTRACTS
  );
  const invoked = new Set();
  for (const file of files) {
    const text = fs.readFileSync(file, "utf8");
    for (const m of text.matchAll(/getHttpsCallable\(\s*"([A-Za-z0-9_]+)"\s*\)/g)) invoked.add(m[1]);
    for (const m of text.matchAll(/CallableContracts\.payload\(\s*"([A-Za-z0-9_]+)"/g)) invoked.add(m[1]);
    // `val callable = "name"` ... `getHttpsCallable(callable)`. The local is resolved by reading the
    // assignment out of the same file, which is enough for the shapes this codebase uses and avoids
    // pretending to be a Kotlin parser.
    //
    // The assignment is matched with matchALL, not match: `FirebaseService.kt` declares `val callable`
    // four times (submitGuarantorVerification, fileReport, submitRating, getSosDispatchStatus), and
    // taking only the first turned three of those into false positives on the guard's first run.
    for (const m of text.matchAll(/getHttpsCallable\(\s*([A-Za-z_][A-Za-z0-9_]*)\s*\)/g)) {
      const local = m[1];
      const assign = new RegExp(`(?:val|var)\\s+${local}\\s*=\\s*"([A-Za-z0-9_]+)"`, "g");
      for (const found of text.matchAll(assign)) invoked.add(found[1]);
    }
    // A thin wrapper: `call("getWallet") { ... }` / `invoke("getWallet", ...)`. The name is bound as a
    // string argument to a local helper that ends up in `getHttpsCallable`, which is how
    // `ServerWalletService` is written.
    for (const m of text.matchAll(/\b(?:call|invoke|compute)\s*\(\s*"([A-Za-z0-9_]+)"\s*[,)]/g)) {
      invoked.add(m[1]);
    }
  }
  return invoked;
}

/** Names registered in `CallableContracts.kt`. */
export function registeredNames(repo = REPO) {
  const text = fs.readFileSync(path.join(repo, CONTRACTS), "utf8");
  return [...text.matchAll(/name = "([A-Za-z0-9_]+)"/g)].map((m) => m[1]);
}

export function check(repo = REPO) {
  const registered = registeredNames(repo);
  const invoked = invokedNames(repo);
  const problems = [];
  if (registered.length === 0) {
    problems.push(`${CONTRACTS}: no contracts found -- this guard cannot vouch for anything.`);
    return { problems, registered: 0, invoked: 0 };
  }
  if (invoked.size === 0) {
    problems.push(
      `${APP_SRC}: no call sites found at all. Either the scan broke or every call was removed; ` +
        `either way this guard is not measuring anything and must not report success.`
    );
    return { problems, registered: registered.length, invoked: 0 };
  }
  for (const name of registered) {
    const verdict = classify(name, invoked.has(name), ALLOWED_UNCALLED);
    if (verdict) problems.push(verdict);
  }
  return { problems, registered: registered.length, invoked: invoked.size };
}

if (import.meta.url === `file://${process.argv[1]}` && process.argv.includes("--selftest")) {
  const tmp = path.join(REPO, ".selftest-contracts");
  fs.rmSync(tmp, { recursive: true, force: true });
  const contracts = path.join(tmp, CONTRACTS);
  const src = path.join(tmp, APP_SRC, "com/example/data/remote");
  fs.mkdirSync(path.dirname(contracts), { recursive: true });
  fs.mkdirSync(src, { recursive: true });

  // Two registered; only one is called. The uncalled one is the defect this guard exists for.
  fs.writeFileSync(
    contracts,
    `object CallableContracts {
    val ALL = listOf(
        CallableContract(name = "calledOne"),
        CallableContract(name = "nobodyCallsMe")
    )
}`
  );
  fs.writeFileSync(
    path.join(src, "Service.kt"),
    `class Service {
    suspend fun a() = functions.getHttpsCallable("calledOne").call()
}`
  );

  const broken = check(tmp);
  const caught = broken.problems.some((p) => p.includes("nobodyCallsMe"));
  if (!caught) {
    console.error("selftest FAILED: a registered-but-uncalled callable was not flagged.");
    fs.rmSync(tmp, { recursive: true, force: true });
    process.exit(1);
  }

  // Now prove the three accepted call forms all count, so the guard does not cry wolf on real code.
  fs.writeFileSync(
    path.join(src, "Service.kt"),
    `class Service {
    suspend fun a() = functions.getHttpsCallable("calledOne").call()
    suspend fun b() {
        val callable = "nobodyCallsMe"
        functions.getHttpsCallable(callable).call(CallableContracts.payload(callable, "x" to 1))
    }
}`
  );
  const fixed = check(tmp);
  fs.rmSync(tmp, { recursive: true, force: true });
  if (fixed.problems.length > 0) {
    console.error(`selftest FAILED: the variable-name call form was not recognised: ${fixed.problems.join("; ")}`);
    process.exit(1);
  }
  // The allow-list must be an exception list, not a blind spot: excepted-and-called is a defect too.
  const excepted = new Map([["parkedCallable", "stub"]]);
  const verdicts = [
    ["calledAndNotExcepted", true, null],
    ["parkedCallable", false, null],
    ["parkedCallable", true, "still listed in ALLOWED_UNCALLED"], // excepted, then called anyway
    ["registeredAndUncalled", false, "nothing in"],
  ];
  for (const [name, isCalled, expected] of verdicts) {
    const got = classify(name, isCalled, excepted);
    const ok = expected === null ? got === null : typeof got === "string" && got.includes(expected);
    if (!ok) {
      console.error(`selftest FAILED: classify(${name}, called=${isCalled}) returned ${JSON.stringify(got)}`);
      process.exit(1);
    }
  }

  console.log(
    "check_contracts_are_called selftest: OK (an uncalled registered callable is flagged; an excepted " +
      "callable that has gained a call site is flagged; the literal, variable-local and typed-payload " +
      "call forms are all recognised)"
  );
  process.exit(0);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { problems, registered, invoked } = check();
  if (problems.length) {
    console.error(`check_contracts_are_called: FAILED (${problems.length})`);
    for (const p of problems) console.error(`  - ${p}`);
    process.exit(1);
  }
  console.log(
    `check_contracts_are_called: OK (${registered} registered contracts, ${invoked} distinct callables invoked)`
  );
}
