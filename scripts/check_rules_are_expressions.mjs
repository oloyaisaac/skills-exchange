/**
 * firestore.rules / storage.rules function bodies must be valid Rules v2 functions: up to ten `let`
 * bindings followed by exactly one `return` expression, with no control flow.
 *
 * WHY THIS EXISTS. The first emulator run this repository ever had on rules containing `hasRole()` (CI
 * run on PR #221) failed with:
 *
 *     Error: Compiling rules failed: ... Unexpected 'if'.
 *
 * `hasRole()` was written as:
 *
 *     function hasRole(role) {
 *       if (!isAdmin()) { return false; }
 *       return <expression>;
 *     }
 *
 * That is valid in TypeScript and Kotlin but not in the Rules language. Rules v2 permits a bounded set
 * of `let` bindings, then one return expression; it has no `if`, loops, lambdas, or multiple returns.
 * The emulator compiles the whole file before serving a single request, so one invalid function takes
 * down every rule in the file, not just the rules that call it.
 *
 * This defect survived five phases and 130 guards because every local check was structural (braces
 * balance, every function has a `return`, every helper is called). The guard remains deliberately
 * narrow: it catches unsupported control flow and invalid binding/return structure, but it cannot prove
 * the file compiles. Only the Emulator can, and `docs/security/SEC_010_RULES_VERIFICATION.md` records
 * that distinction rather than letting this guard stand in for it.
 *
 * Usage: node scripts/check_rules_are_expressions.mjs [--selftest]
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const FILES = ["firestore.rules", "storage.rules"];

/** Strip comments so prose about `if` is not read as code. */
function code(text) {
  return text.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/\/\/[^\n]*/g, " ");
}

/**
 * Every `function name(...) { body }` with its body, found by brace matching so nested braces inside
 * `match` blocks (which is how providers' isOwnLocationRow is indented) do not truncate the scan.
 */
function functionBodies(text) {
  const src = code(text);
  const out = [];
  const decl = /function\s+([A-Za-z_][\w]*)\s*\(([^)]*)\)\s*\{/g;
  let m;
  while ((m = decl.exec(src)) !== null) {
    const start = m.index + m[0].length;
    let depth = 1;
    let i = start;
    for (; i < src.length && depth > 0; i += 1) {
      if (src[i] === "{") depth += 1;
      else if (src[i] === "}") depth -= 1;
    }
    out.push({ name: m[1], body: src.slice(start, i - 1) });
  }
  return out;
}

/** Constructs the rules language does not have, in a function body. */
const FORBIDDEN = [
  { pattern: /\bif\s*\(/, what: "an `if` statement" },
  { pattern: /\belse\b/, what: "an `else` branch" },
  { pattern: /\bfor\s*\(/, what: "a `for` loop" },
  { pattern: /\bwhile\s*\(/, what: "a `while` loop" },
  { pattern: /\bconst\s+/, what: "a `const` binding" },
  { pattern: /=>/, what: "a lambda" },
];

export function problemsIn(text) {
  const problems = [];
  for (const { name, body } of functionBodies(text)) {
    for (const { pattern, what } of FORBIDDEN) {
      if (pattern.test(body)) {
        problems.push(
          `function ${name}() contains ${what}. A rules function permits bounded \`let\` bindings but ` +
            `no control flow; the emulator rejects the ENTIRE file, so every rule stops working, not ` +
            `just the ones calling this function.`
        );
      }
    }
    const returns = [...body.matchAll(/\breturn\b/g)];
    if (returns.length !== 1) {
      problems.push(
        `function ${name}() has ${returns.length} \`return\` statements; a rules function needs exactly one.`
      );
    }
    const bindings = [...body.matchAll(/\blet\s+([A-Za-z_][\w]*)\s*=/g)];
    if (bindings.length > 10) {
      problems.push(`function ${name}() has ${bindings.length} \`let\` bindings; Rules v2 permits at most 10.`);
    }
    if (returns.length === 1 && bindings.some((binding) => binding.index > returns[0].index)) {
      problems.push(`function ${name}() has a \`let\` binding after its return expression.`);
    }
  }
  return problems;
}

if (process.argv.includes("--selftest")) {
  const cases = [
    {
      name: "an if-statement in a function is caught (the real defect from CI #221)",
      source: "function hasRole(role) {\n  if (!isAdmin()) {\n    return false;\n  }\n  return true;\n}",
      expect: 1,
    },
    {
      name: "a single-expression function is accepted",
      source: "function isAdmin() {\n  return request.auth != null;\n}",
      expect: 0,
    },
    {
      name: "an if in a COMMENT is not a defect",
      source: "function hasRole(r) {\n  // if you change this, the emulator rejects the file\n  return true;\n}",
      expect: 0,
    },
    {
      name: "two returns are caught",
      source: "function f() {\n  return true;\n  return false;\n}",
      expect: 1,
    },
    {
      name: "a nested match block's indentation does not truncate the scan",
      source: "match /x/{id} {\n  function own() {\n    return isAuthenticated();\n  }\n  allow read: if own();\n}",
      expect: 0,
    },
    {
      name: "Rules v2 accepts let bindings before the single return",
      source: "function f() {\n  let x = 1;\n  let y = 2;\n  return x < y;\n}",
      expect: 0,
    },
    {
      name: "Rules v2 rejects more than ten let bindings",
      source: "function f() {\n  let a = 0; let b = 0; let c = 0; let d = 0; let e = 0; " +
        "let f = 0; let g = 0; let h = 0; let i = 0; let j = 0; let k = 0;\n  return true;\n}",
      expect: 1,
    },
    {
      name: "Rules v2 rejects a let binding after return",
      source: "function f() {\n  return true;\n  let x = 1;\n}",
      expect: 1,
    },
  ];
  let failed = 0;
  for (const c of cases) {
    const n = problemsIn(c.source).length;
    // Two-return cases produce two problems (forbidden construct + return count); assert non-zero, not exact,
    // except where the expected count is zero.
    const ok = c.expect === 0 ? n === 0 : n > 0;
    if (!ok) {
      console.error(`selftest FAIL: "${c.name}" expected ${c.expect === 0 ? 0 : ">0"}, got ${n}`);
      failed += 1;
    }
  }
  if (failed > 0) process.exit(1);
  console.log(`check_rules_are_expressions selftest: OK (${cases.length} cases)`);
  process.exit(0);
}

let problems = [];
for (const file of FILES) {
  for (const p of problemsIn(readFileSync(join(ROOT, file), "utf8"))) problems.push(`${file}: ${p}`);
}

if (problems.length > 0) {
  console.error(`check_rules_are_expressions: FAILED (${problems.length} problem(s))`);
  for (const p of problems) console.error(`  - ${p}`);
  console.error(
    "\nRules v2 allows at most ten `let` bindings before one return expression, but no control flow. An " +
      "invalid function does not fail only its caller -- it fails EVERY rule in the file because the " +
      "emulator compiles the whole file up front. Rewrite the function to the supported form."
  );
  process.exit(1);
}

const counts = FILES.map((f) => `${f}: ${functionBodies(readFileSync(join(ROOT, f), "utf8")).length}`).join(", ");
console.log(`check_rules_are_expressions: OK (${counts} functions, each a single return expression)`);
