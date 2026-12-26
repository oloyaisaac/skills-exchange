#!/usr/bin/env node
/**
 * R29b: a trailing-lambda call to a function with more than one function parameter binds to the
 * LAST one, and that is almost never what the caller meant once a parameter is added.
 *
 * This is a live defect, not a hypothetical:
 *
 *   // before F-24.1
 *   fun drainPendingActionQueue(syncIncident: suspend (X) -> Boolean = {...})
 *   drainPendingActionQueue { true }          // binds to syncIncident. correct.
 *
 *   // after F-24.1 added two parameters AFTER it
 *   fun drainPendingActionQueue(
 *       syncIncident: ... = {...},
 *       syncJob: ... = {...},
 *       syncDispute: ... = {...}
 *   )
 *   drainPendingActionQueue { true }          // now binds to syncDispute. silent.
 *
 * The code still compiles, because every parameter has a default. The lambda simply tests nothing
 * and the other two paths fall through to their real Firestore defaults — so a unit test that was
 * asserting "one incident is mirrored" started asserting something about a dispute, against a live
 * network, and failed with `expected:<1> but was:<0>`. The commit that made the change asserted, in
 * its own message, "they use trailing-lambda syntax that binds to syncIncident, which I checked
 * before inserting a parameter ahead of it" — the check was wrong because the parameter was not
 * inserted *ahead* of the lambda's binding site; it was appended, which is where trailing lambdas go.
 *
 * The rule: if a function declares two or more parameters of function type, no call site may pass a
 * lambda in the trailing position without naming it. Naming it is explicit and order-independent.
 *
 * Usage: node scripts/check_trailing_lambda.mjs [--selftest]
 */
import fs from "node:fs";
import path from "node:path";

/**
 * Functions declared in `source` with >= 2 function-typed parameters.
 * @returns {Map<string, string[]>} name -> function-typed parameter names, in order
 */
export function multiLambdaFunctions(source) {
  const result = new Map();
  // Strip comments first: a `//` inside a defaulted lambda body contributes its own commas, and a
  // commentary comma splits a parameter in half. (This cost a real debugging round.)
  const uncommented = source
    .split("\n")
    .map((line) => {
      const at = line.indexOf("//");
      return at === -1 ? line : line.slice(0, at);
    })
    .join("\n");
  // Collapse to a single line so a parameter list spread over many lines reads as one declaration.
  const flat = uncommented.replace(/\n\s*/g, " ");
  const fnRe = /fun\s+(\w+)\s*\(/g;
  let match;
  while ((match = fnRe.exec(flat)) !== null) {
    const name = match[1];
    let depth = 0;
    let i = match.index + match[0].length - 1;
    for (; i < flat.length; i++) {
      if (flat[i] === "(") depth++;
      else if (flat[i] === ")") {
        depth--;
        if (depth === 0) break;
      }
    }
    const params = flat.slice(match.index + match[0].length, i);
    // A function-typed parameter mentions `->` or is typed `suspend (...) ->`.
    // Split on top-level commas only: `suspend (X) -> Boolean` contains parentheses, and a naive
    // split on commas-minus-parens drops the middle parameter of three.
    const pieces = [];
    {
      let d = 0;
      let from = 0;
      for (let k = 0; k < params.length; k++) {
        const ch = params[k];
        if ("([{".includes(ch)) d++;
        else if (")]}".includes(ch)) d--;
        else if (ch === "," && d === 0) {
          pieces.push(params.slice(from, k));
          from = k + 1;
        }
      }
      pieces.push(params.slice(from));
    }
    const lambdaParams = [];
    for (const piece of pieces) {
      const pm = /^\s*(?:val\s+|var\s+)?(\w+)\s*:/.exec(piece);
      if (pm === null) continue;
      if (/->/.test(piece)) lambdaParams.push(pm[1]);
    }
    if (lambdaParams.length >= 2) result.set(name, lambdaParams);
  }
  return result;
}

/**
 * Call sites passing a trailing lambda without naming the parameter.
 * @param {string} source
 * @param {Map<string,string[]>} functions
 * @returns {{line: number, name: string, bindsTo: string, params: string[]}[]}
 */
export function audit(source, functions) {
  const problems = [];
  for (const [name, params] of functions) {
    const re = new RegExp(`\\.${name}\\s*(?![\\w])`, "g");
    let match;
    while ((match = re.exec(source)) !== null) {
      // Find the argument list that follows, if any.
      let i = match.index + match[0].length;
      while (i < source.length && /\s/.test(source[i])) i++;
      // No argument list at all: `call { ... }` is an unnamed trailing lambda too, and with every
      // parameter defaulted it compiles. That is the exact shape that broke the drain tests.
      if (source[i] === "{") {
        problems.push({
          line: source.slice(0, match.index).split("\n").length,
          name,
          bindsTo: params[params.length - 1],
          params,
        });
        continue;
      }
      if (source[i] !== "(") continue;
      let depth = 0;
      let close = i;
      for (; close < source.length; close++) {
        if (source[close] === "(") depth++;
        else if (source[close] === ")") {
          depth--;
          if (depth === 0) break;
        }
      }
      const args = source.slice(i + 1, close);
      // A trailing lambda is `{` immediately after the closing paren.
      let j = close + 1;
      while (j < source.length && /[ \t]/.test(source[j])) j++;
      if (source[j] !== "{") continue;
      // It is named if the argument list assigns the last function parameter.
      const named = new RegExp(`\\b${params[params.length - 1]}\\s*=`).test(args);
      if (!named) {
        problems.push({
          line: source.slice(0, match.index).split("\n").length,
          name,
          bindsTo: params[params.length - 1],
          params,
        });
      }
    }
  }
  return problems;
}

function kotlinSources(dir) {
  const out = {};
  const walk = (d) => {
    for (const entry of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith(".kt")) out[full] = fs.readFileSync(full, "utf8");
    }
  };
  walk(dir);
  return out;
}

