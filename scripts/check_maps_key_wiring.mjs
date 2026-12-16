#!/usr/bin/env node
/**
 * REM-053: the Maps key must be resolved, not hardcoded, and the release must refuse without one.
 *
 * ## The defect this pins down
 *
 * `app/build.gradle.kts` used to contain:
 *
 *     // To enable Maps: add MAPS_API_KEY=<your_key> to .env (never commit a real key).
 *     manifestPlaceholders["MAPS_API_KEY"] = "DEFAULT_MAPS_API_KEY"
 *
 * Three lines of comment describing a `.env` read, and then an assignment that read nothing. The
 * comment was true of an earlier design and became a lie the moment the assignment was simplified,
 * and nothing caught it because `MapsApiKeyGuard` on the client does the right thing with a
 * placeholder: it renders a fallback card. So the app worked, the tests passed, and a provisioned key
 * in `.env` was **silently ignored** — the map would have been a fallback card forever, in production,
 * with every check green.
 *
 * That is the shape worth guarding: correct-looking configuration that cannot be distinguished from
 * working configuration by any test, because the degraded path is graceful.
 *
 * ## The rule, four parts
 *
 *  1. `manifestPlaceholders["MAPS_API_KEY"]` is an expression (`mapsApiKey()`), not a string literal.
 *     A literal is the bug, however it is spelled.
 *  2. `mapsApiKey()` exists and reads all three sources: environment, Gradle property, `.env`.
 *  3. It falls back to `DEFAULT_MAPS_API_KEY`, not `""` — `MapsApiKeyGuard` matches that token, and an
 *     empty manifest value is a different absence that the client was not written to reason about.
 *  4. A `bundleRelease` with no key fails at configuration time. Keyed on the BUNDLE, not on any task
 *     whose name contains "Release": CI runs `assembleRelease` as an R8 shrink check with no key, and a
 *     gate that reddens every run is a gate somebody deletes.
 *
 * ## What this does not prove
 *
 * That Gradle evaluates the function the way it reads. There is no JDK in the audit environment, so
 * `app/build.gradle.kts` is never executed here — CI's release job is the first thing that does.
 * This guard proves the SHAPE of the wiring, and says so rather than implying more.
 *
 * Usage:  node scripts/check_maps_key_wiring.mjs [--selftest]
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const BUILD = "app/build.gradle.kts";

/** Order the sources must be consulted in: an explicit env var beats a checked-out file. */
const SOURCES = [
  { name: "environment", pattern: /System\.getenv\("MAPS_API_KEY"\)/ },
  { name: "Gradle property", pattern: /findProperty\("MAPS_API_KEY"\)/ },
  { name: ".env file", pattern: /MAPS_API_KEY=/ },
];

export function audit(root = ROOT) {
  const problems = [];
  const file = path.join(root, BUILD);
  if (!fs.existsSync(file)) return [`${BUILD} not found`];
  const text = fs.readFileSync(file, "utf8");

  // 1. The placeholder assignment must be an expression, never a literal.
  const assignment = /manifestPlaceholders\[\s*"MAPS_API_KEY"\s*\]\s*=\s*([^\n]+)/.exec(text);
  if (!assignment) {
    problems.push(
      `${BUILD} does not assign manifestPlaceholders["MAPS_API_KEY"] at all, so the manifest's ` +
        '`android:value="${MAPS_API_KEY}"` has nothing to substitute'
    );
  } else {
    const rhs = assignment[1].trim().replace(/\/\/.*$/, "").trim();
    if (/^"/.test(rhs)) {
      problems.push(
        `manifestPlaceholders["MAPS_API_KEY"] is the string literal ${rhs}. This is the REM-053 ` +
          "defect exactly: the comment above it described a .env read while the assignment read " +
          "nothing, so a provisioned key was silently ignored and the map stayed a fallback card"
      );
    } else if (!/mapsApiKey\s*\(/.test(rhs)) {
      problems.push(
        `manifestPlaceholders["MAPS_API_KEY"] is "${rhs}", which is not mapsApiKey(). If the resolver ` +
          "was renamed, update this guard; if it was inlined, the three-source lookup is now unguarded"
      );
    }
  }

  // 2. The resolver must consult all three sources.
  const fnStart = text.indexOf("fun mapsApiKey()");
  if (fnStart < 0) {
    problems.push(`${BUILD} has no \`fun mapsApiKey()\`; the placeholder expression has nothing to call`);
  } else {
    const fnEnd = text.indexOf("\nfun ", fnStart + 1);
    const fnBody = text.slice(fnStart, fnEnd < 0 ? text.length : fnEnd);
    for (const source of SOURCES) {
      if (!source.pattern.test(fnBody)) {
        problems.push(
          `mapsApiKey() does not consult the ${source.name}. An operator who sets the key the ` +
            "documented way would get the placeholder instead, with no error"
        );
      }
    }
    // 3. The fallback is the named placeholder, not an empty string.
    if (!/return\s+"DEFAULT_MAPS_API_KEY"/.test(fnBody)) {
      problems.push(
        'mapsApiKey() does not fall back to "DEFAULT_MAPS_API_KEY". MapsApiKeyGuard matches that ' +
          "token explicitly; an empty manifest value is a different kind of absence, and the client " +
          "was not written to reason about it"
      );
    }
  }

  // 4. The bundle gate exists, is keyed on the bundle, and can be waived deliberately.
  const gate = /if\s*\(\s*wantsBundle[^)]*allowMissingMapsKey[^)]*mapsApiKey\(\)/.test(text);
  if (!gate) {
    problems.push(
      "no `bundleRelease` gate on a missing MAPS_API_KEY. Without it a release bundle can ship an app " +
        "whose map is permanently a fallback card and nothing says so"
    );
  }
  if (!/it\.name\.contains\("bundleRelease"\)/.test(text)) {
    problems.push(
      'the Maps gate is not keyed on "bundleRelease". Keying it on any task containing "Release" ' +
        "turns CI's R8 shrink check red on every run, and a gate that always fails is a gate that " +
        "gets deleted"
    );
  }
  if (!/allowMissingMapsKey/.test(text)) {
    problems.push(
      "there is no `-PallowMissingMapsKey=true` escape hatch, so checking a bundle you are not " +
        "shipping requires a key you may not have"
    );
  }

  return problems;
}

