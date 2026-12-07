#!/usr/bin/env node
/**
 * No Kotlin file may begin with an `import` before its `package` declaration.
 *
 * ## What this found
 *
 * A bulk edit that removed a palette import (`Slate50`, replaced by `MaterialTheme.colorScheme.*`)
 * matched the *import line* as well as the usages. Removing it left the replacement import on line 1,
 * above `package com.example.ui.components`:
 *
 *     import androidx.compose.material3.MaterialTheme   <-- line 1
 *     package com.example.ui.components                <-- line 2
 *
 * Kotlin reports this as six `Syntax error: Expecting a top level declaration` diagnostics on that
 * file, and then — because the file fails to parse — every symbol it declares disappears. The compiler
 * reported it as 8 *further* errors in unrelated files:
 *
 *     MainActivity.kt:87  Unresolved reference 'MainScreen'
 *     MainActivity.kt:89  Unresolved reference 'OnboardingScreen'
 *
 * **16 files** carried the corruption. Nothing in the local guard suite looked at file shape, so an
 * entire app failed to compile while 75 guards passed — the exact failure mode this repository's
 * "every claim needs a run behind it" rule exists to prevent. GitHub Actions caught it; this guard
 * makes it catchable in one second locally.
 *
 * The rule is deliberately narrow and structural: imports come after the package, and the package is
 * the first statement in the file. It does not attempt to parse Kotlin.
 *
 * Usage: node scripts/check_kotlin_file_shape.mjs [--selftest]
 */
import fs from "node:fs";
import path from "node:path";

const ROOTS = ["app/src/main/java", "app/src/test/java", "app/src/androidTest/java"];

/**
 * Diagnostics for one file's source.
 *
 * @param {{path: string, source: string}} file
 * @returns {string[]} human-readable problems, empty when the file is well-formed
 */
export function audit(file) {
  const problems = [];
  const lines = file.source.split("\n");

  // Ignore a UTF-8 BOM, blank lines, comments and `@file:` annotations when locating the first
  // statement. A `@file:` annotation *must* precede the package declaration in Kotlin, so it is part
  // of the preamble rather than a statement.
  const firstStatement = lines.findIndex((l) => {
    const t = l.trim();
    return t.length > 0 && !t.startsWith("//") && !t.startsWith("/*") && !t.startsWith("@file:");
  });
  if (firstStatement === -1) return problems;

  const packageIndex = lines.findIndex((l) => /^\s*package\s+[\w.]+/.test(l));
  if (packageIndex === -1) {
    problems.push(`${file.path}: no package declaration`);
    return problems;
  }

  const stranded = [];
  lines.slice(0, packageIndex).forEach((line, i) => {
    if (/^\s*import\s+/.test(line)) {
      stranded.push(
        `${file.path}:${i + 1}: import above the package declaration — ` +
          `Kotlin rejects this and the whole file stops compiling`
      );
    }
  });

  if (stranded.length > 0) {
    // The stranded imports *are* the fault; a "package is not first" note on top adds no information.
    problems.push(...stranded);
  } else if (packageIndex !== firstStatement) {
    problems.push(
      `${file.path}:${packageIndex + 1}: package declaration is not the first statement ` +
        `(first statement is line ${firstStatement + 1}: ${lines[firstStatement].trim()})`
    );
  }

  return problems;
}

/** Walk a root and yield every .kt file beneath it. */
function ktFiles(root) {
  const out = [];
  if (!fs.existsSync(root)) return out;
  (function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = `${dir}/${entry.name}`;
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile() && full.endsWith(".kt")) {
        out.push({ path: full, source: fs.readFileSync(full, "utf8") });
      }
    }
  })(root);
  return out;
}

// ---------------------------------------------------------------- selftest

function selftest() {
  const fails = [];
  const ok = (label, got, want) => {
    if (got !== want) fails.push(`${label}: got ${got}, want ${want}`);
  };
  const eq = (label, got, want) => ok(label, JSON.stringify(got), JSON.stringify(want));

  eq(
    "clean file",
    audit({ path: "A.kt", source: "package a.b\n\nimport x.y\n\nfun f() {}\n" }),
    []
  );

  eq(
    "import above package (the shipped bug)",
    audit({
      path: "A.kt",
      source:
        "import androidx.compose.material3.MaterialTheme\n" +
        "package com.example.ui.components\n\nfun f() {}\n"
    }).length,
    1
  );

  eq(
    "package not first because of a licence comment is fine",
    audit({
      path: "A.kt",
      source: "// Copyright\n// more\npackage a.b\n\nimport x.y\n"
    }),
    []
  );

  eq(
    "missing package",
    audit({ path: "A.kt", source: "import x.y\nfun f() {}\n" }),
    ["A.kt: no package declaration"]
  );

  eq("empty file", audit({ path: "A.kt", source: "" }), []);

  eq(
    "two stranded imports are two problems",
    audit({
      path: "A.kt",
      source: "import a.b\nimport c.d\npackage p.q\n"
    }).length,
    2
  );

  eq(
    "a @file: annotation before package is legal Kotlin",
    audit({
      path: "A.kt",
      source: "@file:OptIn(kotlinx.coroutines.ExperimentalCoroutinesApi::class)\n\npackage a.b\n\nimport x.y\n"
    }),
    []
  );

  if (fails.length) {
    for (const f of fails) console.error("  FAIL " + f);
    console.error(`check_kotlin_file_shape --selftest: ${fails.length} failed`);
    process.exit(1);
  }
  console.log(
    "check_kotlin_file_shape --selftest: OK (clean, stranded import, licence header, " +
      "missing package, empty file, multiple stranded)"
  );
}

// ---------------------------------------------------------------- main

if (process.argv.includes("--selftest")) {
  selftest();
} else {
  const files = ROOTS.flatMap(ktFiles);
  if (files.length === 0) {
    console.error(`check_kotlin_file_shape: found no Kotlin files under ${ROOTS.join(", ")}`);
    process.exit(1);
  }
  const problems = files.flatMap(audit);
  if (problems.length > 0) {
    for (const p of problems) console.error(`  ${p}`);
    console.error(
      `\ncheck_kotlin_file_shape: ${problems.length} malformed Kotlin file(s) — ` +
        `these do not compile`
    );
    process.exit(1);
  }
  console.log(`check_kotlin_file_shape: OK (${files.length} Kotlin files well-formed)`);
}
