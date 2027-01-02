#!/usr/bin/env node
/**
 * AUDIT-R26: a bounded-guess secret whose counter is not atomic is not bounded.
 *
 * `verifyDoorstepPin` protects a 4-digit shared secret. Its whole defence is `MAX_ATTEMPTS` guesses
 * per `LOCKOUT_MS`. That defence was implemented as a plain `get()`, an in-memory increment, and a
 * separate `set()` -- a read-modify-write with no concurrency control. Two concurrent calls both read
 * `attempts: 4`, both compute `5`, and the two writes collapse into one. An attacker who parallelises
 * guesses therefore gets far more than five, and the lockout the code appears to promise never fires.
 *
 * The codebase already knew the pattern: `createOtpChallenge` runs the same shape of decision inside
 * `db.runTransaction`. This guard keeps security-sensitive counters on that side of the line.
 *
 * It checks, per callable:
 *   1. the callable body reads its secret through `transaction.get(` (not a bare `await ref.get()`),
 *   2. the body writes the attempt state through `transaction.set(`,
 *   3. and the attempt decision is still made by the shared pure table (`applyAttempt`) rather than
 *      re-implemented inline.
 *
 * R27 widened the same class: a "once per X" rule enforced by a read *outside* the transaction that
 * writes the record. `submitRating` read the existing rating outside, then used `set()` (overwrite)
 * inside, so concurrent retries all passed the check, all wrote the same id -- leaving the record
 * count at one and looking correct -- and each still incremented the reputation aggregate.
 *
 * Run with `--selftest` to prove the assertions can actually fail.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const INDEX = "functions/src/index.ts";

/**
 * Callables that gate a shared secret or a rate limit, with the collection they count against.
 * Adding a callable that burns a guess or a quota means adding it here.
 */
const MUST_BE_ATOMIC = [
  { fn: "verifyDoorstepPin", collection: "job_secrets" },
  { fn: "submitRating", collection: "ratings" },
];

/** Extracts the body of `export const <fn> = ... https.onCall(async (...) => { ... }`. */
function callableBody(source, fn) {
  const decl = new RegExp(`export const ${fn}\\s*=[\\s\\S]*?https\\.onCall\\(async[^)]*\\)\\s*=>\\s*\\{`);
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

/** The checks, factored so `--selftest` can run them against synthetic sources. */
export function verify(source) {
  const errors = [];
  for (const { fn, collection } of MUST_BE_ATOMIC) {
    const body = callableBody(source, fn);
    if (body === null) {
      errors.push(`${INDEX}: could not locate the callable \`${fn}\` -- the guard would pass vacuously`);
      continue;
    }
    if (!body.includes(`"${collection}"`)) {
      errors.push(`\`${fn}\` no longer references \`${collection}\` -- has the secret moved?`);
    }
    if (!/transaction\.get\(/.test(body)) {
      errors.push(
        `\`${fn}\` reads its attempt state outside a transaction. A read-modify-write on the ` +
          `counter lets concurrent guesses collapse into one write, so MAX_ATTEMPTS stops binding.`
      );
    }
    if (!/transaction\.set\(/.test(body)) {
      errors.push(
        `\`${fn}\` writes attempt state outside the transaction it read it in -- the counter can be ` +
          `lost on a retry or raced by a concurrent attempt.`
      );
    }
    if (!/applyAttempt\(|reviewRating\(/.test(body)) {
      errors.push(`\`${fn}\` no longer uses its shared pure decision table.`);
    }
  }

  return errors;
}

/**
 * R27: "one record per X" must be enforced by `create()`, not by an out-of-transaction read plus an
 * overwriting `set()`. A `set()` lets N concurrent retries write the same id, so the record count
 * still looks correct while every retry's side effects are applied.
 */
export function ratingChecks(source) {
  const errors = [];
  const body = callableBody(source, "submitRating");
  if (body === null) {
    errors.push(`${INDEX}: could not locate the callable \`submitRating\``);
    return errors;
  }
  if (!/transaction\.create\(/.test(body)) {
    errors.push(
      "`submitRating` does not `transaction.create()` its rating record. An overwriting `set()` " +
        "after a duplicate check lets concurrent retries stack into the reputation aggregate."
    );
  }
  if (/const existing = await db\.collection\(\"ratings\"\)/.test(body)) {
    errors.push("`submitRating` reads the existing rating outside the transaction again.");
  }
  return errors;
}

function selftest() {
  const good = `
export const verifyDoorstepPin = functions.runWith(callable()).https.onCall(async (data, context) => {
  const decision = await db.runTransaction(async (transaction) => {
    const secretDoc = await transaction.get(secretRef);
    const outcome = applyAttempt(state, success, now);
    transaction.set(secretRef, { attempts: outcome.attempts }, { merge: true });
    return outcome;
  });
  return { ok: true, collection: "job_secrets" };
});`;
  const raced = `
export const verifyDoorstepPin = functions.runWith(callable()).https.onCall(async (data, context) => {
  const secretDoc = await secretRef.get();
  const outcome = applyAttempt(state, success, now);
  await secretRef.set({ attempts: outcome.attempts }, { merge: true });
  return { ok: true, collection: "job_secrets" };
});`;

  const ratingGood = `
export const submitRating = functions.runWith(callable()).https.onCall(async (data, context) => {
  await db.runTransaction(async (transaction) => {
    const existing = await transaction.get(ratingRef);
    transaction.create(ratingRef, { jobId });
    return reviewRating({}, job, existing.exists ? "x" : null);
  });
  return { ok: true };
});`;
  const ratingRaced = `
export const submitRating = functions.runWith(callable()).https.onCall(async (data, context) => {
  const existing = await db.collection("ratings").doc(ratingId).get();
  await db.runTransaction(async (transaction) => {
    transaction.set(ratingRef, { jobId });
    return reviewRating({}, job, existing.exists ? "x" : null);
  });
  return { ok: true };
});`;

  const failures = [];
  const pinOnly = (src) => verify(src).filter((e) => !e.includes("submitRating"));
  if (pinOnly(good).length !== 0) failures.push(`expected the transactional callable to pass, got: ${pinOnly(good)}`);
  const racedErrors = pinOnly(raced);
  if (racedErrors.length === 0) failures.push("expected the read-modify-write callable to fail, but it passed");
  // The rating checks are independent of the PIN checks, so assert them on their own.
  const ratingGoodErrors = ratingChecks(ratingGood);
  if (ratingGoodErrors.length !== 0) failures.push(`expected the create()-inside-tx rating to pass, got: ${ratingGoodErrors}`);
  const ratingRacedErrors = ratingChecks(ratingRaced);
  if (ratingRacedErrors.length === 0) failures.push("expected the out-of-tx duplicate check to fail, but it passed");

  if (failures.length) {
    for (const f of failures) console.error(`  \u2716 selftest: ${f}`);
    process.exit(1);
  }
  console.log("check_doorstep_pin_atomic: selftest OK (transactional passes, raced read-modify-write fails)");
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
  const errors = [...verify(source), ...ratingChecks(source)];
  if (errors.length) {
    for (const error of errors) console.error(`  \u2716 ${error}`);
    console.error(`\ncheck_doorstep_pin_atomic: FAILED (${errors.length} problem(s))`);
    process.exit(1);
  }
  console.log(
    `check_doorstep_pin_atomic: OK (${MUST_BE_ATOMIC.length} bounded-guess callable(s) count attempts inside a transaction)`
  );
}
