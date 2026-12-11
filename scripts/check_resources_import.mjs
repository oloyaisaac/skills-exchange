#!/usr/bin/env node
/**
 * A Kotlin file that uses `R.string.foo` must be able to RESOLVE `R`.
 *
 * This exists because the first time this repository's Kotlin was ever compiled — CI, on PR #219 —
 * it did not compile. Fifteen UI files had been migrated from inline literals to `stringResource(R.string.*)`
 * during the localisation work and never imported `com.example.R`; every one of them is a hard
 * `Unresolved reference 'R'` at the compiler. The suite that was supposed to cover that work
 * (`check_string_resources.mjs`) verified that every id existed in `strings.xml` and that every
 * resource was used, which is a real and useful check — and it cannot see a missing import, because
 * the import is Kotlin, not a resource.
 *
 * So: `strings.xml` correctness and `R` resolvability are different questions, and both need asking.
 *
 * THE FALSE POSITIVE THIS DELIBERATELY AVOIDS: `android.R.drawable.ic_dialog_info` is Android's own
 * resource class, needs no import, and is entirely correct. The check matches `R.` only where `R` is
 * not preceded by an identifier character or a dot, so `android.R` is never ours.
 *
 * Run: node scripts/check_resources_import.mjs [--selftest]
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, dirname, relative } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..");

/** `R` is generated in the Gradle `namespace`, read from the build file so this cannot drift. */
function appNamespace() {
  const build = readFileSync(join(repoRoot, "app/build.gradle.kts"), "utf8");
  const match = build.match(/^\s*namespace\s*=\s*"([^"]+)"/m);
  if (!match) throw new Error("could not read `namespace` from app/build.gradle.kts -- refusing to guess it");
  return match[1];
}

function kotlinFiles(dir) {
  const out = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...kotlinFiles(full));
    else if (entry.endsWith(".kt")) out.push(full);
  }
  return out;
}

/**
 * Does this file use OUR `R`, and can it resolve it?
 *
 * A file whose package is EXACTLY the namespace resolves `R` with no import; everything else -- including
 * subpackages, which do not inherit it -- needs `import <namespace>.R`. A wildcard import covers it too.
 */
export function analyse(source, namespace) {
  const pkgMatch = source.match(/^\s*package\s+([\w.]+)/m);
  const pkg = pkgMatch ? pkgMatch[1] : "";
  // `R.string`, `R.drawable`, ... but NOT `android.R.drawable` and not `SomeR.string`.
  const usesOurR = /(^|[^.\w])R\.(string|drawable|raw|color|plurals|array|style|dimen|font|xml)\b/m.test(source);
  if (!usesOurR) return { relevant: false, ok: true, pkg };
  const importsR = new RegExp(`^\\s*import\\s+${namespace.replace(/\./g, "\\.")}\\.R\\s*$`, "m").test(source);
  const wildcard = new RegExp(`^\\s*import\\s+${namespace.replace(/\./g, "\\.")}\\.\\*\\s*$`, "m").test(source);
  // EXACT package only -- a SUBpackage does NOT inherit it. `com.example.ui.components` is a different
  // package from `com.example`, and Kotlin resolves `R` there only with an explicit import. Getting this
  // wrong would make the guard report success on the very files that failed to compile.
  const inNamespace = pkg === namespace;
  return { relevant: true, ok: importsR || wildcard || inNamespace, pkg };
}

function run() {
  const namespace = appNamespace();
  const files = kotlinFiles(join(repoRoot, "app/src/main/java"));
  const failures = [];
  let checked = 0;

  for (const file of files) {
    const result = analyse(readFileSync(file, "utf8"), namespace);
    if (!result.relevant) continue;
    checked += 1;
    if (!result.ok) failures.push({ file: relative(repoRoot, file), pkg: result.pkg });
  }

  if (failures.length > 0) {
    console.error(`check_resources_import: ${failures.length} file(s) use R.* but cannot resolve R (namespace ${namespace}):`);
    for (const failure of failures) {
      console.error(`  ${failure.file}  [package ${failure.pkg || "?"}]`);
    }
    console.error("\nEach needs `import " + namespace + ".R`. Without it Kotlin fails to compile with");
    console.error("`Unresolved reference 'R'` -- which no resource check can see.");
    process.exit(1);
  }
  console.log(`check_resources_import: OK (${checked} Kotlin file(s) using R.* can all resolve ${namespace}.R)`);
}

if (process.argv.includes("--selftest")) {
  const ns = "com.example";
  const cases = [
    // A file in another package with no import: the exact defect this guard was written for.
    ["package com.example.ui.components\n\nimport androidx.compose.ui.unit.sp\n\nval x = stringResource(R.string.foo)\n", false, "a component package must import R"],
    ["package com.example.ui.components\n\nimport com.example.R\n\nval x = stringResource(R.string.foo)\n", true, "the import satisfies it"],
    ["package com.example\n\nval x = R.string.foo\n", true, "a file in the namespace package needs no import"],
    ["package com.example.util\n\nimport com.example.R\n\nval icon = android.R.drawable.ic_dialog_info\n", true, "android.R alone is not our R and must not be flagged"],
    ["package com.example.ui\n\nimport com.example.*\n\nval x = R.string.foo\n", true, "a namespace wildcard import covers it"],
    ["package com.example.ui\n\nval x = 42\n", true, "a file with no R use is irrelevant"],
  ];
  let failed = 0;
  for (const [source, expected, why] of cases) {
    const result = analyse(source, ns);
    const ok = expected ? result.ok : result.ok === false;
    if (!ok) {
      console.log(`FAIL  ${why}`);
      failed += 1;
    }
  }
  console.log(
    failed === 0 ? `check_resources_import selftest: OK (${cases.length} cases)` : `check_resources_import selftest: ${failed} case(s) wrong`
  );
  process.exit(failed === 0 ? 0 : 1);
}

run();