// ---------------------------------------------------------------- selftest

function selftest() {
  const fails = [];
  const eq = (label, got, want) => {
    if (got !== want) fails.push(`${label}: expected ${want}, got ${got}`);
  };

  const threeParams = `
    internal suspend fun drainPendingActionQueue(
        syncIncident: suspend (SosIncidentEntity) -> Boolean = { false },
        syncJob: suspend (JobPostEntity) -> Boolean = { false },
        syncDispute: suspend (DisputeEntity) -> Boolean = { false }
    ): PendingDrainReport {
  `;
  const fns = multiLambdaFunctions(threeParams);
  eq("three function parameters are found", fns.get("drainPendingActionQueue").length, 3);

  eq(
    "an unnamed trailing lambda is caught",
    audit("repository.drainPendingActionQueue { true }", fns).length,
    1
  );
  eq(
    "and it names the parameter it actually binds to",
    audit("repository.drainPendingActionQueue { true }", fns)[0].bindsTo,
    "syncDispute"
  );
  eq(
    "naming the parameter is accepted",
    audit("repository.drainPendingActionQueue(syncIncident = { true })", fns).length,
    0
  );
  eq(
    "naming the LAST parameter is accepted",
    audit("repository.drainPendingActionQueue(syncDispute = { true })", fns).length,
    0
  );
  eq(
    "two named arguments are accepted",
    audit("repository.drainPendingActionQueue(syncIncident = { true }, syncJob = { false })", fns).length,
    0
  );
  // A comment inside the parameter list contributes commas; it must not become a parameter.
  const withComment = `
    internal suspend fun drainPendingActionQueue(
        syncIncident: suspend (X) -> Boolean = { f(it) },
        // the retry owner, which must NOT re-enqueue, and says so
        syncJob: suspend (Y) -> Boolean = { g(it) },
        syncDispute: suspend (Z) -> Boolean = { h(it) }
    ): PendingDrainReport {
  `;
  eq(
    "a comment inside the parameter list does not add a parameter",
    multiLambdaFunctions(withComment).get("drainPendingActionQueue").length,
    3
  );
  eq(
    "and the last parameter is still the binding site",
    audit("repository.drainPendingActionQueue { true }", multiLambdaFunctions(withComment))[0].bindsTo,
    "syncDispute"
  );

  eq(
    "a single-function-parameter function is not affected",
    multiLambdaFunctions("fun one(a: () -> Boolean = { true }) { }").size,
    0
  );

  if (fails.length) {
    for (const f of fails) console.error("  FAIL " + f);
    console.error(`check_trailing_lambda --selftest: ${fails.length} failed`);
    process.exit(1);
  }
  console.log("check_trailing_lambda --selftest: OK (multi-param, unnamed caught, named ok, comment-in-params, single-param ignored)");
}

// ---------------------------------------------------------------- main

if (process.argv.includes("--selftest")) {
  selftest();
} else {
  // Build the function table from everything the app declares, then audit everything that calls it.
  const main = kotlinSources("app/src/main");
  const test = kotlinSources("app/src/test");
  const functions = new Map();
  for (const text of Object.values(main)) {
    for (const [name, params] of multiLambdaFunctions(text)) functions.set(name, params);
  }

  const problems = [];
  for (const [file, text] of Object.entries({ ...main, ...test })) {
    for (const p of audit(text, functions)) problems.push({ file, ...p });
  }

  if (problems.length > 0) {
    for (const p of problems) {
      console.error(
        `  ${p.file}:${p.line} passes a trailing lambda to ${p.name}, which binds to ` +
          `${p.bindsTo} (the last of ${p.params.length} function parameters). Name it.`
      );
    }
    console.error(`\ncheck_trailing_lambda: ${problems.length} unnamed trailing lambda(s)`);
    process.exit(1);
  }
  console.log(
    `check_trailing_lambda: OK (${functions.size} multi-lambda functions; every call site names its parameter)`
  );
}
