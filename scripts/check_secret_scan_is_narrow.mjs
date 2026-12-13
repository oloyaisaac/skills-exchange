#!/usr/bin/env node
/**
 * REM-011: the secret scan must be narrow in what it excuses and wide in what it reads.
 *
 * ## The two defects this exists to stop recurring
 *
 * 1. **A file-level exemption excuses everything typed into the file later.** `secret_scan.mjs`
 *    allow-listed `google-services.json` as a whole, on sound reasoning -- its Firebase API key is a
 *    client identifier compiled into every APK, not a server credential. But the unit was wrong: it
 *    exempted the FILE, so a real `atsk_` credential appended to it produced "Secret scan passed".
 *    Demonstrated by doing exactly that.
 *
 * 2. **A minimum-length pattern misses a PARTIAL key.** `atsk_[A-Za-z0-9]{32,}` matches a full key
 *    and nothing else, so a report quoting the first four and last four characters of a real key --
 *    `atsk_` followed by the first and last four characters of the key -- was invisible. A partial key is not usable, but it identifies which
 *    credential leaked, and a review report is precisely where a value gets copied out of.
 *
 * ## What this guard does
 *
 * It RUNS the scanner. A guard that only reads its source would pass on a scanner that had been
 * neutered, so this writes probe files into the tree, runs the real scan, and checks what it says:
 *
 *   - a synthetic full credential in an ordinary file IS reported;
 *   - a synthetic PARTIAL credential in a markdown file IS reported;
 *   - a synthetic credential inside `google-services.json` IS reported (the file-level exemption is
 *     gone);
 *   - the legitimate client key from the tracked config is NOT reported (or CI would be red on a
 *     correct tree);
 *   - the elided provider name `atsk_…` is NOT reported (naming the provider is not leaking a key).
 *
 * Usage: node scripts/check_secret_scan_is_narrow.mjs [--selftest]
 */

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PROBE = "SECRET_SCAN_PROBE_TMP";

function runScan() {
  try {
    const out = execFileSync(process.execPath, [join(ROOT, "scripts", "secret_scan.mjs")], {
      cwd: ROOT,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
    return { passed: true, output: out };
  } catch (error) {
    return { passed: false, output: `${error.stdout || ""}${error.stderr || ""}` };
  }
}

/** A syntactically valid but fake Africa's Talking key. Never a real credential. */
const FAKE_FULL_KEY = `atsk_${"probe".repeat(7).slice(0, 34)}`;

/** A PARTIAL key: the shape a careless report quotes. Built at runtime so this file does not itself
 *  contain a matchable fragment -- which is the same rule the guard enforces on documents. */
const FAKE_PARTIAL_KEY = `atsk_${"probe".repeat(2).slice(0, 12)}`;

function withProbeFile(name, contents, fn) {
  const file = join(ROOT, name);
  try {
    writeFileSync(file, contents);
    return fn(file);
  } finally {
    if (existsSync(file)) unlinkSync(file);
  }
}

function main() {
  const selftest = process.argv.includes("--selftest");
  const failures = [];

  // 1. A full credential in an ordinary source file must be reported.
  withProbeFile(`${PROBE}.js`, `const k = "${FAKE_FULL_KEY}";\n`, () => {
    const result = runScan();
    if (result.passed) failures.push("a synthetic full credential in a .js file was NOT reported");
    else if (!result.output.includes(PROBE)) failures.push("the scan failed but did not name the probe file");
  });

  // 2. A PARTIAL credential must be reported. This is the one the old pattern missed.
  withProbeFile(`${PROBE}.md`, `the key was ${FAKE_PARTIAL_KEY}\n`, () => {
    const result = runScan();
    if (result.passed) failures.push("a synthetic PARTIAL credential in a .md file was NOT reported");
  });

  // 3. The elided provider name must NOT be reported.
  withProbeFile(`${PROBE}.md`, `the atsk_... key is elided in this report\n`, () => {
    const result = runScan();
    if (!result.passed) failures.push(`an elided provider name was reported as a credential: ${result.output.slice(0, 200)}`);
  });

  // 4. A credential smuggled into the allow-listed config must be reported.
  const configPath = join(ROOT, "app", "google-services.json");
  if (existsSync(configPath)) {
    const original = readFileSync(configPath, "utf8");
    try {
      const config = JSON.parse(original);
      config.__probe = FAKE_FULL_KEY;
      writeFileSync(configPath, JSON.stringify(config, null, 2));
      const result = runScan();
      if (result.passed) {
        failures.push(
          "a credential appended to app/google-services.json was NOT reported -- the exemption is " +
            "file-scoped again, which is the defect this guard exists for"
        );
      }
    } finally {
      writeFileSync(configPath, original);
    }
  }

  // 5. The tree must be clean with the real config in place.
  const clean = runScan();
  if (!clean.passed) {
    failures.push(`the real tree does not pass the scan: ${clean.output.slice(0, 300)}`);
  }

  // 6. The client key must be exempt BY VALUE, not by file.
  const source = readFileSync(join(ROOT, "scripts", "secret_scan.mjs"), "utf8");
  if (/ALLOW_FILE\s*=.*google-services\.json/.test(source)) {
    failures.push("google-services.json is back in ALLOW_FILE, so anything typed into it is exempt");
  }
  if (!/allowedTokenValues/.test(source)) {
    failures.push("the scan no longer derives its exemptions from the tracked config's values");
  }

  if (selftest) {
    // The probe itself must match the pattern it is testing, or the test proves nothing.
    if (!/^atsk_[A-Za-z0-9]{32,}$/.test(FAKE_FULL_KEY)) {
      failures.push("selftest: FAKE_FULL_KEY does not match the full-key pattern, so case 1 is vacuous");
    }
  }

  if (failures.length > 0) {
    console.error(`check_secret_scan_is_narrow: ${selftest ? "SELFTEST FAILED" : "FAILED"}`);
    for (const f of failures) console.error(`  - ${f}`);
    process.exit(1);
  }
  console.log("check_secret_scan_is_narrow: OK (full, partial and injected credentials are all reported; the client key and elided names are not)");
}

main();
