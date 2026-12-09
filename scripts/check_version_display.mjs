#!/usr/bin/env node
/**
 * T47 / OBS-005: the version the app displays must be the version the build produced.
 *
 * ## What this found
 *
 * The account drawer footer read:
 *
 *     "Skills Exchange App v2.4.0 • Hyperlocal Network"
 *
 * a hardcoded literal. `version.properties` -- described in its own header as "the single source of
 * truth for the shipped version" -- declares `VERSION_CODE=1` / `VERSION_NAME=1.0.0`, and
 * `app/build.gradle.kts` reads it. So the app displayed a version it has never been built as.
 *
 * The consequence is not cosmetic. Support conversations and bug reports are anchored to a version
 * string; the owner's screenshot `02-settings-list.jpg` is now permanent evidence of "v2.4.0", a
 * build that does not exist. Provenance of any future screenshot becomes ambiguous.
 *
 * The footer now interpolates `BuildConfig.VERSION_NAME`, which Gradle generates from
 * `version.properties`. This guard stops a literal coming back, and equally stops the reverse
 * mistake -- reading a version property that does not exist.
 *
 * Usage: node scripts/check_version_display.mjs [--selftest]
 */
import fs from "node:fs";
import path from "node:path";

const UI_ROOT = "app/src/main/java/com/example/ui";
const VERSION_FILE = "version.properties";

/**
 * A semver-looking literal inside a user-facing string.
 *
 * Deliberately narrow: it requires a `v` prefix or a three-part numeric version, so ordinary numbers
 * ("8.dp", "0.65f", "48") and durations do not match. Comments are stripped by the caller.
 */
const LITERAL_VERSION = /\bv?\d+\.\d+\.\d+\b/;

/**
 * A string literal (single- or double-quoted) inside the source.
 *
 * @param {string} source
 * @returns {Array<{index: number, text: string}>}
 */
function stringLiterals(source) {
  const out = [];
  const re = /"(?:\\.|[^"\\])*"/g;
  let m;
  while ((m = re.exec(source)) !== null) {
    out.push({ index: m.index, text: m[0] });
  }
  return out;
}

/**
 * @param {{path: string, source: string}} file
 * @param {Set<string>} versionNames declared VERSION_* keys in version.properties
 * @returns {string[]} problems
 */
export function audit(file, versionNames) {
  const problems = [];
  const code = file.source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\/\/[^\n]*/g, "");

  for (const { index, text } of stringLiterals(code)) {
    // BuildConfig interpolation is the fix, not a finding.
    if (text.includes("BuildConfig.")) continue;
    if (LITERAL_VERSION.test(text)) {
      const line = code.slice(0, index).split("\n").length;
      problems.push(
        `${file.path}:${line}: user-facing string ${text.trim()} contains a literal version — ` +
          `use BuildConfig.VERSION_NAME`
      );
    }
  }

  // The reverse mistake: naming a BuildConfig version field that version.properties does not declare.
  const refs = code.match(/BuildConfig\.(VERSION_[A-Z_]+)/g) ?? [];
  for (const ref of refs) {
    const key = ref.replace("BuildConfig.", "");
    if (!versionNames.has(key)) {
      problems.push(
        `${file.path}: reads BuildConfig.${key}, which ${VERSION_FILE} does not declare`
      );
    }
  }

  return problems;
}

/** Parse `KEY=value` lines from version.properties. */
function readVersionNames(root) {
  const p = path.join(root, VERSION_FILE);
  if (!fs.existsSync(p)) return new Set();
  const names = new Set();
  for (const line of fs.readFileSync(p, "utf8").split("\n")) {
    const m = /^\s*(VERSION_[A-Z_]+)\s*=/.exec(line);
    if (m) names.add(m[1]);
  }
  return names;
}

// ---------------------------------------------------------------- selftest

function selftest() {
  const fails = [];
  const eq = (label, got, want) => {
    if (got !== want) fails.push(`${label}: got ${got}, want ${want}`);
  };
  const F = "app/src/main/java/com/example/ui/A.kt";
  const names = new Set(["VERSION_CODE", "VERSION_NAME"]);

  eq(
    "a hardcoded version in a label is caught",
    audit(
      { path: F, source: 'Text("Skills Exchange App v2.4.0 • Hyperlocal Network")' },
      names
    ).length,
    1
  );

  eq(
    "interpolating BuildConfig is the fix",
    audit(
      { path: F, source: 'Text("App v${BuildConfig.VERSION_NAME} • Network")' },
      names
    ).length,
    0
  );

  eq(
    "a comment naming a version is not a label",
    audit(
      { path: F, source: '// the footer said "v2.4.0" before this fix\nText("ok")' },
      names
    ).length,
    0
  );

  eq(
    "dimensions and floats are not versions",
    audit(
      { path: F, source: 'Text("x", fontSize = 12.sp, modifier = Modifier.padding(8.dp))' },
      names
    ).length,
    0
  );

  eq(
    "reading a version field the properties file does not declare is caught",
    audit({ path: F, source: 'Text(BuildConfig.VERSION_HASH)' }, names).length,
    1
  );

  eq(
    "reading a declared field is fine",
    audit({ path: F, source: "Text(BuildConfig.VERSION_CODE.toString())" }, names).length,
    0
  );

  if (fails.length) {
    for (const f of fails) console.error("  FAIL " + f);
    console.error(`check_version_display --selftest: ${fails.length} failed`);
    process.exit(1);
  }
  console.log(
    "check_version_display --selftest: OK (literal caught, BuildConfig allowed, comment immunity, " +
      "dimensions ignored, undeclared field caught, declared field allowed)"
  );
}

// ---------------------------------------------------------------- main

if (process.argv.includes("--selftest")) {
  selftest();
} else {
  const ROOT = process.cwd();
  if (!fs.existsSync(UI_ROOT)) {
    console.error(`check_version_display: ${UI_ROOT} is missing`);
    process.exit(1);
  }
  const versionNames = readVersionNames(ROOT);
  if (versionNames.size === 0) {
    console.error(`check_version_display: ${VERSION_FILE} declares no VERSION_* keys`);
    process.exit(1);
  }

  const files = [];
  (function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = `${dir}/${entry.name}`;
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile() && full.endsWith(".kt")) {
        files.push({ path: full, source: fs.readFileSync(full, "utf8") });
      }
    }
  })(UI_ROOT);

  const problems = files.flatMap((f) => audit(f, versionNames));
  if (problems.length > 0) {
    for (const p of problems) console.error(`  ${p}`);
    console.error(
      `\ncheck_version_display: ${problems.length} version display problem(s) — ` +
        `the UI must show the version the build produced`
    );
    process.exit(1);
  }
  console.log(
    `check_version_display: OK (no literal versions across ${files.length} UI files; ` +
      `BuildConfig fields match ${VERSION_FILE}: ${[...versionNames].join(", ")})`
  );
}
