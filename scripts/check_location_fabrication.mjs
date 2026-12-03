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

  if (fails.length) {
    for (const f of fails) console.error("  FAIL " + f);
    console.error(`check_location_fabrication --selftest: ${fails.length} failed`);
    process.exit(1);
  }
  console.log(
    "check_location_fabrication --selftest: OK (fix, non-null return, fabricated resolver, signup fallback, unsafe assign)"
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
  if (problems.length > 0) {
    for (const p of problems) console.error(`  ${p}`);
    console.error(`\ncheck_location_fabrication: ${problems.length} problem(s) with unknown locations`);
    process.exit(1);
  }
  console.log("check_location_fabrication: OK (an unknown location is reported, never invented)");
}
