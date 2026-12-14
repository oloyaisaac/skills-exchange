#!/usr/bin/env node
/**
 * GAP-026 / INT-006: the platform fee is computed in exactly one file.
 *
 * Four copies of the same rounding rule existed in `functions/src` and agreed only because someone
 * transcribed them carefully. The dangerous property was never arithmetic correctness -- each copy
 * was correct -- it was that a rate change had to be made in four places, and nothing enforced that
 * all four were found. A cross-path unit test catches drift after the fact; this stops the copy.
 *
 * What it enforces:
 *   1. The fee arithmetic appears only in `platformFee.ts`. Any other source file containing the
 *      half-up shape (`/ 10 + (... % 10 >= 5 ...)`) or a `/ 10_000` rounding construction fails.
 *      The `platformFee.ts` exemption is a literal allowlist of one, so the rule cannot be satisfied
 *      by moving the copy somewhere newer.
 *   2. `PLATFORM_FEE_RATE` is DERIVED, not a literal. It used to read `= 0.1` and be read by nothing
 *      but an error string and a test, so editing it changed no amount of money. A bare literal
 *      assignment is refused.
 *   3. The call sites that COMPUTE a fee still delegate: pricing, feeLedger, workerDeductedQuote and
 *      commission each reference the shared function. Their presence is the point -- if one stops
 *      calling it, the single-source claim is false even though this file's first rule still holds.
 *   4. `momoCollection.ts` must compute NO fee at all. D-2026-11-24-48 made the customer's charge
 *      labour + materials with no platform fee, so the collection path has no fee to delegate. It used
 *      to be a delegator; it is now asserted to be fee-FREE, which is a stronger claim than "delegates"
 *      and catches a silent return to adding a surcharge to what the resident is asked to pay.
 *
 * A source-text guard is weaker than the unit test beside it and is not offered as proof of
 * correctness. It exists because the unit test can only compare paths that already exist: the copy
 * this is meant to prevent is a new path nobody has written the comparison for yet.
 */
import fs from "node:fs";
import path from "node:path";

const SRC = "functions/src";
const OWNER = "platformFee.ts";

/** Files that must delegate rather than compute. */
const DELEGATORS = ["pricing.ts", "feeLedger.ts", "workerDeductedQuote.ts", "commission.ts"];

/**
 * Files that must contain NO fee computation whatsoever.
 *
 * `momoCollection` collects from the customer, and the approved policy charges the customer nothing
 * beyond labour + materials. A fee reference reappearing here is either dead code or the surcharge
 * coming back.
 */
const FEE_FREE = ["momoCollection.ts"];

/** Shapes that mean somebody wrote the rule out again. */
const COPY_PATTERNS = [
  { name: "half-up by tens", re: /\/\s*10\s*\)?\s*\+\s*\([^)]*%\s*10\s*>=\s*5/ },
  { name: "half-up by basis points", re: /\/\s*10_?000\s*\)?\s*\+\s*0?\.5/ },
  { name: "ten-percent literal division", re: /Math\.floor\(\s*[A-Za-z_$][\w$.]*\s*\/\s*10\s*\)/ },
  // The shape that escaped the first version of this guard: the same rounding written against a NAMED
  // constant instead of a literal. `cancellation.ts` had `Math.floor((amount * rateBps) / MAX_BPS + 0.5)`
  // -- a seventh copy -- and matching only numeric literals meant it was invisible.
  { name: "half-up against a named basis-point constant", re: /Math\.floor\(\s*\(?[^)]*\*\s*[A-Za-z_$][\w$.]*\s*\)?\s*\/\s*(?:MAX_BPS|[A-Z_]*BPS)\s*\+\s*0?\.5/ },
];

function stripComments(text) {
  // Remove /* */ and // so a doc comment explaining the rule is not itself flagged. Strings are
  // left alone: no legitimate string in this tree contains the arithmetic.
  return text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
}

