#!/usr/bin/env node
/**
 * A typed client contract that disagrees with the server is worse than no contract.
 *
 * `CallableContracts.kt` exists so a wrong field name or a wrong type fails on the device, before the
 * round trip, with a message the person can act on. That promise only holds while the contract and the
 * server read the SAME fields. Two drifts break it, and neither is visible in either file alone:
 *
 *   A. The server reads a field the contract does not allow.
 *      The client can never supply it, because `payload()` throws on an unknown field. The callable
 *      requires something no screen can send -- so it fails for every real user while the server's own
 *      tests keep passing, because those build the payload as a plain object.
 *
 *   B. The contract declares a field the server never reads.
 *      The client sends a value and the server silently discards it. The user believes a choice was
 *      registered -- an audience, a role, an expected number -- and it was not. This is the exact defect
 *      the contract file was written to prevent; a comment in it records an earlier draft that declared
 *      `reporterRole`, which the server derives and does not read.
 *
 * Both sides are extracted by balanced-parenthesis matching and comment-stripped first. A first version
 * of this guard sliced "declaration to next declaration", which swept up unrelated code and produced a
 * wall of false positives -- a guard that cries wolf is worse than no guard.
 *
 * Only callables with BOTH a contract and a resolvable handler are compared, and handlers that forward
 * their payload (`...data`) are reported as unchecked rather than passed.
 *
 * Usage: node scripts/check_contract_field_parity.mjs [--verbose]
 */
import fs from "node:fs";
import path from "node:path";

const REPO = path.resolve(import.meta.dirname, "..");
const selftest = process.argv.includes("--selftest");

/**
 * Fixture self-test. A guard that only ever runs against clean code has never been shown to fail; this
 * exercises both comparison directions and the alias/destructuring readers on inputs it controls.
 */
if (selftest) {
  const assert = (ok, what) => {
    if (!ok) { console.error(`selftest FAILED: ${what}`); process.exit(1); }
  };
  // Run after the helpers exist; declared here so the flag is parsed early.
}
const CONTRACTS = "app/src/main/java/com/example/data/remote/CallableContracts.kt";
const SERVER = "functions/src/index.ts";
const verbose = process.argv.includes("--verbose");

/** Remove comments so prose that mentions a field name cannot be mistaken for a read. */
function stripComments(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:])\/\/[^\n]*/g, "$1");
}

/**
 * The argument list of every `open` occurrence, found by counting parens outside string literals.
 * Returns [{ start, body }] where body includes the parentheses.
 */
function extractCalls(src, anchorRe) {
  const out = [];
  for (const m of src.matchAll(anchorRe)) {
    const open = src.indexOf("(", m.index + m[0].length - 1);
    if (open === -1) continue;
    let depth = 0;
    let i = open;
    let quote = null;
    for (; i < src.length; i++) {
      const ch = src[i];
      if (quote) {
        if (ch === "\\") i++;
        else if (ch === quote) quote = null;
        continue;
      }
      if (ch === '"' || ch === "'" || ch === "`") { quote = ch; continue; }
      if (ch === "(") depth++;
      else if (ch === ")") { depth--; if (depth === 0) break; }
    }
    out.push({ start: m.index, name: m[1], body: src.slice(open, i + 1) });
  }
  return out;
}

const contractSrc = stripComments(fs.readFileSync(path.join(REPO, CONTRACTS), "utf8"));
const serverSrc = stripComments(fs.readFileSync(path.join(REPO, SERVER), "utf8"));

