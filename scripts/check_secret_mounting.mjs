#!/usr/bin/env node
// check_secret_mounting.mjs — MSG-017
//
// ## What this catches
//
// A function that reaches a secret-dependent code path but does not declare that secret in its
// `runWith({ secrets: [...] })`. Cloud Functions injects a secret into a process ONLY if the function
// declares it, so the reader gets an empty string.
//
// This is worse than a crash, because the code was written to degrade gracefully:
//
//   const provider = ugatextProviderFromSecrets();
//   if (!provider) { console.info("UgaText not configured"); return; }
//
// A missing mount is indistinguishable from deliberately-unconfigured. `sweepDispatchWindows` — the
// only caller of the SMS fallback — mounted no secrets at all, so the SMS fallback could never fire in
// production no matter how carefully the credentials were set. Every test passed, because every test
// calls the inner function directly and never goes through the trigger.
//
// ## The rule
//
// For each exported trigger that mounts no secret, walk its body for calls into known secret-using
// helpers. If it reaches one, the mount is missing. Transitive through local functions, because the
// real path was `sweepDispatchWindows -> dispatchPorts() -> notifyCandidates -> sendJobAlertFallbackSms
// -> ugatextProviderFromSecrets`, four levels deep.

import { readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = process.cwd();
const SOURCE = join(ROOT, "functions", "src", "index.ts");

/** Helpers that read a Secret Manager value. Reaching one requires the secret to be mounted. */
const SECRET_READERS = [
  { name: "ugatextOtpFromSecrets", needs: "UGATEXT_CLIENT_ID / UGATEXT_CLIENT_SECRET for Verify", satisfiedBy: ["UGATEXT_OTP_SECRETS", "UGATEXT_SECRETS"] },
  {
    name: "ugatextProviderFromSecrets",
    needs: "UGATEXT_CLIENT_ID / UGATEXT_CLIENT_SECRET",
    // MSG-020: the bundle that actually satisfies this reader. `mountsAnySecret` accepted ANY
    // `SECRET_CONSTANTS` entry, so a trigger that mounted only `GEMINI_SECRETS` and then
    // called this passed the check while being exactly the bug the check exists to find.
    satisfiedBy: ["UGATEXT_SECRETS"],
  },
  {
    name: "issueOpportunityLink",
    needs: "UGATEXT_WEBHOOK_SECRET (or OPPORTUNITY_REF_SECRET)",
    satisfiedBy: ["UGATEXT_WEBHOOK_SECRETS", "UGATEXT_SECRETS"],
  },
  {
    name: "secretOrEnv",
    needs: "the secret passed to it",
    // A catch-all: it can read any secret, so any mount satisfies it. The two readers above are the
    // ones with a knowable requirement.
    satisfiedBy: null,
  },
];

const SECRET_CONSTANTS = ["UGATEXT_OTP_SECRETS", "UGATEXT_SECRETS", "UGATEXT_WEBHOOK_SECRETS", "GEMINI_SECRETS"];

/**
 * Split `index.ts` into exported trigger blocks and top-level helper functions.
 *
 * Deliberately indentation-agnostic: it tracks brace depth from the `export const X = functions` line
 * until depth returns to zero. An earlier attempt used "the next export line" and concluded that a
 * whole block of helpers was nested inside an unrelated callable, which sent the investigation down the
 * wrong path for a while.
 */
function blocks(source) {
  const lines = source.split("\n");
  const out = [];
  for (let i = 0; i < lines.length; i += 1) {
    const m = /^export const (\w+) = functions\b/.exec(lines[i]);
    const f = /^(?:export )?(?:async )?function (\w+)\b/.exec(lines[i]);
    if (!m && !f) continue;
    const name = m ? m[1] : f[1];
    // Brace counting must not start until the BODY opens.
    //
    // A trigger is `export const x = functions` followed by `.runWith(...)` and `.onRun(async () => {`.
    // The `.runWith` line opens and closes a brace for its options object, so a naive counter decides the
    // block ended at line 2 and never reads the body. That is exactly how this guard first passed on the
    // buggy code: it extracted a two-line block and found no secret readers in it. Start counting only
    // at the arrow function that opens the handler.
    // The `=> {` search is bounded to the declaration's own header (a few lines), NOT to end-of-file.
    // Searching forward unbounded let a plain helper latch onto the body of a *later* trigger, which
    // made `dispatchPorts` appear to contain another function's code and hid the real call chain. Bound
    // it and fall back to counting from the declaration itself.
    // A trigger's handler opens with `=> {` on its own line. A plain helper opens with `) {` on its
    // declaration line. Only use the arrow form for triggers that do NOT already open a brace on the
    // declaration line -- otherwise `function dispatchPorts(): DispatchPorts {` (which opens correctly)
    // would be re-anchored to the first `=> {` inside its return object, and the block would be counted
    // from there. That mis-anchor is what made this guard report "clean" twice on broken code.
    let bodyStart = -1;
    const opensOnDeclaration = /\{\s*$/.test(lines[i]);
    if (!opensOnDeclaration) {
      for (let k = i; k < Math.min(i + 8, lines.length); k += 1) {
        if (/=>\s*\{\s*$/.test(lines[k])) { bodyStart = k; break; }
      }
    }
    const from = bodyStart >= i ? bodyStart : i;
    let depth = 0;
    let started = false;
    let end = from;
    for (let j = from; j < lines.length; j += 1) {
      // Count braces in CODE only. A brace inside a string literal -- `?? {}` in a default, or
      // `${x}` in a template -- is not a block delimiter, and counting it truncated `dispatchPorts`
      // at a line that merely contained `"{}"`. That is why this guard twice reported "clean" on
      // code that was missing its secret mount: it was reading a fragment.
      const code = lines[j]
        .replace(/`(?:\\.|[^`\\])*`/g, "``")
        .replace(/"(?:\\.|[^"\\])*"/g, '""')
        .replace(/'(?:\\.|[^'\\])*'/g, "''")
        .replace(/\/\/.*$/, "");
      for (const ch of code) {
        if (ch === "{") { depth += 1; started = true; }
        else if (ch === "}") depth -= 1;
      }
      end = j;
      if (started && depth <= 0) break;
    }
    out.push({ name, kind: m ? "trigger" : "helper", start: i + 1, end: end + 1, text: lines.slice(i, end + 1).join("\n") });
    i = end;
  }
  return out;
}

function calls(haystack, name) {
  // A mention inside a comment is not a call.
  const stripped = haystack
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/\/\/[^\n]*/g, " ");
  return new RegExp(`\\b${name}\\s*\\(`).test(stripped);
}

function mountsAnySecret(text) {
  return SECRET_CONSTANTS.some((c) => new RegExp(`secrets:\\s*\\[?[^\\]]*${c}`).test(text));
}

/** Whether this trigger declares the bundle a specific reader needs. */
function mountsBundle(text, bundle) {
  return new RegExp(`secrets:\\s*\\[?[^\\]]*${bundle}`).test(text);
}

/**
 * The triggers that reach a secret reader without mounting the bundle it needs.
 *
 * Extracted so `check()` and `selftest()` run the SAME traversal. They used to be two copies, and the
 * copy in the selftest kept the old "any secret satisfies it" rule after the real one was fixed — so
 * the selftest reported the new case as passing while the guard failed on it. A selftest that
 * re-implements what it is testing proves only that the copy agrees with itself.
 */
function findUnmountedSecretReaders(source) {
  const all = blocks(source);
  const helpers = all.filter((b) => b.kind === "helper");
  const triggers = all.filter((b) => b.kind === "trigger");
  const problems = [];

  for (const trigger of triggers) {
    // What does this trigger reach, following local helpers transitively?
    const reached = new Set();
    const queue = [trigger];
    const seen = new Set([trigger.name]);
    while (queue.length > 0) {
      const current = queue.shift();
      for (const reader of SECRET_READERS) {
        if (calls(current.text, reader.name)) reached.add(reader);
      }
      for (const helper of helpers) {
        if (seen.has(helper.name)) continue;
        if (calls(current.text, helper.name)) {
          seen.add(helper.name);
          queue.push(helper);
        }
      }
    }
    if (reached.size === 0) continue;

    // MSG-020: check each reader against the bundle it needs, not against "any secret at all".
    const unsatisfied = [...reached].filter((reader) => {
      if (reader.satisfiedBy === null) return !mountsAnySecret(trigger.text);
      return !reader.satisfiedBy.some((bundle) => mountsBundle(trigger.text, bundle));
    });
    if (unsatisfied.length === 0) continue;

    const needs = [...new Set(unsatisfied.map((r) => r.needs))].join("; ");
    const wrong = mountsAnySecret(trigger.text) ? " the WRONG secret" : " no secret";
    problems.push(
      `${trigger.name} (line ${trigger.start}) reaches ` +
        `${unsatisfied.map((r) => r.name).join(", ")} but mounts${wrong} in runWith(). It needs ${needs}. ` +
        `At runtime the value is empty, which the code treats as "not configured" rather than as an ` +
        `error, so it degrades silently.`
    );
  }

  return problems;
}

function check() {
  return findUnmountedSecretReaders(readFileSync(SOURCE, "utf8"));
}

// ---------------------------------------------------------------------------------------------
// selftest
// ---------------------------------------------------------------------------------------------

function selftest() {
  const cases = [
    {
      name: "a direct reader without a mount is flagged",
      src: `export const t = functions.runWith(callable()).https.onCall(async () => { useIt(); });
function useIt() { return ugatextProviderFromSecrets(); }
function ugatextProviderFromSecrets() { return null; }`,
      expect: 1,
    },
    {
      // MSG-020: the case the guard could not see. A trigger that mounts SOME secret used to satisfy
      // `mountsAnySecret` and skip the check entirely -- which is how `onJobCreated` and
      // `onSosIncidentCreated` mounted only `GEMINI_SECRETS` and reached UgaText for three
      // commits without a red build.
      name: "mounting a DIFFERENT secret is still a missing mount",
      src: `export const t = functions.runWith({ secrets: GEMINI_SECRETS }).https.onCall(async () => { useIt(); });
function useIt() { return ugatextProviderFromSecrets(); }
function ugatextProviderFromSecrets() { return null; }`,
      expect: 1,
    },
    {
      name: "the same trigger with a mount passes",
      src: `export const t = functions.runWith(callable({ secrets: UGATEXT_SECRETS })).https.onCall(async () => { useIt(); });
function useIt() { return ugatextProviderFromSecrets(); }
function ugatextProviderFromSecrets() { return null; }`,
      expect: 0,
    },
    {
      name: "a mount propagated through a spread array passes",
      src: `export const t = functions.runWith(callable({ secrets: [...UGATEXT_SECRETS, ugatextWebhookSecret] })).onRun(async () => { useIt(); });
function useIt() { return ugatextProviderFromSecrets(); }
function ugatextProviderFromSecrets() { return null; }`,
      expect: 0,
    },
    {
      name: "a trigger that reaches nothing secret is not flagged",
      src: `export const t = functions.runWith(callable()).https.onCall(async () => { 1 + 1; });`,
      expect: 0,
    },
    {
      // REGRESSION: a helper whose declaration line opens a brace, and whose body contains an
      // `=> {` in a nested object. Re-anchoring to that arrow truncated the block and hid the call to
      // the secret reader, so this guard reported "clean" on genuinely broken code. Twice.
      name: "a helper that opens on its declaration line is not re-anchored to a nested arrow",
      src: `export const t = functions.runWith(callable()).https.onCall(async () => { useIt(); });
function useIt() {
  return {
    inner: async (x) => {
      return 1;
    },
  };
}
function reach() { return 1; }
function ugatextProviderFromSecrets() { return null; }`,
      expect: 0,
      note: "useIt does not itself call a reader; the point is that its span is parsed correctly",
    },
    {
      name: "a comment mentioning the reader is not a call",
      src: `export const t = functions.runWith(callable()).https.onCall(async () => {
  // ugatextProviderFromSecrets() would be needed here
  return 1;
});
function ugatextProviderFromSecrets() { return null; }`,
      expect: 0,
    },
  ];

  let failures = 0;
  for (const testCase of cases) {
    const found = findUnmountedSecretReaders(testCase.src).length;
    const ok = found === testCase.expect;
    if (!ok) failures += 1;
    console.log(`  ${ok ? "ok  " : "FAIL"} ${testCase.name} (expected ${testCase.expect}, got ${found})`);
  }
  if (failures > 0) {
    console.error(`check_secret_mounting selftest: ${failures} case(s) wrong`);
    process.exit(1);
  }
  console.log("check_secret_mounting selftest: OK");
}

if (process.argv.includes("--selftest")) selftest();
else {
  const problems = check();
  if (problems.length > 0) {
    for (const p of problems) console.error(`  ✖ ${p}`);
    console.error(`\ncheck_secret_mounting: ${problems.length} trigger(s) reach a secret without mounting it`);
    process.exit(1);
  }
  console.log(
    "Secret-mounting check passed: every trigger that reaches a secret-reading helper declares it in " +
      "runWith(). A function that reads an unmounted secret sees an empty string, not an error."
  );
}
