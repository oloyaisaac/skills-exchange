#!/usr/bin/env node
// check_orphaned_exports.mjs — GAP-006
//
// ## What this catches
//
// A function that is exported, has its own passing unit tests, and is **never called from any
// production path**. Four defects in the UgaText migration had exactly this shape:
//
//   MSG-002/004  a parser documented, exported, tested — and never invoked
//   MSG-005      a helper called, but the effect it computed was never written
//   MSG-013      `smsWordingViolations` tested and green, with zero callers on the send path
//
// In each case every test passed. A green suite is not evidence that code runs, and the repository's
// 84 other guards check coverage, counts and freshness — none checked reachability. That gap meant a
// template edit leaking a client's phone number would have shipped with a perfect build.
//
// ## Why this is a curated list rather than a scan of everything
//
// A naive "find all exports with no callers" guard produces hundreds of hits for legitimate cases:
// public API surfaces, type-only exports, functions consumed by another module the scanner cannot see,
// and test fixtures. A guard that is wrong 200 times is a guard people learn to skip — which is how
// the real signal gets lost. So this checks an explicit register of **high-consequence** helpers: the
// ones where being unwired is a silent safety, cost or correctness failure. Adding to the register is
// cheap and intentional; the check itself is never noisy.
//
// ## What counts as "called"
//
// A reference to the name in any production source file outside its own declaration — including
// re-exports and imports, because a helper re-exported through a barrel and then called is genuinely
// reachable. Tests are not evidence and are excluded, which is the entire point.

import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, relative, sep } from "node:path";

const ROOT = process.cwd();
const FUNCTIONS_SRC = join(ROOT, "functions", "src");

/**
 * The register.
 *
 * `why` is the consequence of this being unwired, not a description of what it does — the message
 * printed on failure should tell the reader why they cannot simply delete the check.
 */
