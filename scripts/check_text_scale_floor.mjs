#!/usr/bin/env node
/**
 * R30: no text smaller than the app's own floor.
 *
 * Area 30 recorded "`5.sp` usage went 99 -> 118, a cross-cutting regression no single area owned".
 * That number was wrong in both directions, and it is worth saying how, because the wrong number
 * hid the real one:
 *
 *   - It was produced by `grep -c '5\.sp'`, which matches `0.5.sp` (letter spacing) and `15.sp`
 *     (line height) as well as 5.5sp. There were **zero** true `fontSize = 5.sp` declarations.
 *   - The real defect was in the small sizes the pattern could not see: 42 declarations at 8sp,
 *     8.5sp, 9sp and 9.5sp — with `GPS LIVE` at 8sp and `VERIFIED RESIDENT` at 8.5sp.
 *
 * The floor is 10sp, chosen to sit just under the theme's own `labelSmall` (11sp) rather than
 * invented: these are labels and badges, so they are allowed one step below the smallest named
 * Material token, and not two. Text scales with the user's font-size setting (`sp`, not `dp`), so a
 * 9sp label does become readable at 200% — but it is the size that has to survive being *read at
 * all* on a cheap phone in daylight, which is where this app is used.
 *
 * This guard reads declarations, not computed styles. It cannot see a size that arrives through a
 * theme token, and it does not try to.
 *
 * Usage: node scripts/check_text_scale_floor.mjs [--selftest]
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = "app/src/main/java";
const FLOOR = 10;
const DECLARATION = /fontSize\s*=\s*([0-9]+(?:\.[0-9]+)?)\.sp\b/g;

/** Remove line and block comments so prose is never read as code. */
function stripComments(source) {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
}

/**
 * @param {Map<string, string>} files relative path -> source
 * @param {(dir: string) => string[]} list Kotlin files directly in a directory
 * @returns {string[]} problems
 */
export function audit(files) {
  const problems = [];
  for (const [file, raw] of files) {
    const source = stripComments(raw);
    for (const match of source.matchAll(DECLARATION)) {
      const size = Number(match[1]);
      if (size < FLOOR) {
        problems.push(`${file}: fontSize = ${match[1]}.sp is below the ${FLOOR}sp floor`);
      }
    }
  }
  return problems;
}

function walk(dir, out = []) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (entry.name.endsWith(".kt")) out.push(full);
  }
  return out;
}

// ---------------------------------------------------------------- selftest

function selftest() {
  const fails = [];
  const eq = (label, got, want) => {
    if (got !== want) fails.push(`${label}: expected ${want}, got ${got}`);
  };

  eq(
    "the fix passes",
    audit(new Map([["A.kt", "Text(\"x\", fontSize = 10.sp)"], ["B.kt", "fontSize = 11.sp"]])).length,
    0
  );

  eq(
    "an 8sp badge is caught",
    audit(new Map([["A.kt", "Text(\"GPS LIVE\", fontSize = 8.sp)"]]))
      .some((p) => p.includes("8.sp")),
    true
  );

  eq(
    "a 9.5sp label is caught",
    audit(new Map([["A.kt", "fontSize = 9.5.sp"]]))
      .some((p) => p.includes("9.5.sp")),
    true
  );

  // The metric that was wrong: letter spacing and line height are not text sizes.
  eq(
    "letterSpacing 0.5.sp is not a violation",
    audit(new Map([["A.kt", "letterSpacing = 0.5.sp, fontSize = 12.sp"]])).length,
    0
  );
  eq(
    "lineHeight 9.sp is not a violation",
    audit(new Map([["A.kt", "lineHeight = 9.sp, fontSize = 12.sp"]])).length,
    0
  );

  // A comment describing a bad size must not fail the guard.
  eq(
    "a size named in a comment is ignored",
    audit(new Map([["A.kt", "// used to be fontSize = 8.sp\nfontSize = 11.sp"]])).length,
    0
  );

  // 10.0 is the floor itself, so exactly at the boundary must pass.
  eq("the floor is inclusive", audit(new Map([["A.kt", "fontSize = 10.0.sp"]])).length, 0);

  if (fails.length) {
    for (const f of fails) console.error("  FAIL " + f);
    console.error(`check_text_scale_floor --selftest: ${fails.length} failed`);
    process.exit(1);
  }
  console.log(
    "check_text_scale_floor --selftest: OK (fix, 8sp, 9.5sp, letterSpacing, lineHeight, comment, boundary)"
  );
}

// ---------------------------------------------------------------- main

if (process.argv.includes("--selftest")) {
  selftest();
} else {
  const files = new Map();
  for (const file of walk(ROOT)) files.set(file, fs.readFileSync(file, "utf8"));
  if (files.size === 0) {
    console.error(`check_text_scale_floor: no Kotlin sources under ${ROOT}`);
    process.exit(1);
  }
  const problems = audit(files);
  if (problems.length > 0) {
    for (const p of problems) console.error(`  ${p}`);
    console.error(
      `\ncheck_text_scale_floor: ${problems.length} text size(s) below the ${FLOOR}sp floor`
    );
    process.exit(1);
  }
  console.log(`check_text_scale_floor: OK (no text below ${FLOOR}sp across ${files.size} files)`);
}
