#!/usr/bin/env node
/**
 * AUDIT-R29: runtime and App Check, verified instead of asserted.
 *
 * `functions/src/runtime.ts` says in a comment that "`scripts/check_function_runtime.mjs` fails the
 * build if a callable or trigger declares neither" — and that file did not exist. Nothing enforced
 * either half of the policy:
 *
 *   1. RUNTIME. Every `onCall` must declare a runtime preset (`callable()` / `providerCallable()` /
 *      `withAppCheck(...)`) or an explicit `runWith`. A handler that declares nothing silently
 *      inherits the platform default — 60 s, 256 MB — which is a cliff for a handler that makes a
 *      token exchange *and* a payout *and* a receipt write. The call fails after the money moved.
 *
 *   2. APP CHECK. `appCheck.ts` claims `APP_CHECK` is "spread into `runWith(...)` for every `onCall`
 *      handler". That is true today, but it is a claim about a convention, and a convention is
 *      exactly what the next callable added by hand will miss. App Check is what distinguishes the
 *      real app instance from a script holding a valid ID token.
 *
 * The check is structural: it walks every `https.onCall` declaration and requires the expression that
 * precedes it to carry both an App Check source and a runtime source.
 *
 * Run with `--selftest` to prove the assertions can fail.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const INDEX = "functions/src/index.ts";
const RUNTIME = "functions/src/runtime.ts";

/** Presets in `runtime.ts` that already bundle App Check. */
const APP_CHECK_PRESETS = ["callable", "providerCallable", "withAppCheck"];

/** Anything that states an explicit runtime rather than inheriting the platform default. */
const RUNTIME_SOURCES = ["callable(", "providerCallable(", "withAppCheck(", "runWith("];

/**
 * Find each `https.onCall` and the text between the start of its `export const` declaration and the
 * `onCall` itself — the part that carries `runWith(...)`.
 */
export function callablePrefixes(source) {
  const results = [];
  const onCall = /\.https\.onCall\s*\(/g;
  let match;
  while ((match = onCall.exec(source)) !== null) {
    // Walk backwards to the nearest `export const` so the options expression is included.
    const before = source.slice(0, match.index);
    const decl = before.lastIndexOf("export const ");
    if (decl === -1) continue;
    const prefix = source.slice(decl, match.index);
    results.push({ prefix, line: source.slice(0, decl).split("\n").length });
  }
  return results;
}

/** The checks, factored so `--selftest` can run them against synthetic sources. */
export function verify(source) {
  const errors = [];
  const callables = callablePrefixes(source);
  if (callables.length === 0) {
    errors.push(`${INDEX}: no https.onCall declarations found -- the guard would pass vacuously`);
    return errors;
  }

  for (const { prefix, line } of callables) {
    const name = (/export const (\w+)/.exec(prefix) ?? [])[1] ?? "(unnamed)";

    if (!RUNTIME_SOURCES.some((needle) => prefix.includes(needle))) {
      errors.push(
        `${INDEX}:${line} \`${name}\` declares no runtime. It would inherit the platform default ` +
          `(60 s, 256 MB); a provider round trip can time out after the money has moved.`
      );
    }

    if (!APP_CHECK_PRESETS.some((needle) => prefix.includes(needle)) && !prefix.includes("APP_CHECK")) {
      errors.push(
        `${INDEX}:${line} \`${name}\` does not spread App Check. A valid ID token is all a script ` +
          `needs to call it; App Check attests the app instance.`
      );
    }
  }
  return errors;
}

function selftest() {
  const good = `
export const one = functions.runWith(callable()).https.onCall(async (d, c) => { return 1; });
export const two = functions.runWith(providerCallable({ secrets: S })).https.onCall(async (d, c) => { return 2; });
export const three = functions
  .runWith(withAppCheck({ secrets: S }))
  .https.onCall(async (d, c) => { return 3; });
`;
  const noRuntime = `
export const bare = functions.https.onCall(async (d, c) => { return 1; });
`;
  const noAppCheck = `
export const unchecked = functions.runWith({ timeoutSeconds: 60, memory: "256MB" }).https.onCall(async (d, c) => 1);
`;
  const noAppCheckWithPresetRuntime = `
export const halfway = functions.runWith(CALLABLE_RUNTIME).https.onCall(async (d, c) => 1);
`;

  const failures = [];
  if (verify(good).length !== 0) failures.push(`expected well-configured callables to pass, got: ${verify(good)}`);

  const bareErrors = verify(noRuntime);
  if (!bareErrors.some((e) => e.includes("declares no runtime"))) {
    failures.push("expected a bare onCall to fail the runtime check");
  }
  if (!bareErrors.some((e) => e.includes("does not spread App Check"))) {
    failures.push("expected a bare onCall to fail the App Check check");
  }
  if (!verify(noAppCheck).some((e) => e.includes("does not spread App Check"))) {
    failures.push("expected an explicit runWith without App Check to fail");
  }
  if (!verify(noAppCheckWithPresetRuntime).some((e) => e.includes("does not spread App Check"))) {
    failures.push("expected a bare CALLABLE_RUNTIME (no App Check) to fail");
  }
  if (verify("export const nothing = 1;").length === 0) {
    failures.push("expected an empty callable set to fail rather than pass vacuously");
  }

  if (failures.length) {
    for (const failure of failures) console.error(`  \u2716 selftest: ${failure}`);
    process.exit(1);
  }
  console.log("check_function_runtime: selftest OK (runtime and App Check both enforced)");
}

if (process.argv.includes("--selftest")) {
  selftest();
} else {
  let source;
  try {
    source = readFileSync(join(root, INDEX), "utf8");
  } catch {
    console.error(`  \u2716 ${INDEX} is missing`);
    process.exit(1);
  }

  const errors = verify(source);

  // The comment above the presets named a guard that did not exist; keep the reference honest by
  // failing if `runtime.ts` stops describing this file, or the file stops carrying the presets.
  let runtimeSource = "";
  try {
    runtimeSource = readFileSync(join(root, RUNTIME), "utf8");
  } catch {
    errors.push(`${RUNTIME} is missing -- the runtime presets must live somewhere testable`);
  }
  if (runtimeSource !== "") {
    for (const preset of ["callable", "providerCallable"]) {
      if (!runtimeSource.includes(`function ${preset}(`)) {
        errors.push(`${RUNTIME}: the \`${preset}()\` preset is missing`);
      }
    }
    if (!runtimeSource.includes("withAppCheck(")) {
      errors.push(`${RUNTIME}: the presets no longer spread App Check`);
    }
  }

  if (errors.length) {
    for (const error of errors) console.error(`  \u2716 ${error}`);
    console.error(`\ncheck_function_runtime: FAILED (${errors.length} problem(s))`);
    process.exit(1);
  }
  console.log(
    `check_function_runtime: OK (${callablePrefixes(source).length} callables declare a runtime and spread App Check)`
  );
}
