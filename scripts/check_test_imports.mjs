#!/usr/bin/env node
/**
 * Every identifier a test file CALLS must be imported, declared, or a real global.
 *
 * Why this exists: two CI cycles on REM-014 went to `connectStorageEmulator is not defined` — once
 * because the import was never written, once because it was deleted along with a call during a
 * rewrite and the call came back before the import did. `node --check` parses a file fine in both
 * cases: an undefined identifier is not a syntax error, it is a runtime one, and only on the line
 * that runs. In a suite whose purpose is to prove rules deny the right things, a ReferenceError is
 * indistinguishable from a rule failure at a glance, which is how it cost two cycles.
 *
 * This is a narrow, syntactic check and is honest about that. It does NOT type-check, does not
 * resolve member expressions (`x.foo()` is skipped deliberately — that is what a linter is for), and
 * a shadowed name would defeat it. It catches the one mistake that actually happened.
 *
 * Scope: the emulator suites under `rules-test/`, which are the files CI runs against real
 * infrastructure and where a ReferenceError costs a full emulator boot to discover.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const DIR = "rules-test";

/** Globals available in Node without an import. Deliberately a short allowlist: anything else must
 * be imported, and an over-long list here would make the guard vacuous. */
const GLOBALS = new Set([
  "test", "assert", "describe", "it", "before", "after", "beforeEach", "afterEach",
  "console", "process", "fetch", "URL", "JSON", "Object", "Array", "String", "Number", "Boolean",
  "Promise", "Set", "Map", "Date", "Math", "Error", "TypeError", "Buffer", "TextDecoder", "TextEncoder",
  "require", "setTimeout", "clearTimeout", "structuredClone",
]);

/** Words that are followed by `(` but are not calls. */
const KEYWORDS = new Set([
  "if", "for", "while", "switch", "catch", "function", "return", "typeof", "new", "await", "async",
  "else", "do", "try", "delete", "void", "yield", "in", "of", "instanceof", "super", "constructor",
]);

/**
 * Remove comments and string/template literals.
 *
 * Not cosmetic: the prose in these files names functions constantly ("`connectStorageEmulator`
 * reaches an already-connected component"), and counting those as calls would report the
 * explanation as the offence. Template literals are blanked whole, including `${}` — an expression
 * inside one is a genuine call site, but its identifiers are almost always already in scope from
 * the enclosing code, and including them produced false positives on `emulators.auth` style
 * interpolation that were not worth the complexity to keep.
 */
export function strip(source) {
  const withoutComments = source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:])\/\/.*$/gm, "$1");
  return withoutComments
    .replace(/`(?:[^`\\]|\\.)*`/g, "``")
    .replace(/"(?:[^"\\]|\\.)*"/g, '""')
    .replace(/'(?:[^'\\]|\\.)*'/g, "''");
}

/** Names used with `import ... {}`, `import x from`, or a declaration. */
export function boundNames(source) {
  const names = new Set();
  for (const match of source.matchAll(/import\s*\{([^}]*)\}/g)) {
    for (const part of match[1].split(",")) {
      const name = part.trim().split(/\s+as\s+/).pop()?.trim();
      if (name) names.add(name);
    }
  }
  for (const match of source.matchAll(/import\s+(\w+)\s+from/g)) names.add(match[1]);
  for (const match of source.matchAll(/(?:const|let|var|function)\s+(\w+)/g)) names.add(match[1]);
  // Destructuring: `const { a, b } = x`
  for (const match of source.matchAll(/(?:const|let|var)\s*\{([^}]*)\}\s*=/g)) {
    for (const part of match[1].split(",")) {
      const name = part.trim().split(":").pop()?.trim();
      if (name) names.add(name);
    }
  }
  return names;
}

/** Identifiers used as a call, excluding member calls (`obj.fn()`) by requiring no preceding dot. */
export function calledNames(source) {
  const stripped = strip(source);
  const names = new Set();
  for (const match of stripped.matchAll(/(?<![.\w$])([A-Za-z_$][\w$]*)\s*\(/g)) names.add(match[1]);
  return names;
}

export function checkFile(file, source) {
  const bound = boundNames(source);
  const problems = [];
  for (const name of calledNames(source)) {
    if (bound.has(name) || GLOBALS.has(name) || KEYWORDS.has(name)) continue;
    problems.push(`${file}: calls ${name}() but never imports or declares it`);
  }
  return problems;
}

function check(root = process.cwd()) {
  const problems = [];
  let files = 0;
  for (const entry of readdirSync(join(root, DIR))) {
    if (!entry.endsWith(".test.mjs")) continue;
    files += 1;
    problems.push(...checkFile(`${DIR}/${entry}`, readFileSync(join(root, DIR, entry), "utf8")));
  }
  if (files === 0) problems.push(`${DIR}: no *.test.mjs files found — this guard is checking nothing`);
  return problems;
}

function selftest() {
  const cases = [
    {
      name: "a called-but-unimported name fails",
      src: 'import { a } from "x";\nfunction go() { a(); connectStorageEmulator(s, 1); }',
      expect: 1,
    },
    {
      name: "an imported name passes",
      src: 'import { connectStorageEmulator } from "x";\nconnectStorageEmulator(s, 1);',
      expect: 0,
    },
    {
      name: "a locally declared function passes",
      src: 'function helper() {}\nhelper();',
      expect: 0,
    },
    {
      name: "a member call is ignored",
      src: 'import { x } from "y";\nx.foo();\nx.foo.bar();',
      expect: 0,
    },
    {
      name: "a name in a comment is not a call",
      src: '// connectStorageEmulator is not defined\nconst a = 1;',
      expect: 0,
    },
    {
      name: "a name in a string is not a call",
      src: 'const msg = "connectStorageEmulator() failed";',
      expect: 0,
    },
    {
      name: "test and assert are globals (node:test)",
      src: 'test("x", () => { assert.ok(true); });',
      expect: 0,
    },
    {
      name: "a destructured binding passes",
      src: 'const { known } = require("x");\nknown();',
      expect: 0,
    },
    {
      name: "an aliased import binds the alias",
      src: 'import { a as b } from "x";\nb();',
      expect: 0,
    },
  ];
  let failures = 0;
  for (const testCase of cases) {
    const got = checkFile("t.mjs", testCase.src).length;
    const ok = got === testCase.expect;
    if (!ok) failures += 1;
    console.log(`  ${ok ? "ok  " : "FAIL"} ${testCase.name} (expected ${testCase.expect}, got ${got})`);
  }
  if (failures > 0) {
    console.error(`check_test_imports selftest: ${failures} case(s) wrong`);
    process.exit(1);
  }
  console.log("check_test_imports selftest: OK");
}

if (process.argv.includes("--selftest")) selftest();
else {
  const problems = check();
  if (problems.length > 0) {
    for (const problem of problems) console.error(`  ✖ ${problem}`);
    console.error(`\ncheck_test_imports: ${problems.length} undefined call(s)`);
    process.exit(1);
  }
  console.log(
    "Test-import check passed: every identifier called in the emulator suites is imported or declared. " +
      "An unimported name is not a syntax error, so only the line that runs it would have failed."
  );
}