export function checkSingleSource(tree) {
  const problems = [];

  for (const [file, raw] of Object.entries(tree)) {
    if (file === OWNER) continue;
    const code = stripComments(raw);
    for (const { name, re } of COPY_PATTERNS) {
      if (re.test(code)) {
        problems.push(
          `${file}: reimplements the platform fee (${name}). It belongs in ${OWNER}; a second copy is how four of them drifted apart.`,
        );
      }
    }
  }

  for (const file of FEE_FREE) {
    const raw = tree[file];
    if (raw === undefined) {
      problems.push(`${file}: expected to be fee-free, but the file is missing.`);
      continue;
    }
    const code = stripComments(raw);
    if (/\b(legacyPlatformFee|platformFeeFromBps|platformFeeFromRate|PLATFORM_FEE_BPS)\b/.test(code)) {
      problems.push(
        `${file}: references a platform fee, but under the approved policy the CUSTOMER pays none. ` +
          `The collection amount is labour + materials; a fee here is the retired surcharge coming back.`,
      );
    }
  }

  for (const file of DELEGATORS) {
    const raw = tree[file];
    if (raw === undefined) {
      problems.push(`${file}: expected to delegate to the shared fee, but the file is missing.`);
      continue;
    }
    const code = stripComments(raw);
    if (!/\b(legacyPlatformFee|platformFeeFromBps)\b/.test(code)) {
      problems.push(
        `${file}: no longer calls the shared fee function. Either it computes the fee itself (see above) or the fee path moved -- in both cases this guard's claim is out of date.`,
      );
    }
  }

  // D-2026-11-24-48: `pricing.ts` is the RETIRED customer-surcharge model and must stay unreachable.
  //
  // This is the rule that stops the single cheapest way to reintroduce the surcharge: import the old
  // module into a live path and call the function that already exists. `computeQuote` returns
  // `labour + materials + fee`, so one import over-charges every customer by the full fee while the
  // worker is still deducted -- the platform takes double. Four such imports were removed from
  // `index.ts` in this change; they were dead, so nothing had caught them.
  //
  // The allowed importer is the module's own test, which is how it stays covered without being live.
  for (const [file, raw] of Object.entries(tree)) {
    if (file === "pricing.ts" || file.endsWith(".test.mjs") || file.endsWith(".emulator.mjs")) continue;
    const code = stripComments(raw);
    if (/from\s+["']\.\/pricing["']/.test(code) || /from\s+["'][^"']*\/pricing\.js["']/.test(code)) {
      problems.push(
        `${file}: imports \`pricing.ts\`, the RETIRED customer-surcharge model. Its \`computeQuote\` adds ` +
          `the fee to the customer's total, which the approved policy forbids and which would charge the ` +
          `customer and the worker for the same job. Use \`workerDeductedQuote.ts\` / \`pricingSnapshot.ts\`.`,
      );
    }
  }

  const pricing = tree["pricing.ts"];
  if (pricing !== undefined) {
    const code = stripComments(pricing);
    const literal = code.match(/PLATFORM_FEE_RATE\s*=\s*(-?[\d.]+)\s*;/);
    if (literal) {
      problems.push(
        `pricing.ts: PLATFORM_FEE_RATE = ${literal[1]}; is a literal. It must be derived from the rate the calculator uses, or it is a number nobody charges.`,
      );
    }
    if (!/PLATFORM_FEE_RATE\s*=\s*PLATFORM_FEE_BPS\s*\/\s*10_?000/.test(code)) {
      problems.push("pricing.ts: PLATFORM_FEE_RATE must be derived as PLATFORM_FEE_BPS / 10_000.");
    }
  }

  return problems;
}

function main() {
  if (process.argv.includes("--selftest")) return selftest();
  const tree = {};
  for (const file of fs.readdirSync(SRC)) {
    if (file.endsWith(".ts")) tree[file] = fs.readFileSync(path.join(SRC, file), "utf8");
  }
  const problems = checkSingleSource(tree);
  if (problems.length) {
    console.error("Platform-fee single-source check FAILED:");
    for (const p of problems) console.error(`  - ${p}`);
    process.exit(1);
  }
  console.log(
    `Platform-fee single-source check passed: the arithmetic lives only in ${OWNER}, ` +
      `${DELEGATORS.length} live paths call it (${DELEGATORS.join(", ")}), and PLATFORM_FEE_RATE is derived rather than written.`,
  );
}

function selftest() {
  const clean = {
    "platformFee.ts": "export function legacyPlatformFee(l){ return Math.floor(l / 10) + (l % 10 >= 5 ? 1 : 0); }",
    "pricing.ts": 'import { legacyPlatformFee } from "./platformFee";\nexport const PLATFORM_FEE_BPS = 1000;\nexport const PLATFORM_FEE_RATE = PLATFORM_FEE_BPS / 10_000;\nconst f = legacyPlatformFee(x);',
    "feeLedger.ts": 'import { legacyPlatformFee } from "./platformFee";\nconst e = legacyPlatformFee(x);',
    "momoCollection.ts": 'const expectedTotal = labor + materials;',
    "workerDeductedQuote.ts": 'import { legacyPlatformFee } from "./platformFee";\nconst e = legacyPlatformFee(x);',
    "commission.ts": 'import { platformFeeFromBps } from "./platformFee";\nconst e = platformFeeFromBps(x, bps);',
  };
  const cases = [
    ["a clean tree passes", clean, 0],
    ["a fifth copy in a new file is refused", { ...clean, "refunds.ts": "const fee = Math.floor(l / 10) + (l % 10 >= 5 ? 1 : 0);" }, 1],
    ["the named-constant form is a copy too", { ...clean, "cancellation.ts": "const f = (a, r) => Math.floor((a * r) / MAX_BPS + 0.5);" }, 1],
    ["a comment describing the rule is not a copy", { ...clean, "notes.ts": "// was Math.floor(l / 10) + (l % 10 >= 5 ? 1 : 0)\n/* and Math.floor(x * bps / 10_000 + 0.5) */" }, 0],
    ["a delegator that stops delegating is refused", { ...clean, "feeLedger.ts": "const e = computeItSomehow(x);" }, 1],
    ["a literal PLATFORM_FEE_RATE is refused", { ...clean, "pricing.ts": clean["pricing.ts"] + "\nPLATFORM_FEE_RATE = 0.1;" }, 1],
    ["a missing delegator is refused", (() => { const t = { ...clean }; delete t["feeLedger.ts"]; return t; })(), 1],
    // D-2026-11-24-48. The customer pays no fee, so a fee reference reappearing on the collection path
    // is the retired surcharge returning. Asserted so the rule cannot be quietly deleted.
    ["a fee reappearing on the customer collection path is refused", { ...clean, "momoCollection.ts": 'import { legacyPlatformFee } from "./platformFee";\nconst expectedTotal = labor + materials + legacyPlatformFee(labor);' }, 1],
    ["a missing fee-free file is refused", (() => { const t = { ...clean }; delete t["momoCollection.ts"]; return t; })(), 1],
    // The retired surcharge model coming back through an import is the cheapest way to undo
    // D-2026-11-24-48, and it would be invisible: the module is tested, so its tests would still pass.
    ["a live path importing the retired surcharge model is refused", { ...clean, "index.ts": 'import { computeQuote } from "./pricing";\nconst q = computeQuote(l, m);' }, 1],
    ["a test importing the retired model is allowed (it is how the module stays covered)", { ...clean, "pricing.test.mjs": 'import { computeQuote } from "../lib/pricing.js";' }, 0],
  ];
  let failures = 0;
  for (const [name, tree, expected] of cases) {
    const got = checkSingleSource(tree).length;
    const ok = expected === 0 ? got === 0 : got > 0;
    console.log(`${ok ? "ok" : "not ok"} - ${name}${ok ? "" : ` (expected ${expected === 0 ? "no problems" : "a problem"}, got ${got})`}`);
    if (!ok) failures++;
  }
  if (failures) {
    console.error(`\nsingle-source selftest: ${failures} case(s) failed`);
    process.exit(1);
  }
  console.log(`\nsingle-source selftest: ${cases.length}/${cases.length} cases pass`);
}

main();