function selftest() {
  const os = require("node:os");
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "maps-"));
  const write = (body) => {
    const full = path.join(tmp, BUILD);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, body);
  };
  const GOOD = `
android {
  defaultConfig {
    manifestPlaceholders["MAPS_API_KEY"] = mapsApiKey()
  }
}
gradle.taskGraph.whenReady {
  val wantsBundle = allTasks.any { it.name.contains("bundleRelease") }
  val allowMissingMapsKey = (project.findProperty("allowMissingMapsKey") as String?) == "true"
  if (wantsBundle && !allowMissingMapsKey && mapsApiKey() == "DEFAULT_MAPS_API_KEY") { throw GradleException("x") }
}
fun mapsApiKey(): String {
  val fromEnv = System.getenv("MAPS_API_KEY")?.trim().orEmpty()
  val fromProperty = (project.findProperty("MAPS_API_KEY") as String?)?.trim().orEmpty()
  val line = rootProject.file(".env").readLines().firstOrNull { it.trim().startsWith("MAPS_API_KEY=") }
  return "DEFAULT_MAPS_API_KEY"
}
`;
  const cases = [];
  const run = (name, body, expectFail) => {
    write(body);
    const found = audit(tmp);
    cases.push({ name, ok: expectFail ? found.length > 0 : found.length === 0, detail: found.join("; ") });
  };

  run("fully wired configuration passes", GOOD, false);
  run(
    "the literal assignment is refused",
    GOOD.replace('manifestPlaceholders["MAPS_API_KEY"] = mapsApiKey()', 'manifestPlaceholders["MAPS_API_KEY"] = "DEFAULT_MAPS_API_KEY"'),
    true
  );
  run("a missing resolver is refused", GOOD.replace("fun mapsApiKey()", "fun other()"), true);
  run("dropping the .env source is refused", GOOD.replace('startsWith("MAPS_API_KEY=")', 'startsWith("OTHER=")'), true);
  run("an empty-string fallback is refused", GOOD.replace('return "DEFAULT_MAPS_API_KEY"', 'return ""'), true);
  run("dropping the bundle gate is refused", GOOD.replace("if (wantsBundle && !allowMissingMapsKey", "if (false && !allowMissingMapsKey"), true);
  run(
    "keying the gate on Release generally is refused",
    GOOD.replace('it.name.contains("bundleRelease")', 'it.name.contains("Release")'),
    true
  );

  fs.rmSync(tmp, { recursive: true, force: true });

  const failed = cases.filter((c) => !c.ok);
  for (const c of cases) console.log(`  ${c.ok ? "ok  " : "FAIL"} ${c.name}${c.ok ? "" : ` — ${c.detail}`}`);
  if (failed.length > 0) {
    console.error(`check_maps_key_wiring --selftest: ${failed.length} failed`);
    process.exit(1);
  }
  console.log(`check_maps_key_wiring --selftest: OK (${cases.length} cases)`);
}

import { createRequire } from "node:module";
const require = createRequire(import.meta.url);

if (process.argv.includes("--selftest")) {
  selftest();
} else {
  const problems = audit();
  if (problems.length > 0) {
    for (const problem of problems) console.error(`  - ${problem}`);
    console.error(`\ncheck_maps_key_wiring: ${problems.length} problem(s)`);
    process.exit(1);
  }
  console.log(
    "check_maps_key_wiring: OK (the placeholder is resolved through env -> property -> .env and a " +
      "release bundle refuses without a key). Shape only: no JDK here, so Gradle never evaluates it."
  );
}
