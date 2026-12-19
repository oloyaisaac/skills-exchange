#!/usr/bin/env node
/**
 * R13: when the location is unknown, say so — never substitute a place.
 *
 * A GPS fix and a place name are two different facts, and this app conflated them three times over:
 *
 *  1. `resolveNeighborhoodName` returned the literal "Sunnyside District" when the geocoder was
 *     absent, returned nothing, or threw. That string is indistinguishable from a real district to
 *     every caller, so it became the user's district and the district on their posted job.
 *  2. `AuthModal` wrote the literal "Sunnyside" into the signup district field whenever a GPS read
 *     failed, so an account could be created in a neighbourhood nobody chose.
 *  3. Both failures are silent: the user sees a normal-looking district, not an error.
 *
 * The rule these encode is R10-P2-05's, applied to the *name* rather than the coordinates: an
 * unknown must stay unknown. The coordinates can still be used — they may well be correct — but the
 * district must be something the user picked or something the geocoder actually resolved.
 *
 * Usage: node scripts/check_location_fabrication.mjs [--selftest]
 */
import fs from "node:fs";

const HELPER = "app/src/main/java/com/example/util/LocationHelper.kt";
const AUTH = "app/src/main/java/com/example/ui/components/AuthModal.kt";

/** Fake neighbourhoods that appear as fallbacks. Not "districts the app knows". */
const FABRICATED = ["Sunnyside District", "Sunnyside"];

/**
 * T5: every invented place name found in the tree, checked repo-wide.
 *
 * The original guard only looked inside two files, because that is where the fallbacks lived. A
 * sweep for the geography work found the same six names in eight more places -- a location picker,
 * a signup picker, an onboarding picker, a Google Maps search default, a demo notification, a
 * currency hint, and seventeen seeded provider/job rows that every user's device receives on first
 * launch. None of them were reachable by a guard that only read two files.
 *
 * These are not "districts the app knows". They are places in a country the product does not serve.
 */
const INVENTED_PLACES = [
  "Sunnyside",
  "Maplewood",
  "Oakridge",
  "Riverdale",
  "Greenfield South",
  "Downtown Core"
];

/** Remove line and block comments so prose is never read as code. */
function stripComments(source) {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
}

/**
 * @param {string} helper LocationHelper.kt
 * @param {string} auth AuthModal.kt
 * @returns {string[]} problems
 */
export function audit(helper, auth) {
  const problems = [];

  // The geocoder must be able to say "I don't know".
  const resolver = /fun resolveNeighborhoodName\([^)]*\)\s*:\s*([A-Za-z?]+)/.exec(helper);
  if (resolver !== null && !resolver[1].endsWith("?")) {
    problems.push(
      "resolveNeighborhoodName cannot report an unknown place: it returns a non-null name, so any " +
        "fallback it uses becomes indistinguishable from a real district"
    );
  }

  // And it must not answer with a place it never found. Look only inside the function body, with
  // comments removed first: the fix *documents* the name it no longer returns, and a guard that
  // reads its own explanation as a regression would make fixing this impossible.
  const start = helper.indexOf("fun resolveNeighborhoodName");
  if (start !== -1) {
    const body = stripComments(helper.slice(start, start + 2400));
    for (const name of FABRICATED) {
      if (body.includes(`"${name}"`)) {
        problems.push(`the resolver answers "${name}" instead of reporting that it does not know`);
      }
    }
  }

  // A failed read must not write a district either.
  for (const name of FABRICATED) {
    const assign = new RegExp(`selectedDistrict\\s*=\\s*"${name}"`, "g");
    const hits = auth.match(assign);
    if (hits !== null) {
      problems.push(
        `a failed GPS read writes "${name}" into the signup district field, so the account is ` +
          "registered somewhere nobody chose"
      );
    }
  }

  // A nullable name must not be force-unwrapped into a non-null district field.
  if (/selectedDistrict\s*=\s*locResult\.neighborhoodName\b/.test(auth)) {
    problems.push("the signup form assigns the nullable place name directly to the district field");
  }

  return problems;
}

/**
 * T5: scan the whole main source set for invented place names.
 *
 * Comments are stripped first so that the fix's own explanation ("this used to say Sunnyside") does
 * not read as a regression -- otherwise documenting the fix would be impossible.
 *
 * @param {Array<{path: string, source: string}>} files
 * @returns {string[]} problems
 */
  export function auditRepo(files) {
    const problems = [];
    for (const { path, source } of files) {
      const code = stripComments(source);
      for (const name of INVENTED_PLACES) {
        // A word-boundary match, not `includes("\"name")`.
        //
        // The first version of this function required the opening quote to sit immediately before
        // the name, so it only caught strings that *began* with the place ("Sunnyside District")
        // and silently passed every occurrence embedded in a sentence -- which is exactly how the
        // eight real ones were written (`"Hardware & Plumbing suppliers in Sunnyside"`,
        // `"Plumbing repair request in Sunnyside with UGX 150,000 budget in Escrow."`). A guard
        // that misses the realistic spelling is worse than no guard, because it reports OK.
        const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const re = new RegExp(`\\b${escaped}\\b`, "i");
        if (re.test(code)) {
          problems.push(`${path}: contains the invented place name "${name}"`);
        }
      }
    }
    return problems;
  }

