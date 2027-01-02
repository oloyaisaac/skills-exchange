#!/usr/bin/env node
/**
 * INT-006: the CLIENT's copy of the fee rule must agree with the server's, for every amount.
 *
 * ## Why the existing money guards missed it
 *
 * `check_platform_fee_single_source.mjs` covers the TypeScript copies: pricing, feeLedger,
 * momoCollection, cancellation. It never reads a `.kt` file. So `JobMoney.kt` -- which the checkout
 * screen uses to show a customer what they will pay, and to decide whether they can afford it --
 * was the one copy of the rule that nothing compared against the server.
 *
 * That is the copy where a disagreement is worst. The server is the charge; the client is the
 * promise. If they differ by a shilling the customer is quoted one number and charged another, and
 * no test anywhere goes red.
 *
 * ## Why this EXECUTES rather than greps
 *
 * A guard that asserts the presence of a pattern passes on correct code and on broken code alike.
 * Both of the changes that would break this -- changing `/ 10` to `/ 100`, or `>= 5` to `> 5` --
 * keep a recognisable shape. So the Kotlin expression is extracted, TRANSLATED into JavaScript, and
 * evaluated against the real compiled `platformFeeFromBps` over a probe set built to hit every
 * remainder.
 *
 * The translation is deliberately narrow: it understands exactly the integer-arithmetic form used in
 * `JobMoney.kt` and REFUSES anything else rather than guessing. A shape it does not recognise is a
 * change a human must look at, which is the only safe default for a money rule.
 *
 * NEEDS-BUILD: functions/lib -- it imports the COMPILED `platformFee.js`, so it may only run in a job
 * that has run `npm run build` in `functions/`. `check_guard_wiring` enforces that placement.
 *
 * Usage: node scripts/check_client_server_fee_parity.mjs [--selftest]
 */

import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const KOTLIN = "app/src/main/java/com/example/util/JobMoney.kt";
const SERVER = join(ROOT, "functions/lib/platformFee.js");

/**
 * The integer half-up form, exactly as JobMoney.kt writes it.
 *
 *   val platformFee = laborTotal / 10 + if (laborTotal % 10 >= 5) 1 else 0
 *
 * Captured groups are the divisor and the remainder threshold.
 */
const KOTLIN_FEE =
  /(\w+)\s*\/\s*(\d+)L?\s*\+\s*if\s*\(\s*\1\s*%\s*\2L?\s*(>=|>)\s*(\d+)L?\s*\)\s*1L?\s*else\s*0L?/g;

/** Build a JS function from a matched Kotlin expression's divisor and threshold. */
export function feeFromKotlin(divisor, threshold, operator = ">=") {
  const compare = operator === ">" ? (a, b) => a > b : (a, b) => a >= b;
  return (laborTotal) => Math.floor(laborTotal / divisor) + (compare(laborTotal % divisor, threshold) ? 1 : 0);
}

/** Every fee expression in the file. Returns `{ expressions }` or `{ problem }`. */
export function kotlinFeeExpressions(source) {
  const matches = [...source.matchAll(KOTLIN_FEE)];
  if (matches.length === 0) {
    return {
      problem:
        `no platform-fee expression found in ${KOTLIN}. The client computes the fee with integer ` +
        `arithmetic of the form "laborTotal / D + if (laborTotal % D >= T) 1 else 0"; if that has ` +
        `been rewritten (for example to floating point), this guard cannot verify it and a human ` +
        `must. Update the guard deliberately rather than deleting it.`,
    };
  }
  const seen = new Set();
  const expressions = [];
  for (const m of matches) {
    // Group 1 is the operand name. It used to be hard-coded as `laborTotal`, which meant the guard
    // silently found nothing in a file that named its amount `laborUgx` -- a double it then vouched
    // for without checking. Any single identifier is now accepted, and the divisor/threshold must
    // still agree within the expression, which is what makes the shape recognisably a half-up rule.
    const key = `${m[2]}:${m[3]}:${m[4]}`;
    if (seen.has(key)) continue;
    seen.add(key);
    expressions.push({
      operand: m[1],
      divisor: Number(m[2]),
      operator: m[3],
      threshold: Number(m[4]),
      text: m[0].trim(),
    });
  }
  return { expressions };
}