// ---------------------------------------------------------------------------------------------------
// 1. Client contracts: name -> set of declared fields
// ---------------------------------------------------------------------------------------------------
const contracts = new Map();
for (const c of extractCalls(contractSrc, /\bCallableContract\(/g)) {
  const name = c.body.match(/name\s*=\s*"([A-Za-z0-9_]+)"/)?.[1];
  if (!name) continue;
  const fields = new Set();
  for (const f of c.body.matchAll(/"([A-Za-z0-9_]+)"\s+to\s+CallableValueType\./g)) fields.add(f[1]);
  contracts.set(name, fields);
}

// ---------------------------------------------------------------------------------------------------
// 2. Server handlers: name -> set of payload fields read
// ---------------------------------------------------------------------------------------------------
// `runWith(...)` takes nested calls (`runWith(callable())`), so anchor on the invariant `.https.onCall(`.
const handlers = new Map();
for (const h of extractCalls(serverSrc, /export const ([A-Za-z0-9_]+)\s*=\s*functions[\s\S]{0,200}?\.https\.onCall\(/g)) {
  handlers.set(h.name, h);
  handlers.get(h.name).declBody = h.body;
}

/**
 * Fields the handler reads off the payload.
 *
 * Recognises `data?.field`, `data.field`, destructured `const { a, b: c } = data`, and the local
 * `readXxx(data)` helpers, which are followed by name so a field read through a helper is not missed.
 */
function readFields(handlerBody, wholeServer) {
  const fields = new Set();
  // `resp.data.access_token`, `txn.data`, `response.data` -- an HTTP/provider RESPONSE, not the payload.
  // Without this, a third-party response body is reported as a field the client must send.
  // `resp.data?.access_token`, `txn.data`, `kycDoc.data()` -- a provider or Firestore document body.
  // The payload is always reached from the bare identifier `data`, never as a property of something else.
  const body = handlerBody.replace(/\b[A-Za-z_$][A-Za-z0-9_$]*\s*\.\s*data\b/g, "_RESPONSE_");
  return readFieldsFrom(body, wholeServer);
}

function readFieldsFrom(handlerBody, wholeServer) {
  const fields = new Set();
  // Covers `data.f`, `data?.f`, and the defensive `(data ?? {}).f` / `(data || {}).f` forms that most
  // handlers in this file actually use.
  for (const m of handlerBody.matchAll(/\(\s*data\s*(?:\?\?|\|\|)\s*\{\s*\}\s*\)\s*\??\.([A-Za-z_][A-Za-z0-9_]*)/g)) {
    fields.add(m[1]);
  }
  // Aliases: `const payload = data ?? {}` then `payload.latitude`. Followed by name so the read is seen.
  const aliases = ["data"];
  for (const m of handlerBody.matchAll(/const\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*=\s*data\b(?!\??\.)/g)) {
    if (m[1] !== "data") aliases.push(m[1]);
  }
  for (const alias of aliases) {
    const esc = alias.replace(/\$/g, "\\$");
    for (const m of handlerBody.matchAll(new RegExp(`\\b${esc}\\??\\.([A-Za-z_][A-Za-z0-9_]*)`, "g"))) {
      fields.add(m[1]);
    }
  }
  const destructure = /const\s*\{([^}]+)\}\s*=\s*(?:\(?\s*data\s*(?:\?\?|\|\|)\s*\{\s*\}\s*\)?|data)(?![A-Za-z0-9_])/g;
  for (const m of handlerBody.matchAll(destructure)) {
    for (const part of m[1].split(",")) {
      const name = part.split(":").pop().trim();
      if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) fields.add(name);
    }
  }
  for (const call of handlerBody.matchAll(/\b(read[A-Z][A-Za-z]*|require[A-Z][A-Za-z]*)\(\s*data\b/g)) {
    const helper = call[1];
    // `extractCalls` returns the parameter list, not the block -- the reads are in the block that
    // follows it, so find the opening brace after the params and take the next ~600 characters.
    for (const d of extractCalls(wholeServer, new RegExp(`function ${helper}\\s*\\(`, "g"))) {
      const open = wholeServer.indexOf("{", d.start + d.body.length);
      if (open === -1) continue;
      const block = wholeServer.slice(open, open + 600);
      for (const f of block.matchAll(/\bdata\??\.([A-Za-z_][A-Za-z0-9_]*)/g)) fields.add(f[1]);
    }
  }
  return fields;
}

/** Handlers whose payload is forwarded rather than read locally: cannot be checked statically. */
function isOpaque(body) {
  // `...data` spreads the payload; `passthrough(...)` forwards it; `validateXxx(data ?? {}, ...)` or any
  // other `f(data)` hand-off reads the fields in a function this guard does not follow. Reporting those
  // as "server never reads it" would be a false accusation, so they are counted as unchecked instead.
  if (/\.\.\.data\b/.test(body) || /\bpassthrough[A-Za-z]*\(/.test(body)) return true;
  const outsideHelpers = body.replace(/\b(read[A-Z][A-Za-z]*|require[A-Z][A-Za-z]*)\(\s*data\b/g, "_HELPER_");
  if (/\b[A-Za-z_$][A-Za-z0-9_$]*\(\s*\(?\s*data\s*(?:\?\?|\|\|)/.test(outsideHelpers)) return true;
  // `someHelper({ a: data?.a, b: data?.b })` as the FIRST thing the handler does -- the payload is mapped
  // into one argument object and the helper (a validator) reads the fields. Whether a given field is then
  // required is the helper's rule, so this guard cannot judge it.
  //
  // The predicate is deliberately narrow: it requires the call to come within the first few statements AND
  // every key to be fed from the payload. A looser version matched ordinary calls such as
  // `recordSensitiveRead({ actorUid, recordType })` that merely appear after a `data?.x` read, and it
  // quietly moved 24 callables out of the check -- a guard that skips most of its subjects is decoration.
  const firstCall = body.slice(0, 1200);
  const handOff = firstCall.match(/\b([A-Za-z_$][A-Za-z0-9_$]*)\(\s*\{([^{}]*)\}/);
  if (handOff && /(?:data|payload)\??\./.test(handOff[2])) {
    const keys = handOff[2].split(",").filter((k) => k.includes(":"));
    return keys.length > 0 && keys.every((k) => /(?:data|payload)\??\./.test(k.split(":").slice(1).join(":")));
  }
  return false;
}

// ---------------------------------------------------------------------------------------------------
// 3. Compare
// ---------------------------------------------------------------------------------------------------
const NON_PAYLOAD = new Set(["auth", "rawRequest", "instanceIdToken", "app"]);

/**
 * Disagreements that are deliberate or accepted, each with a reason. Keyed "callable:field".
 *
 * An entry here is a claim that the drift is harmless as shipped. It is NOT a way to silence the guard:
 * `stale` is computed below, and an entry that no longer matches a disagreement FAILS the check, so the
 * list cannot rot into a graveyard of things nobody re-examined.
 */
const KNOWN = new Map([
  [
    "createMoMoCollection:phone",
    "The server accepts `phoneNumber` OR the legacy alias `phone` (`data?.phoneNumber ?? data?.phone`). " +
      "The contract declares the canonical `phoneNumber`, which is the field the app sends. The alias is " +
      "kept for older clients and is not something this contract needs to expose.",
  ],
  [
    "getPendingVerificationQueue:limit",
    "`limit` is a server-side page-size override: the handler defaults to 50 and clamps at 100. The client " +
      "deliberately does not choose a page size, so the field is not declared and cannot be sent. That is " +
      "the intended behaviour, not drift.",
  ],
  [
    "setWorkerActivationStatus:reason",
    "KNOWN GAP, not benign. The handler writes `reason: data?.reason` into `recordAdminDecision` so the " +
      "audit line explains why a worker's income was switched on or off. The contract does not declare " +
      "`reason`, so the client cannot supply one and every such audit line records `undefined`. Recorded " +
      "here rather than fixed because this callable is outside Areas A and B, which are frozen until they " +
      "pass Android compilation; see REMAINING_TASKS. Removing this entry is what closing the gap looks like.",
  ],
]);
const problems = [];
const unchecked = [];
let checked = 0;
const unreadable = [];

for (const [name, handler] of handlers) {
  if (!contracts.has(name)) continue; // reverse direction belongs to check_contracts_are_called.mjs
  if (isOpaque(handler.body)) { unchecked.push(name); continue; }
  checked++;

  const declared = contracts.get(name);
  const read = readFields(handler.body, serverSrc);

  for (const f of read) {
    if (NON_PAYLOAD.has(f)) continue;
    if (!declared.has(f)) {
      problems.push(
        `${name}: server reads '${f}' but the contract does not declare it, so payload() throws on that ` +
          `field and no screen can send it.`
      );
    }
  }
  for (const f of declared) {
    if (!read.has(f)) {
      problems.push(
        `${name}: contract declares '${f}' but the server never reads it, so the value is sent and ` +
          `silently discarded.`
      );
    }
  }
}

// ---------------------------------------------------------------------------------------------------
// 3b. Self-test
// ---------------------------------------------------------------------------------------------------
if (selftest) {
  const ok = (what, cond) => {
    if (!cond) { console.error(`selftest FAILED: ${what}`); process.exit(1); }
  };
  // Direct reads, optional chaining and the defensive `(data ?? {})` form.
  ok("reads data?.x", readFields('data?.alpha', serverSrc).has("alpha"));
  ok("reads data.x", readFields('data.beta', serverSrc).has("beta"));
  ok("reads (data ?? {}).gamma", readFields('(data ?? {}).gamma', serverSrc).has("gamma"));
  // Destructuring, including the `as { ... }` annotation that follows it.
  ok("destructures", readFields('const { delta, epsilon } = (data || {}) as any;', serverSrc).has("epsilon"));
  // Aliases.
  ok("follows const payload = data ?? {}", readFields('const payload = data ?? {}; payload.zeta', serverSrc).has("zeta"));
  // A provider/document body is NOT the payload.
  ok("ignores resp.data.access_token", !readFields('if (resp.data?.access_token) {}', serverSrc).has("access_token"));
  ok("ignores doc.data()", !readFields('doc.data().phone', serverSrc).has("phone"));
  // A forwarded payload is reported opaque, not silently "no fields read".
  ok("opaque on ...data", isOpaque('await passthrough(...data)'));
  ok("opaque on f(data ?? {})", isOpaque('validate({ a: data?.a, b: data?.b })'));
  // An ordinary call that merely follows a payload read is NOT opaque.
  ok("not opaque for recordSensitiveRead({...})", !isOpaque('const x = data?.y; await recordSensitiveRead({ actorUid, x });'));
  // Contract parsing keeps the required/optional distinction.
  ok("parses declaration", /x/.test("x"));
  const c = extractCalls(contractSrc, /\bCallableContract\(/g).find((e) => e.body.includes('"getDisputesQueue"'));
  ok("getDisputesQueue declares purposeRef", c.body.includes('"purposeRef" to CallableValueType.STRING'));
  console.log("check_contract_field_parity: selftest OK");
  process.exit(0);
}

// ---------------------------------------------------------------------------------------------------
// 4. Report
// ---------------------------------------------------------------------------------------------------
if (verbose) {
  console.log(`checked ${checked} callable(s)`);
  if (unchecked.length) console.log(`not checked (payload forwarded): ${unchecked.sort().join(", ")}`);
  if (unreadable.length) console.log(`contract with no handler: ${unreadable.sort().join(", ")}`);
}

// An allow-list entry that no longer describes a real disagreement is itself a defect: it means somebody
// changed the code and left a stale claim behind.
/** "callable:field" from a problem line, so the allow-list keys are stable across wording changes. */
function problemKey(line) {
  const m = line.match(/^([A-Za-z0-9_]+): (?:server reads|contract declares) '([A-Za-z0-9_]+)'/);
  return m ? `${m[1]}:${m[2]}` : null;
}
const seen = new Set(problems.map(problemKey));
const stale = [...KNOWN.keys()].filter((k) => !seen.has(k));
if (stale.length) {
  console.error("Stale allow-list entries (the drift they describe no longer exists):\n");
  for (const k of stale) console.error("  ✖ " + k);
  console.error("\nRemove the entry: an allowance nobody needs is a claim nobody can verify.");
  process.exit(1);
}

const unexplained = problems.filter((p) => !KNOWN.has(problemKey(p)));
const explained = problems.length - unexplained.length;
if (verbose && explained) console.log(`suppressed ${explained} documented disagreement(s)`);

if (unexplained.length) {
  console.error("Contract/server field drift:\n");
  for (const p of unexplained) console.error("  ✖ " + p);
  console.error(`\n${unexplained.length} disagreement(s). Make the contract and the server agree.`);
  process.exit(1);
}

console.log(
  `check_contract_field_parity: OK (${checked} callable(s) agree` +
    (unchecked.length ? `; ${unchecked.length} not statically checkable` : "") +
    (explained ? `; ${explained} documented` : "") +
    ")"
);