/** @param {{path: string, source: string}[]} files */
export function auditRepoForCli(files) {
  return auditRepo(files);
}

// ---------------------------------------------------------------- selftest

function selftest() {
  const fails = [];
  const eq = (label, got, want) => {
    if (got !== want) fails.push(`${label}: expected ${want}, got ${got}`);
  };

  const fixedHelper = `
    fun resolveNeighborhoodName(context: Context, lat: Double, lng: Double): String? {
        return try { null } catch (e: Exception) { null }
    }
  `;
  const fixedAuth = `
    onLocationReceived = { locResult ->
        locResult.neighborhoodName?.let { selectedDistrict = it }
    },
    onError = { /* a failed read is not a place */ }
  `;
  eq("the fix passes", audit(fixedHelper, fixedAuth).length, 0);

  const nonNullReturn = `fun resolveNeighborhoodName(context: Context, lat: Double, lng: Double): String { }`;
  eq(
    "a non-null return type is caught",
    audit(nonNullReturn, fixedAuth).some((p) => p.includes("cannot report an unknown place")),
    true
  );

  const fabricated = `
    fun resolveNeighborhoodName(context: Context, lat: Double, lng: Double): String? {
        return try { Geocoder(context) } catch (e: Exception) { "Sunnyside District" }
    }
  `;
  eq(
    "a fabricated geocoder answer is caught",
    audit(fabricated, fixedAuth).some((p) => p.includes("instead of reporting")),
    true
  );

  const authFallback = `
    onError = {
        selectedDistrict = "Sunnyside"
    }
  `;
  eq(
    "a fabricated signup fallback is caught",
    audit(fixedHelper, authFallback).some((p) => p.includes("registered somewhere nobody chose")),
    true
  );

  const unsafeAssign = `onLocationReceived = { selectedDistrict = locResult.neighborhoodName }`;
  eq(
    "an unsafe nullable assignment is caught",
    audit(fixedHelper, unsafeAssign).some((p) => p.includes("assigns the nullable place name")),
    true
  );

    // T5: the repo-wide scan must catch a name embedded mid-sentence, not only at the start of a
    // literal. The first version of auditRepo required the quote to sit immediately before the
    // name, which let every realistic occurrence through while still reporting OK.
    eq(
      "an invented name embedded mid-literal is caught",
      auditRepo([{ path: "X.kt", source: 'val q = "Hardware & Plumbing suppliers in Sunnyside"' }]).length,
      1
    );
    eq(
      "a literal that merely starts with the name is caught",
      auditRepo([{ path: "X.kt", source: 'val d = "Sunnyside District"' }]).length,
      1
    );
    eq(
      "a single-quoted occurrence is caught",
      auditRepo([{ path: "X.kt", source: "val d = 'in Maplewood East'" }]).length,
      1
    );
    eq(
      "a mention inside a comment is not a regression",
      auditRepo([{ path: "X.kt", source: '// this used to answer "Sunnyside District"' }]).length,
      0
    );
    eq(
      "a real Ugandan district is not flagged",
      auditRepo([{ path: "X.kt", source: 'val d = "Nakawa Division"' }]).length,
      0
    );

    if (fails.length) {
      for (const f of fails) console.error("  FAIL " + f);
      console.error(`check_location_fabrication --selftest: ${fails.length} failed`);
      process.exit(1);
    }
    console.log(
      "check_location_fabrication --selftest: OK (fix, non-null return, fabricated resolver, " +
        "signup fallback, unsafe assign, repo-wide invented-place scan)"
    );
}

// ---------------------------------------------------------------- main

if (process.argv.includes("--selftest")) {
  selftest();
} else {
  for (const path of [HELPER, AUTH]) {
    if (!fs.existsSync(path)) {
      console.error(`check_location_fabrication: ${path} is missing`);
      process.exit(1);
    }
  }
    const problems = audit(fs.readFileSync(HELPER, "utf8"), fs.readFileSync(AUTH, "utf8"));

    // T5: the same invented names were also hardcoded into eight other files -- pickers, a Maps
    // search default, a demo notification, a currency hint and the seeded provider/job rows that
    // every device receives on first launch. Scan the whole main source set, not two files.
    const ROOT = "app/src/main/java";
    const files = [];
    (function walk(dir) {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = `${dir}/${entry.name}`;
        if (entry.isDirectory()) walk(full);
        else if (entry.isFile() && full.endsWith(".kt")) {
          files.push({ path: full, source: fs.readFileSync(full, "utf8") });
        }
      }
    })(ROOT);
    problems.push(...auditRepo(files));

    if (problems.length > 0) {
    for (const p of problems) console.error(`  ${p}`);
    console.error(`\ncheck_location_fabrication: ${problems.length} problem(s) with unknown locations`);
    process.exit(1);
  }
    console.log(
      `check_location_fabrication: OK (an unknown location is reported, never invented; ` +
        `${files.length} source files scanned for invented place names)`
    );
}