/**
 * Amounts chosen to hit EVERY remainder for the 10% rule, at several magnitudes, plus the edges that
 * integer arithmetic tends to break on: zero, one, the rounding boundary itself, and large values.
 */
export const PROBE_AMOUNTS = (() => {
  const out = new Set([0, 1, 2, 4, 5, 6, 9, 10, 14, 15, 19, 20, 24, 25, 29]);
  for (let r = 0; r <= 9; r += 1) {
    out.add(10 + r); // 10..19 -- the first band where rounding actually happens
    out.add(1_000 + r);
    out.add(10_000 + r);
    out.add(100_000 + r);
    out.add(1_000_000 + r);
    out.add(10_000_000 + r);
  }
  out.add(999_999_999);
  out.add(1_000_000_000);
  return [...out].sort((a, b) => a - b);
})();

/** Compare the Kotlin fee against the server fee for every probe. */
export function compare(expressions, reference) {
  const problems = [];
  for (const expression of expressions) {
    const client = feeFromKotlin(expression.divisor, expression.threshold, expression.operator);
    for (const amount of PROBE_AMOUNTS) {
      const server = reference(amount);
      const clientValue = client(amount);
      if (clientValue !== server) {
        problems.push(
          `client and server disagree at ${amount} UGX: client=${clientValue} (Kotlin ` +
            `"${expression.text}"), server=${server}. A customer would be quoted one figure and ` +
            `charged another.`
        );
      }
    }
  }
  return problems;
}