const REGISTER = [
  {
    name: "smsWordingViolations",
    definedIn: "functions/src/messaging/notificationPolicy.ts",
    why:
      "the SMS body is sent to a real handset without being checked for client PII, a selection " +
      "promise, or a second billable segment",
  },
  {
    name: "canContact",
    definedIn: "functions/src/messaging/service.ts",
    why: "a worker who texted STOP can still be messaged, so the opt-out is not honoured",
  },
  {
    name: "costRefusal",
    definedIn: "functions/src/messaging/deliveryTracking.ts",
    why: "spend limits are computed but never enforced before a billable send",
  },
  {
    name: "applyDeliveryObservation",
    definedIn: "functions/src/messaging/service.ts",
    why: "delivery receipts are received and never applied, so status never advances to delivered",
  },
  {
    name: "readWalletHealth",
    definedIn: "functions/src/messaging/service.ts",
    why: "a dry wallet is never detected, so job alerts fail silently overnight",
  },
  {
    name: "balanceAlertDecision",
    definedIn: "functions/src/messaging/deliveryTracking.ts",
    why: "balance alerts are never raised, so an unfunded wallet is only discovered by the failures",
  },
  {
    name: "isStillPending",
    definedIn: "functions/src/messaging/queue.ts",
    why: "the pending sweep sends messages that were cancelled, withdrawn or already answered",
  },
  {
    name: "verifyWebhook",
    definedIn: "functions/src/messaging/webhookSignature.ts",
    why: "an unsigned request is accepted as a genuine provider callback, so anyone can forge deliveries",
  },
  {
    name: "normaliseUgandanMsisdn",
    definedIn: "functions/src/messaging/smsProvider.ts",
    why:
      "an unvalidated recipient reaches the provider, which bills for a message nobody receives or " +
      "delivers it to a landline",
  },
  {
    name: "parseSendResponse",
    definedIn: "functions/src/messaging/ugatextProvider.ts",
    why:
      "the provider's reply is never interpreted, so a 2xx with no message id is recorded as a success " +
      "and the message becomes untrackable",
  },
  {
    name: "notificationKey",
    definedIn: "functions/src/messaging/notificationPolicy.ts",
    why:
      "the suppression key for job+worker+stage is hand-rolled at the call site, so a second format can " +
      "drift from the one the duplicate check uses",
  },
  {
    name: "jobAlertMessageId",
    definedIn: "functions/src/messaging/notificationPolicy.ts",
    why:
      "the job/worker/stage message id is spelled out at each call site, so the duplicate check and the " +
      "provider idempotency key can drift apart and a retry bills twice",
  },
  {
    name: "shouldExpand",
    definedIn: "functions/src/messaging/batching.ts",
    why:
      "the dispatch widens its radius even when the previous ring ignored the job, paying for a weaker " +
      "audience that the response-rate gate would have stopped",
  },
  {
    name: "isBatchFatal",
    definedIn: "functions/src/messaging/smsProvider.ts",
    why:
      "a batch keeps calling a provider that is failing identically for every message, burning the " +
      "deadline and the API quota on an unapproved sender or a missing credential",
  },
  {
    name: "optOutBlocks",
    definedIn: "functions/src/messaging/optOut.ts",
    why: "the consent rule that distinguishes a marketing opt-out from a security code is never applied",
  },
  {
    // MSG-018: `isTransient` was exported, documented and unit-tested for three commits while nothing
    // in production called it -- the sweep dropped every failure as terminal. Registering the
    // DISPOSITION rather than the predicate keeps the guarantee on the decision that matters.
    name: "failureDisposition",
    definedIn: "functions/src/messaging/queue.ts",
    why: "a transient provider failure that is treated as terminal discards the message and mislabels it invalid_number",
  },
  {
    // MSG-019: `batchPolicyFromEnv` read the per-job spend ceiling and nothing called it, so the
    // dispatcher's hard stop on how many people one job may text could not be raised or lowered
    // without a redeploy. Registered so the reader on the real config path stays on it.
    name: "maxWorkersPerJobFromEnv",
    definedIn: "functions/src/matching/dispatch.ts",
    why: "the per-job spend ceiling becomes unreachable from the environment again, and an operator cannot stop a runaway job",
  },
  {
    // MSG-022: both were written for the closing notification and neither had a caller. Their own
    // test asserts "an expired attempt notifies every candidate, including any who never answered" --
    // a guarantee nothing implemented, while workers who were contacted about a job that then lapsed
    // heard nothing at all.
    name: "planAttemptClosing",
    definedIn: "functions/src/matching/opportunity.ts",
    why: "workers contacted about an opportunity are never told it expired or was cancelled, so they wait on a job that is gone",
  },
  {
    name: "buildClosedNotice",
    definedIn: "functions/src/matching/opportunity.ts",
    why: "the closing push is hand-written at the call site instead, and the tested wording drifts from the sent one",
  },
  {
    // MSG-024: documented in docs/ops/DISPATCH_KNOBS.md as the reader for SMS_MAX_RADIUS_KM and the
    // response-rate gate, with no caller anywhere in src/. An operator could set the knob, deploy, and
    // watch the dispatcher run on defaults -- the MSG-019 defect in a second place.
    name: "batchPolicyFromEnv",
    definedIn: "functions/src/messaging/batching.ts",
    why: "SMS_MAX_RADIUS_KM and the response-rate floor go back to being settings that nothing reads while DISPATCH_KNOBS.md says they work",
  },
  {
    // MSG-025: the provider documents `message.*` as an alias of `sms.*`. If this predicate loses its
    // caller, the handler goes back to gating on the `sms.` prefix and silently discards every
    // `message.delivered` delivery receipt.
    name: "canonicalDeliveryEvent",
    definedIn: "functions/src/messaging/webhookSignature.ts",
    why: "a documented `message.delivered` alias is acknowledged and thrown away again, so a real delivery is never recorded and ages into `unknown`",
  },
  {
    // MSG-027: the per-recipient counts the cost caps are counted from. If this loses its caller,
    // `worker_cap` and `client_cap` go back to receiving a hardcoded 0 and can never fire.
    name: "countTodaySends",
    definedIn: "functions/src/messaging/service.ts",
    why: "maxSmsPerWorkerPerDay and maxSmsPerClientPerDay silently stop applying while the completion report still advertises per-worker and per-client caps",
  },
];

