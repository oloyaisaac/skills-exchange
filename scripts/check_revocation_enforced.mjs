#!/usr/bin/env node
/**
 * AUDIT-R23: a revocation claim the code cannot honour.
 *
 * `revokeMyTokens` calls `admin.auth().revokeRefreshTokens(uid)` and its KDoc said "a copied session
 * cannot outlive logout". That is true only of the REFRESH token: an ID token already issued stays
 * valid until it expires (up to an hour), and every Firestore/Storage request it authorises keeps
 * working. The callable also built a `RevocationRecord` and only logged it, so nothing could ever
 * compare a token against the logout.
 *
 * This guard enforces two things:
 *
 *   1. the record is PERSISTED (a revocation nobody can read is a log line, not a revocation), and
 *   2. the money-moving callables actually CALL the check — an unenforced helper is dead code that
 *      reads like protection.
 *
 * The list below is the set of endpoints where a stolen session does the most damage. Adding an
 * endpoint means adding it here.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const INDEX = "functions/src/index.ts";
const MODULE = "functions/src/sessionRevocation.ts";

/** Endpoints that must refuse a revoked session. */
const MUST_ENFORCE = ["releaseEscrowToWorker", "requestWalletCashout"];

/**
 * AUDIT-R32: shared money cores that must enforce, and the aliases that reach them.
 *
 * R23 put the check in `releaseEscrowToWorker`'s handler. `createMoMoPayout` is a documented alias
 * that calls the same `performEscrowRelease` core directly, so a revoked session could still move
 * money through it -- the check was on one door and the other was open. Enforcement on a shared core
 * has to live in the core, and this map records which handlers reach each one.
 */
const SHARED_CORES = [
  { core: "performEscrowRelease", reachedFrom: ["releaseEscrowToWorker", "createMoMoPayout"] },
];

const errors = [];

function read(rel) {
  try {
    return readFileSync(join(root, rel), "utf8");
  } catch {
    errors.push(`${rel} is missing`);
    return "";
  }
}

const index = read(INDEX);
const module_ = read(MODULE);

if (module_ === "") {
  errors.push(`${MODULE} is missing -- the revocation decision must live somewhere testable`);
}

// 1. The record must be written, not just logged.
if (!/revokeRefreshTokens\s*\(/.test(index)) {
  errors.push(`${INDEX}: revokeRefreshTokens is no longer called -- sessions would not be revocable`);
}
// A `.set(...)` that writes the revocation record specifically. Anchoring on the collection name
// matters: a looser pattern matched the `merge: true` of an unrelated write elsewhere in the file,
// which made the guard pass while the record was still log-only.
if (!/\.collection\(\s*REVOCATION_COLLECTION\s*\)[\s\S]{0,200}?\.set\(/.test(index)) {
  errors.push(
    `${INDEX}: the revocation record is not PERSISTED to REVOCATION_COLLECTION. ` +
      `\`buildRevocationRecord(...)\` must be written down, otherwise nothing can compare a token ` +
      `against the logout time -- which is exactly how the "cannot outlive logout" claim was false.`
  );
}
if (!/isTokenRevoked\s*\(/.test(module_)) {
  errors.push(`${MODULE}: isTokenRevoked is missing`);
}

// 2. Each listed endpoint must call the helper inside its own body.
for (const fn of MUST_ENFORCE) {
  // Two handler shapes are legitimate: a bare `https.onCall(async (data, context) => {`, and the same
  // wrapped in the REM-017 rate limiter, `https.onCall(rateLimited("name", async (data, context) => {`.
  // The second was added after this guard refused the wrapped money callables -- correctly, since it could
  // no longer find their bodies, and a guard that cannot find a body must not pass vacuously. Teaching it
  // the shape keeps the check pointed at the same code: both alternatives end at the handler's opening brace.
  const decl = new RegExp(
    `export const ${fn}\\s*=[\\s\\S]*?https\\.onCall\\(\\s*(?:rateLimited\\(\\s*"[^"]+"\\s*,\\s*)?async[^)]*\\)\\s*=>\\s*\\{`
  );
  const found = decl.exec(index);
  if (!found) {
    errors.push(`${INDEX}: could not locate the callable \`${fn}\` -- the guard would pass vacuously`);
    continue;
  }
  const start = found.index + found[0].length;
  let depth = 1;
  let i = start;
  while (i < index.length && depth > 0) {
    if (index[i] === "{") depth += 1;
    else if (index[i] === "}") depth -= 1;
    i += 1;
  }
  const body = index.slice(start, i);
  // A handler satisfies this either by checking directly, or by delegating to a shared core that
  // checks for itself (AUDIT-R32) -- the second is the stronger form, since it cannot be bypassed.
  const checksDirectly = /assertSessionNotRevoked\s*\(\s*context\s*\)/.test(body);
  const delegatesToCheckedCore = SHARED_CORES.some(
    ({ core }) => new RegExp(`\\b${core}\\s*\\(`).test(body)
  );
  if (!checksDirectly && !delegatesToCheckedCore) {
    errors.push(
      `\`${fn}\` does not call \`assertSessionNotRevoked(context)\` and does not delegate to a ` +
        `shared core that enforces it. A revoked session could still move money with an ID token ` +
        `issued before the logout.`
    );
  }
}

// 3. A shared money core enforces for itself, so no alias can bypass it.
for (const { core, reachedFrom } of SHARED_CORES) {
  const decl = new RegExp(`(?:async\\s+)?function\\s+${core}\\s*\\(`);
  const found = decl.exec(index);
  if (!found) {
    errors.push(`${INDEX}: could not locate the shared core \`${core}\``);
    continue;
  }
  // The body opens after the parameter list AND the return type, which itself may contain braces
  // (`Promise<{ ... }>`). Scan for the first `{` that is NOT inside angle brackets.
  let j = found.index + found[0].length;
  let angle = 0;
  while (j < index.length) {
    const ch = index[j];
    if (ch === "<") angle += 1;
    else if (ch === ">") angle = Math.max(0, angle - 1);
    else if (ch === "{" && angle === 0) break;
    j += 1;
  }
  const braceStart = j;
  let depth = 1;
  let i = braceStart + 1;
  while (i < index.length && depth > 0) {
    if (index[i] === "{") depth += 1;
    else if (index[i] === "}") depth -= 1;
    i += 1;
  }
  const body = index.slice(braceStart, i);
  if (!/assertUidSessionNotRevoked\s*\(/.test(body)) {
    errors.push(
      `Shared money core \`${core}\` does not enforce the revocation check itself. It is reached ` +
        `from ${reachedFrom.map((n) => `\`${n}\``).join(" and ")}; a check in one caller leaves the ` +
        `others as bypasses that look like wrappers.`
    );
  }
}

if (errors.length) {
  for (const error of errors) console.error(`  \u2716 ${error}`);
  console.error(`\ncheck_revocation_enforced: FAILED (${errors.length} problem(s))`);
  process.exit(1);
}

console.log(
  `check_revocation_enforced: OK (the revocation record is persisted and ` +
    `${MUST_ENFORCE.length} money endpoint(s) refuse a revoked session)`
);
