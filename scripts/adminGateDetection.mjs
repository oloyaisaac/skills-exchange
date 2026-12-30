/**
 * Shared extraction and detection for admin-gated callable declarations.
 *
 * Keeping the gate vocabulary as data makes each recognizer independently testable. In particular,
 * deleting one matcher must make the corresponding security regression test fail rather than silently
 * reducing the set covered by the guard.
 */
export const ADMIN_GATE_MATCHERS = Object.freeze([
  Object.freeze({
    id: "isAdmin",
    pattern: /\b(?:isAdmin|authorizeAdmin)\s*\(\s*context\s*\)/,
  }),
  Object.freeze({
    id: "requireCapability",
    pattern: /\brequireCapability\s*\(\s*context\s*,/,
  }),
  Object.freeze({
    id: "checkAdminCaller",
    pattern: /\bcheckAdminCaller\s*\(/,
  }),
  Object.freeze({
    id: "hasAdminClaim",
    pattern: /\bhasAdminClaim\s*\(\s*context\s*\.?\s*auth/,
  }),
  Object.freeze({
    id: "adminCan",
    pattern: /\badminCan\s*\(\s*context\s*,/,
  }),
  Object.freeze({
    id: "actorCan",
    pattern: /\bactorCan\s*\([^)]*"[a-z.]+"/,
  }),
]);

/** The balanced body of a callable, from its https.onCall handler to the matching brace. */
export function callableBody(source, name) {
  // REM-017 added a second legitimate handler shape: `https.onCall(rateLimited("name", async (...) => {`.
  // Both end at the handler's opening brace, so the body extraction below is unchanged; only the
  // locator needs to know the wrapped form exists, otherwise every rate-limited callable reads as
  // "not found" and the audit check silently stops covering it.
  // Bounded at the next `export const`, for the third time in this file. `[\s\S]*?` is non-greedy but
  // will happily cross a declaration boundary when the named function is NOT an onCall handler: asking
  // for `applyRetentionPolicy` (a pubsub `.onRun`) matched the NEXT onCall in the file and returned
  // `openReconciliationCase`'s body as its own. The symptom is a check that fails a correct
  // implementation -- and the tempting fix is to weaken the check, which is how a guard becomes
  // decorative.
  const decl = new RegExp(
    `export const ${name}\\s*=(?:(?!export const )[\\s\\S])*?https\\.onCall\\(\\s*(?:rateLimited\\(\\s*"[^"]+"\\s*,\\s*)?async[^)]*\\)\\s*=>\\s*\\{`
  );
  const found = decl.exec(source);
  if (!found) return null;
  const start = found.index + found[0].length;
  let depth = 1;
  let i = start;
  while (i < source.length && depth > 0) {
    if (source[i] === "{") depth += 1;
    else if (source[i] === "}") depth -= 1;
    i += 1;
  }
  return source.slice(start, i);
}

/** Return the names of onCall handlers whose own body contains a recognized admin gate. */
export function detectAdminGatedCallables(source, gateMatchers = ADMIN_GATE_MATCHERS) {
  const gated = new Set();
  for (const match of source.matchAll(/export const (\w+)\s*=(?:(?!export const )[\s\S])*?https\.onCall\(/g)) {
    const name = match[1];
    const body = callableBody(source, name);
    if (body && gateMatchers.some(({ pattern }) => pattern.test(body))) gated.add(name);
  }
  return gated;
}