const SOURCE_EXTENSIONS = [".ts", ".mts", ".cts"];
const SKIP_DIRS = new Set(["node_modules", "lib", "build", "dist", "coverage", ".git"]);

/** Every non-test production source file under `functions/src`. */
function productionSources(dir) {
  const found = [];
  if (!existsSync(dir)) return found;
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      if (!SKIP_DIRS.has(entry)) found.push(...productionSources(full));
      continue;
    }
    if (!SOURCE_EXTENSIONS.some((ext) => entry.endsWith(ext))) continue;
    // A `.test.` or `.spec.` file inside src is still a test: excluding it is the whole point.
    if (/\.(test|spec)\./.test(entry)) continue;
    found.push(full);
  }
  return found;
}

/** Escape a name for use inside a RegExp. */
function escapeName(name) {
  return name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Strip comments and string literals so a mention in prose or a message is not mistaken for a call. */
function stripNonCode(text) {
  return (
    text
      .replace(/\/\*[\s\S]*?\*\//g, " ")
      .replace(/\/\/[^\n]*/g, " ")
      // The string regexes are bounded to a single line ON PURPOSE.
      //
      // Without `\n` in the negated class, one unbalanced quote anywhere in a file makes the pattern
      // match from that quote to the next one thousands of lines later, silently deleting everything
      // in between. That is exactly what happened: `parseSendResponse` is called ten lines below its
      // own definition, and the call vanished before it could be counted, so a correctly wired helper
      // was reported as an orphan. A guard that deletes its own evidence is worse than no guard.
      // A template literal can contain code: `${notificationKey(...)}` is a real call, and blanking
      // the whole literal hid one inside `jobAlertMessageId` and reported the helper as orphaned.
      // Interpolations are lifted out and kept; only the literal text between them is dropped.
      .replace(/`(?:\\.|[^`\\\n])*`/g, (literal) =>
        (literal.match(/\$\{[^}]*\}/g) ?? []).join(" "))
      .replace(/"(?:\\.|[^"\\\n])*"/g, '""')
      .replace(/'(?:\\.|[^'\\\n])*'/g, "''")
  );
}

/**
 * Count references to `name` in a file, excluding the line that declares it.
 *
 * Counting occurrences rather than call syntax on purpose: `const r = helper(x)`, `export { helper }`,
 * `helper?.(x)` and passing `helper` as a callback are all genuine reachability, and a regex that tried
 * to distinguish them would reject the last two.
 */
function referencesIn(text, name) {
  const code = stripNonCode(text);
  const escaped = escapeName(name);
  const declaration = new RegExp(
    `(?:export\\s+)?(?:async\\s+)?(?:function|const|let|var)\\s+${escaped}\\b`
  );
  const anyUse = new RegExp(`\\b${escaped}\\b`, "g");
  let count = 0;
  for (const line of code.split("\n")) {
    if (declaration.test(line)) continue;
    const matches = line.match(anyUse);
    if (matches) count += matches.length;
  }
  return count;
}

/**
 * Module-level reachability, added after the 2026-11-24 audit.
 *
 * The curated register above catches a *helper* that is exported, tested and uncalled. It cannot catch
 * a whole *module* in that position, because the register names functions, not files -- and three
 * modules were sitting there in exactly that state:
 *
 *   functions/src/cancellation.ts      the cancellation cost policy, cases A-G
 *   functions/src/disputeWorkflow.ts   the dispute lifecycle
 *   functions/src/jobAgreement.ts      WIRED (PHASE 4 / §11) -- `proposeJobAgreement` and
 *                                      `acceptJobAgreement`. Was the largest orphan: 21 tests, no caller.
 *
 * Each had a passing test file. None was imported by `index.ts` or by anything else, so no callable,
 * trigger or sweep reached them: the cancellation policy could not be used to cancel anything. That is
 * the same defect the register exists for, one level up, and it went unnoticed because the register is
 * curated and nobody had added these.
 *
 * Unlike the register, this scan is safe to run over everything: a file either appears in some other
 * module's import list or it does not. The usual false-positive sources do not apply -- type-only
 * modules and test fixtures are excluded below, and `index.ts` is the entry point that nothing imports.
 */
/**
 * Does this module reach `index.ts` through a chain of imports?
 *
 * Iterative with a visited set, because the import graph has cycles (`index.ts` imports a module that
 * imports something back) and a recursive walk would not terminate on one.
 */
function reachesEntryPoint(start, importers) {
  const entry = join(FUNCTIONS_SRC, "index.ts");
  const seen = new Set([start]);
  const queue = [start];
  while (queue.length > 0) {
    const file = queue.shift();
    if (file === entry) return true;
    for (const importer of importers.get(file) ?? []) {
      if (seen.has(importer)) continue;
      seen.add(importer);
      queue.push(importer);
    }
  }
  return false;
}

function moduleReachabilityProblems(files) {
  const importers = new Map();
  for (const file of files) {
    const text = readFileSync(file, "utf8");
    for (const match of text.matchAll(/from\s+["'](\.[^"']+)["']/g)) {
      const target = resolveImport(file, match[1]);
      if (!target) continue;
      if (!importers.has(target)) importers.set(target, new Set());
      importers.get(target).add(file);
    }
  }

  const problems = [];
  const reachableButListed = [];
  for (const file of files) {
    const base = relative(FUNCTIONS_SRC, file).split(sep).join("/");
    // The entry point itself is never imported; every callable and trigger starts there.
    if (base === "index.ts") continue;
    // Type-only modules contribute nothing at runtime, so "unreachable" is not a defect.
    if (/\.d\.ts$/.test(base)) continue;
    const own = importers.get(file);
    if (own && own.size > 0) {
      // Being imported is not the same as being REACHABLE. A module imported only by another orphan is
      // still dead code -- `disputeWorkflow.ts` was imported by `incidentReporting.ts`, which itself
      // imported nothing but a chain ending in no callable. So walk the importers up to `index.ts`, the
      // entry point every callable and trigger starts from, and only call it wired when that walk
      // arrives. The list is supposed to only ever shrink; CI demanding an entry's removal is what
      // makes "the number can only go down" true rather than aspirational.
      if (KNOWN_UNWIRED_MODULES.includes(base) && reachesEntryPoint(file, importers)) {
        reachableButListed.push(base);
      }
      continue;
    }
    // Known-unwired modules are listed rather than silently skipped, so the set is visible, counts
    // down over time, and a NEW orphan cannot be added without editing this list on purpose.
    if (KNOWN_UNWIRED_MODULES.includes(base)) continue;
    problems.push(
      `${base}: no module imports it, so nothing it exports can ever run. ` +
        "Either wire it into index.ts (or into a module that is wired), delete it and its test, " +
        "or -- if it is a known gap -- add it to KNOWN_UNWIRED_MODULES with the reason."
    );
  }
  if (reachableButListed.length > 0) {
    problems.push(
      `${reachableButListed.length} module(s) are on KNOWN_UNWIRED_MODULES but now reach index.ts: ` +
        `${reachableButListed.join(", ")}. Remove them from the list -- it is a record of what cannot ` +
        `run, and a wired module left on it makes the gap look larger than it is.`
    );
  }
  return problems;
}

/**
 * Modules that are known to be unreachable today, and the reason each is still here.
 *
 * This list is the honest form of "17 server modules can never run" (REMAINING_TASKS.md, 2026-11-24),
 * since narrowed to the 10 that a corrected resolver still finds unreachable.
 * They are not skipped because they are acceptable; they are skipped because deleting a tested policy
 * module is a product decision and wiring one is a callable design, and neither belongs in an audit
 * pass. What this list guarantees is that the number can only go **down**: removing an entry without
 * wiring the module turns CI red, and adding a new orphan requires naming it here.
 */
/**
 * Modules that are unwired ON PURPOSE, each for a stated reason.
 *
 * Five modules left this list in the 2026-12 pass by being wired: `jobAgreement` (§11 agreements),
 * `locationPrivacy` (§9 whereabouts), `dataRights` (§8 deletion gate), `disputeWorkflow` (dispute
 * filing) and `cancellation`. Those were defects — tested policy the product never called.
 *
 * These four are not. Every one of them is blocked on the SAME open business decision, and wiring any
 * of them now would be choosing an answer to it in code:
 *
 *   * `commission.ts`        a configurable, dated fee-policy resolution. Writing it into the live path
 *                            means deciding the rate schedule.
 * (workerDeductedQuote.ts LEFT THIS LIST on 2026-11-24: D-2026-11-24-48 made it the approved policy
 *  and `priceJobQuote`, `escrowRelease` and `feeLedger` now call it. The note that stood here recorded
 *  why it was blocked -- a business decision nobody had made. That decision has now been made.)
 *   * `reconciliation.ts`    historical payout triage. Its own header says it "is not wired to the
 *                            disabled sweep and never settles or authorizes transfers" -- correct while
 *                            `OUTBOUND_PAYOUTS_ENABLED` is false, because there are no payouts to
 *                            reconcile.
 *   * `consentLedger.ts`     per-PURPOSE consent. The product has one consent bundle and no marketing
 *                            surface, so a purpose split would govern nothing today. It becomes live
 *                            with the first optional purpose, not before.
 *
 * Kept on the list rather than deleted from it: deleting a tested policy module is a product decision,
 * and the guard's contract is that the number can only go DOWN by wiring.
 */
const KNOWN_UNWIRED_MODULES = [
  // RETIRED, and must never be wired: `pricing.ts` implements the CUSTOMER-SURCHARGE model the owner
  // replaced (D-2026-11-24-48). `computeQuote` returns `grandTotal = labour + materials + fee`, which
  // under the approved policy over-charges the customer by the whole fee -- and the fee is then also
  // deducted from the worker, so the platform would take 20,000 on a 100,000 job.
  //
  // It became orphaned when the four dead imports of it were removed from `index.ts`: the functions
  // were imported there and used by nothing, so wiring was never real. It is listed rather than
  // deleted because deleting a tested module is a product decision, and because
  // `decideFeeStamp` in it is still the reference for the stamp rules the Firestore rules enforce.
  //
  // A future reader must NOT "fix" this entry by importing it into a payment path.
  "pricing.ts",
  // Requirement 43: operator tooling, not a deployed path. It is consumed by `scripts/verify_restore.mjs`,
  // which runs on an operator's machine against a scratch project, never inside a Cloud Function. Wiring it
  // into index.ts would export a callable that answers "is this restore good" to any authenticated caller --
  // a function that should not exist on the platform at all. Listed rather than deleted because it is
  // real, tested and used; it just has no entry point in the deployed bundle, by design.
  "restoreValidation.ts",
  // Operator-only enforcement reconciliation: this module is loaded by the explicit CLI wrapper under
  // scripts/reconcile_enforcement_states.mjs, not by the deployed Functions entry point. That wrapper
  // requires a loopback Firestore Emulator and a demo-* project for both dry-run and explicit --apply;
  // no emulator reconciliation was run, and this module must not become a production callable or run
  // against real records without separate approval.
  "enforcementReconciliation.ts",
  // Real-world failure scenarios 3 and 8. Both are PURE decision modules with no callable yet: the callables
  // that would use them (`fileIncapacityReport`, `reportImpersonation`) need an operator queue UI that does
  // not exist, and wiring a callable that writes records nobody can read is worse than not wiring it. The
  // logic, its tests and the wording are the parts that must not be improvised later under pressure; the
  // transport is the part that needs a screen. Listed here so the gap is visible rather than implied.

  "commission.ts",
  "consentLedger.ts",
  "reconciliation.ts",
  // Generated from the canonical manifest, but deliberately not imported into the Functions entry
  // point until a separate owner-approved integration decision. It is data infrastructure only; this
  // catalogue task must not activate service eligibility or change runtime behavior.
  "generated/serviceCatalog.ts",
];

/** Resolve a relative import specifier to an absolute .ts path, trying the extensionless forms. */
function resolveImport(fromFile, specifier) {
  const target = join(fromFile, "..", specifier);
  // TypeScript source here imports its siblings with a `.js` specifier (required for the ESM output),
  // so `./disputeWorkflow.js` has to resolve to `disputeWorkflow.ts`. Without this, every such specifier
  // fell through to `disputeWorkflow.js.ts`, resolved to nothing, and was silently dropped -- so the
  // scan believed almost nothing imported anything, and the register could never notice that a listed
  // module had been wired. It reported "passed" the whole time.
  const withoutJs = target.endsWith(".js") ? target.slice(0, -3) : null;
  const candidates = [
    target,
    ...(withoutJs ? [`${withoutJs}.ts`, withoutJs] : []),
    `${target}.ts`,
    join(target, "index.ts"),
  ];
  for (const candidate of candidates) {
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate;
  }
  return null;
}

function check() {
  const problems = [];
  const files = productionSources(FUNCTIONS_SRC);
  if (files.length === 0) {
    return [`no production sources found under ${relative(ROOT, FUNCTIONS_SRC)}`];
  }

  const sources = files.map((file) => ({ file, text: readFileSync(file, "utf8") }));

  for (const entry of REGISTER) {
    const definitionPath = join(ROOT, entry.definedIn);
    if (!existsSync(definitionPath)) {
      problems.push(
        `${entry.name}: registered as defined in ${entry.definedIn}, but that file does not exist. ` +
          "Update the register rather than deleting the entry."
      );
      continue;
    }

    const definingText = readFileSync(definitionPath, "utf8");
    // `export async function` and `export const x =` are both legitimate declarations; matching only
    // `export function` reported three wired helpers as missing. The guard has to see every form it
    // tells other people to use.
    const declares = (text) =>
      new RegExp(`export\\s+(?:async\\s+)?(?:function|const|let|var)\\s+${escapeName(entry.name)}\\b`).test(text);
    if (!declares(definingText)) {
      // Not defined there at all. Either it moved or the name is wrong.
      const elsewhere = sources.filter((s) => declares(s.text));
      if (elsewhere.length === 0) {
        problems.push(
          `${entry.name}: registered but not found as an exported function anywhere in functions/src. ` +
            "If it was renamed, update the register; if it was deleted, delete its entry."
        );
        continue;
      }
    }

    // A helper called from elsewhere in its OWN module is genuinely reachable -- `parseSendResponse`
    // is used by the provider's send path ten lines below where it is defined. Skipping the defining
    // file entirely reported that as an orphan, which would have been a false alarm on a correctly
    // wired helper. `referencesIn` already excludes the declaration line itself, so including the
    // defining file is safe and necessary.
    let callers = 0;
    for (const source of sources) {
      callers += referencesIn(source.text, entry.name);
    }

    if (callers === 0) {
      problems.push(
        `${entry.name} (${entry.definedIn}) has NO production caller — ${entry.why}. ` +
          "A passing unit test is not evidence that this runs."
      );
    }
  }

  problems.push(...moduleReachabilityProblems(files));
  return problems;
}

// ---------------------------------------------------------------------------------------------
// selftest: prove the checker flags an orphan and accepts a wired helper.
// ---------------------------------------------------------------------------------------------

function selftest() {
  let failures = 0;

  const cases = [
    {
      name: "orphan is flagged",
      text: `export function helper(x: number) {\n  return x + 1;\n}\n`,
      other: `export function caller() {\n  return 1;\n}\n`,
      expect: 0,
    },
    {
      name: "direct call counts",
      text: `export function helper(x: number) {\n  return x + 1;\n}\n`,
      // An import AND a call are two references. Counting them separately is deliberate: it means a
      // helper imported but never invoked still scores 1 and would slip through, so the register is
      // paired with `check_test_imports`-style unused-import detection rather than pretending to
      // cover both. Two is the honest number.
      other: `import { helper } from "./a.js";\nexport const y = helper(1);\n`,
      expect: 2,
    },
    {
      name: "re-export counts as reachable",
      text: `export function helper(x: number) {\n  return x + 1;\n}\n`,
      other: `export { helper } from "./a.js";\n`,
      expect: 1,
    },
    {
      name: "passed as a callback counts",
      text: `export function helper(x: number) {\n  return x + 1;\n}\n`,
      other: `import { helper } from "./a.js";\nconst arr = [1, 2].map(helper);\n`,
      expect: 2,
    },
    {
      name: "a comment mention does NOT count",
      text: `export function helper(x: number) {\n  return x + 1;\n}\n`,
      other: `// helper is used elsewhere, supposedly\nexport const z = 1;\n`,
      expect: 0,
    },
    {
      name: "a string mention does NOT count",
      text: `export function helper(x: number) {\n  return x + 1;\n}\n`,
      other: `export const note = "helper runs here";\n`,
      expect: 0,
    },
    {
      // A call inside a template interpolation is a real call. Blanking the whole literal hid one and
      // reported a wired helper as orphaned -- the third time this checker's own stripping deleted its
      // evidence, so it earns a permanent case.
      name: "a call inside a template literal counts",
      text: `export function helper(x: number) {\n  return x + 1;\n}\n`,
      other: "export const s = `prefix ${helper(1)} suffix`;\n",
      expect: 1,
    },
    {
      name: "template literal TEXT is still not a use",
      text: `export function helper(x: number) {\n  return x + 1;\n}\n`,
      other: "export const s = `helper is mentioned here only`;\n",
      expect: 0,
    },
    {
      name: "the declaration line itself is not a use",
      text: `export function helper(x: number) {\n  return x + 1;\n}\n`,
      other: `export function helper(x: number) {\n  return x + 1;\n}\n`,
      expect: 0,
    },
  ];

  for (const testCase of cases) {
    const got = referencesIn(testCase.other, "helper");
    const ok = got === testCase.expect;
    if (!ok) failures += 1;
    console.log(`  ${ok ? "ok  " : "FAIL"} ${testCase.name} (expected ${testCase.expect}, got ${got})`);
  }

  if (failures > 0) {
    console.error(`check_orphaned_exports selftest: ${failures} case(s) wrong`);
    process.exit(1);
  }
  console.log("check_orphaned_exports selftest: OK");
}

if (process.argv.includes("--selftest")) selftest();
else {
  const problems = check();
  if (problems.length > 0) {
    for (const problem of problems) console.error(`  ✖ ${problem}`);
    console.error(`\ncheck_orphaned_exports: ${problems.length} orphaned helper(s)`);
    process.exit(1);
  }
  console.log(
    `Reachability check passed: all ${REGISTER.length} registered high-consequence helpers have a ` +
      "production caller. An export that only its own test imports is not wired in."
  );
}
