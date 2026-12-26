#!/usr/bin/env node
// INT-010: a consent receipt must be tied to the WORDING that was accepted, not to a version label.
//
// The failure this guards is narrow, quiet and legal rather than functional: a version string is a
// claim the publisher makes about their own document and nothing checks it. Correct a typo or clarify a
// clause under the same version and every acceptance already on file silently becomes an acceptance of
// text the person never saw, with a version that still matches so no runtime check can tell.
//
// `compliance.ts` now pins a SHA-256 per published version and refuses to record consent for a version
// that has none. The guard here protects the two ways that mechanism can be turned back into decoration:
//
//   1. The map key becomes COMPUTED (`[CONSENT_VERSION]: ...`). Bumping the constant then re-keys the map
//      in the same move, so the new version "has" a hash without anyone pinning its text. The first
//      draft of this code did exactly that, and a test written against it could not fail -- probing by
//      bumping CONSENT_VERSION stayed green. That is the incident this check exists to prevent recurring.
//   2. The current version is absent from the map, or its digest is not lower-case SHA-256 hex.
//
// Run: node scripts/check_consent_content_hash.mjs

import { readFileSync } from "node:fs";

const COMPLIANCE = "functions/src/compliance.ts";

const failures = [];
const check = (condition, message) => {
  if (!condition) failures.push(message);
};

export function checkConsentContentHash(source) {
  const problems = [];

  const versionMatch = source.match(/export const CONSENT_VERSION = "([^"]+)";/);
  if (!versionMatch) return ["compliance.ts has no CONSENT_VERSION literal"];
  const currentVersion = versionMatch[1];

  const mapMatch = source.match(/CONSENT_CONTENT_HASHES[^=]*=\s*\{([\s\S]*?)\n\};/);
  if (!mapMatch) return ["compliance.ts has no CONSENT_CONTENT_HASHES map"];

  // Strip comments BEFORE scanning. The map's own doc comment explains the computed-key hazard and
  // quotes the bad form, so matching the raw source fails the live tree on its own explanation -- a
  // guard that cannot tell code from prose about code. (This bit me on the first run.)
  const body = mapMatch[1]
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .split("\n")
    .map((line) => line.replace(/\/\/.*$/, ""))
    .join("\n");

  // (1) Computed keys make the guard unfireable.
  if (/\[\s*CONSENT_VERSION\s*\]/.test(body)) {
    problems.push(
      "CONSENT_CONTENT_HASHES uses a COMPUTED key [CONSENT_VERSION]: bumping the version re-keys the map " +
        "in the same move, so a new version appears pinned without its text ever being pinned. Use a literal " +
        "dated key typed by hand alongside the text it vouches for."
    );
  }

  // (2) Every entry well-formed, and the current version present.
  const entries = [...body.matchAll(/"(\d{4}-\d{2}-\d{2})"\s*:\s*"([^"]*)"/g)].map((m) => ({
    version: m[1],
    digest: m[2],
  }));
  if (entries.length === 0) problems.push("CONSENT_CONTENT_HASHES declares no literal dated digest");

  for (const { version, digest } of entries) {
    if (!/^[0-9a-f]{64}$/.test(digest)) {
      problems.push(`the digest for ${version} is not a lower-case 64-character SHA-256 hex string`);
    }
  }
  if (!entries.some((e) => e.version === currentVersion)) {
    problems.push(
      `the CURRENT policy version (${currentVersion}) has no published content hash, so ` +
        `buildConsentRecord refuses every acceptance and nobody can consent at all`
    );
  }

  return problems;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  // Self-test first: a guard that cannot fire is worse than none.
  const faithful = readFileSync(COMPLIANCE, "utf8");
  check(checkConsentContentHash(faithful).length === 0, `the live tree already fails this check: ${checkConsentContentHash(faithful).join("; ")}`);

  // Mutations are derived from the LIVE text by pattern, never from a hardcoded digest prefix: a
  // publisher legitimately re-pinning the digest must not break the selftest (it did, on the first run,
  // because the mutation matched a literal "6f1d..." that no longer existed).
  const computedKey = faithful.replace(/"(\d{4}-\d{2}-\d{2})": "/, '[CONSENT_VERSION]: "');
  check(
    checkConsentContentHash(computedKey).some((p) => p.includes("COMPUTED key")),
    "a computed key was not refused -- bumping CONSENT_VERSION would silently re-pin the map"
  );

  const missing = faithful.replace(/^[ \t]*"\d{4}-\d{2}-\d{2}": "[0-9a-f]{64}",$/m, "");
  check(
    checkConsentContentHash(missing).some((p) => p.includes("CURRENT policy version")),
    "a missing digest for the current version was not refused"
  );

  const malformed = faithful.replace(/("\d{4}-\d{2}-\d{2}": ")[0-9a-f]{64}"/, '$1NOTAHASH"');
  check(
    checkConsentContentHash(malformed).some((p) => p.includes("SHA-256")),
    "a malformed digest was not refused"
  );

  if (failures.length > 0) {
    for (const failure of failures) console.error(`check_consent_content_hash: ${failure}`);
    process.exit(1);
  }
  console.log(
    "check_consent_content_hash: OK (consent receipts are bound to the wording that was accepted; " +
      "literal dated keys; 4/4 selftest cases)"
  );
}