async function main() {
  const selftest = process.argv.includes("--selftest");
  const problems = [];

  const source = readFileSync(join(ROOT, KOTLIN), "utf8");
  const parsed = kotlinFeeExpressions(source);
  // The comparison target is the COMPILED calculator, so this guard needs `lib/` to exist.
  //
  // WHERE IT MAY RUN is therefore part of the guard, not a detail of the caller. This check ran in
  // the `documentation` job for two rounds of red CI: that job installs only the root `yaml` package
  // and never builds `functions/`, so `lib/platformFee.js` was absent on every run and the guard
  // failed whether or not the fee rule was correct. It now runs in the `functions` job, directly
  // after `npm run build`, beside the two other guards that need `lib/` for the same reason.
  //
  // It deliberately does NOT try to build on demand: `npm run build` without `npm ci` cannot work
  // in a job that never installed the dependencies, so a self-build would only replace a clear
  // "this is in the wrong job" with a confusing tsc error from a missing `typescript`.
  let legacyPlatformFee;
  try {
    ({ legacyPlatformFee } = await import(SERVER));
  } catch (error) {
    if (error && error.code === "ERR_MODULE_NOT_FOUND") {
      console.error(
        "check_client_server_fee_parity cannot run here: functions/lib/platformFee.js does not " +
          "exist, so the COMPILED server calculator this guard compares against is missing.\n" +
          "  Run `npm ci && npm run build` in functions/ first.\n" +
          "  In CI this guard belongs to the `functions` job (Backend build and tests), which " +
          "builds `lib/`; it must not be added to a text-only job such as `documentation`, which " +
          "installs no functions dependencies and would fail on every run."
      );
      process.exit(1);
    }
    throw error;
  }

  if (parsed.problem) {
    problems.push(parsed.problem);
  } else {
    // The divisor/threshold must express a 10% half-up rule. If somebody "fixes" the client to 12%
    // the comparison above catches it -- but stating the expected rate here means the failure names
    // the rate rather than only an amount.
    for (const expression of parsed.expressions) {
      if (expression.divisor !== 10) {
        problems.push(
          `the client fee divides by ${expression.divisor}, but the server charges ` +
            `${100} / ${expression.divisor}% via LEGACY_PLATFORM_FEE_BPS.`
        );
      }
      if (expression.operator !== ">=" || expression.threshold !== 5) {
        problems.push(
          `the client rounds up at remainder ${expression.operator} ${expression.threshold}, but ` +
            `half-up on a divisor of 10 rounds at >= 5. "> 5" rounds 15 UGX DOWN where the server ` +
            `rounds it up.`
        );
      }
    }
    problems.push(...compare(parsed.expressions, legacyPlatformFee));
  }

  if (selftest) {
    const failures = [];
    // A correct expression must agree.
    const good = `val platformFee = laborTotal / 10 + if (laborTotal % 10 >= 5) 1 else 0`;
    const goodParsed = kotlinFeeExpressions(good);
    if (goodParsed.problem) failures.push(`selftest: rejected a correct expression: ${goodParsed.problem}`);
    else if (compare(goodParsed.expressions, legacyPlatformFee).length !== 0) {
      failures.push("selftest: the correct Kotlin expression disagreed with the server");
    }
    // Room money storage now uses Long-backed minor units, so accept Kotlin's Long literal suffixes.
    const longLiterals = "val fee = laborWholeUgx / 10 + if (laborWholeUgx % 10 >= 5L) 1L else 0L";
    const longParsed = kotlinFeeExpressions(longLiterals);
    if (longParsed.problem) failures.push(`selftest: rejected Long literals: ${longParsed.problem}`);
    else if (compare(longParsed.expressions, legacyPlatformFee).length !== 0) {
      failures.push("selftest: the Long-literal Kotlin expression disagreed with the server");
    }
    // Truncation (the natural typo: drop the rounding entirely).
    const truncated = `val platformFee = laborTotal / 10`;
    if (!kotlinFeeExpressions(truncated).problem) {
      failures.push("selftest: a truncating expression was accepted instead of refused");
    }
    // The off-by-one that keeps a recognisable shape.
    const offByOne = `val platformFee = laborTotal / 10 + if (laborTotal % 10 > 5) 1 else 0`;
    const offParsed = kotlinFeeExpressions(offByOne);
    if (offParsed.problem) {
      failures.push("selftest: '> 5' should PARSE so it can be compared, not be refused");
    } else if (compare(offParsed.expressions, legacyPlatformFee).length === 0) {
      failures.push("selftest: '> 5' was not reported, but it rounds 15 UGX down where the server rounds up");
    }
    // A different rate.
    const rate = `val platformFee = laborTotal / 20 + if (laborTotal % 20 >= 10) 1 else 0`;
    const rateParsed = kotlinFeeExpressions(rate);
    if (!rateParsed.problem && compare(rateParsed.expressions, legacyPlatformFee).length === 0) {
      failures.push("selftest: a 5% client rule was not reported");
    }
    problems.push(...failures);
  }

  // GAP-026: the TEST DOUBLE that acceptance is now exercised against must not drift from the server
  // either. `FakePriceSource` computes the approved policy for unit tests; if it disagrees with
  // `platformFee.js`, every acceptance test still passes and the app is wrong -- the classic failure of
  // a hand-written double. It is parsed from source and compared over the same probe amounts.
  const FAKE = "app/src/test/java/com/example/data/pricing/FakePriceSource.kt";
  let fakeChecked = 0;
  if (existsSync(join(ROOT, FAKE))) {
    const fakeSource = readFileSync(join(ROOT, FAKE), "utf8");
    const fakeParsed = kotlinFeeExpressions(fakeSource);
    if (fakeParsed.problem) {
      problems.push(`${FAKE}: ${fakeParsed.problem}`);
    } else {
      const mismatches = compare(fakeParsed.expressions, legacyPlatformFee);
      if (mismatches.length > 0) problems.push(...mismatches.map((m) => `${FAKE}: ${m}`));
      fakeChecked = fakeParsed.expressions.length;
    }
  } else {
    problems.push(
      `${FAKE} is missing. Acceptance is tested against that double; without it the tests exercise ` +
        `something else and this guard would be vouching for a file nobody runs.`
    );
  }

  if (problems.length > 0) {
    console.error(`check_client_server_fee_parity: ${selftest ? "SELFTEST FAILED" : "FAILED"}`);
    for (const p of problems) console.error(`  - ${p}`);
    process.exit(1);
  }
  console.log(
    `check_client_server_fee_parity: OK (${parsed.expressions.length} client expression(s) agree with ` +
      `the server over ${PROBE_AMOUNTS.length} amounts; ${fakeChecked} test-double expression(s) agree too)`
  );
}

main();
