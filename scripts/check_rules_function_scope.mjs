#!/usr/bin/env node
/**
 * check_rules_function_scope — a rules function must be called from a scope that can see it.
 *
 * THE DEFECT THIS EXISTS FOR
 *
 * `changesIdentityField()` and `isVerifiedIdentity()` were written inside `match /worker_kyc/{userId}`
 * and called from the `users` rules, which sit ~470 lines below in a different match block. Firestore
 * functions are lexically scoped to the match block that contains them, so both calls failed at
 * evaluation time with:
 *
 *     Function not found error: Name: [isVerifiedIdentity]. for 'delete' @ L729
 *     Function not found error: Name: [changesIdentityField]. for 'update' @ L718
 *
 * Four rules tests went red, and the failures read like a permissions problem rather than a
 * structure problem. None of the existing guards could see it:
 *
 *   - `check_rules_field_parity` compares the two privileged-field lists. Both were correct.
 *   - `check_rules_assertion_freshness` resolves assertions against branch names. Unaffected.
 *   - `check_rules_test_coverage` checks every collection is exercised. It was.
 *   - The rules suite itself only fails when a test happens to call the broken path, and it fails
 *     with a message that names the *rule line*, not the missing function.
 *
 * The rules compiler is the only thing that knows about scope, and it lives behind a JVM that this
 * environment does not have. This guard is the JVM-free half: it parses the braces, builds the scope
 * tree, and proves that every `name(` call site has a `function name(` in that scope or an ancestor.
 *
 * WHAT IT DOES NOT DO
 *
 * It is not a Firestore rules parser. It does not understand `match` path matching semantics, and it
 * treats every identifier followed by `(` as a potential function call, then filters against the set
 * of functions actually declared. A call to something that is not a declared function (a method on a
 * map, a builtin such as `exists(` / `get(` / `hasAny(`) is ignored rather than reported, because
 * proving those is the compiler's job. This catches *misplacement*, which is the failure mode that
 * silently passes review.
 *
 * Usage: node scripts/check_rules_function_scope.mjs [--selftest]
 */

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..");

/** Firestore rules builtins that are call-shaped but never declared in the file. */
const BUILTINS = new Set([
  "exists", "get", "getAfter", "debug", "int", "float", "string", "bool", "list", "map",
  "timestamp", "duration", "path", "latlng", "set", "hasAny", "hasAll", "hasOnly", "size",
  "keys", "values", "diff", "affectedKeys", "addedKeys", "removedKeys", "unchangedKeys",
  "toSet", "toLower", "toUpper", "trim", "matches", "split", "replace", "substring", "charAt",
  "join", "concat", "duration", "year", "month", "day", "hour", "minutes", "seconds",
  "nanos", "toMillis", "date", "time", "bind", "range", "limit", "orderBy", "where",
]);

/**
 * Strip comments without destroying offsets: a `//` to end of line becomes spaces, and a
 * `/* ... *\/` becomes spaces with newlines preserved. Rules have no string-escaping edge case that
 * matters here because rules strings cannot contain newlines.
 */
function stripComments(src) {
  let out = "";
  let i = 0;
  while (i < src.length) {
    if (src[i] === "/" && src[i + 1] === "/") {
      while (i < src.length && src[i] !== "\n") { out += " "; i += 1; }
    } else if (src[i] === "/" && src[i + 1] === "*") {
      out += "  "; i += 2;
      while (i < src.length && !(src[i] === "*" && src[i + 1] === "/")) {
        out += src[i] === "\n" ? "\n" : " ";
        i += 1;
      }
      if (i < src.length) { out += "  "; i += 2; }
    } else {
      out += src[i]; i += 1;
    }
  }
  return out;
}

/**
 * Walk the brace structure and record, for each line, the stack of `match` blocks that contain it.
 * Non-match braces (functions, maps in literals) still nest, so they are pushed as null and popped,
 * keeping the stack aligned with real nesting.
 */
function buildScopeTree(src) {
  const code = stripComments(src);
  const lines = code.split("\n");
  const scopeAtLine = [];          // scopeAtLine[lineIndex] = array of match paths
  const functions = [];            // { name, line, scope }
  let stack = [];                  // array of { path } | null

  let pendingMatchPath = null;
  let pendingMatchLine = -1;

  for (let li = 0; li < lines.length; li += 1) {
    const line = lines[li];
    scopeAtLine.push(stack.filter(Boolean).map((f) => f.path));

    // Record a function declaration at the scope it is declared in.
    const fn = /function\s+([A-Za-z_][A-Za-z0-9_]*)\s*\(/.exec(line);
    if (fn) {
      functions.push({
        name: fn[1],
        line: li + 1,
        scope: stack.filter(Boolean).map((f) => f.path),
      });
    }

    // A match declaration contains `{wildcard}` segments in its PATH, and those braces are not
    // block delimiters. `match /users/{uid} {` has two `{` on it: one is a path capture, one opens
    // the block. Counting both made every match block one level too deep and attached the path to
    // the wildcard brace instead of the block brace, which silently emptied every scope. Path
    // captures are always `{identifier}` with no colon or whitespace, which is what distinguishes
    // them from a map literal.
    const matchDecl = /match\s+(\/[^\s]*)\s*\{/.exec(line);
    let braceLine = line;
    if (matchDecl) {
      pendingMatchPath = matchDecl[1];
      pendingMatchLine = li + 1;
      // Blank out the path captures so only the block-opening brace survives counting.
      braceLine = line.replace(/\{[A-Za-z_][A-Za-z0-9_]*\}/g, (s) => " ".repeat(s.length));
    }

    for (const ch of braceLine) {
      if (ch === "{") {
        if (pendingMatchPath !== null) {
          stack.push({ path: pendingMatchPath, line: pendingMatchLine });
          pendingMatchPath = null; pendingMatchLine = -1;
        } else {
          stack.push(null);
        }
      } else if (ch === "}") {
        if (stack.length === 0) {
          throw new Error(`Unbalanced closing brace at line ${li + 1}`);
        }
        stack.pop();
      }
    }
  }
  if (stack.length !== 0) {
    throw new Error(`Unbalanced braces: ${stack.length} block(s) left open at end of file`);
  }
  return { scopeAtLine, functions };
}

/** Does `inner` (an ancestor list) prefix `outer`? Scope visibility is ancestor-or-self. */
function isVisibleFrom(fnScope, callScope) {
  if (fnScope.length > callScope.length) return false;
  for (let i = 0; i < fnScope.length; i += 1) {
    if (fnScope[i] !== callScope[i]) return false;
  }
  return true;
}

/** Find every `name(` call site, excluding declarations and builtins. */
function findCallSites(src, declaredNames) {
  const code = stripComments(src);
  const lines = code.split("\n");
  const sites = [];
  for (let li = 0; li < lines.length; li += 1) {
    const line = lines[li];
    const re = /([A-Za-z_][A-Za-z0-9_]*)\s*\(/g;
    let m;
    while ((m = re.exec(line)) !== null) {
      const name = m[1];
      if (BUILTINS.has(name)) continue;
      if (!declaredNames.has(name)) continue;      // not a rules function; the compiler's problem
      const before = line.slice(0, m.index);
      if (/function\s+$/.test(before)) continue;   // the declaration itself
      sites.push({ name, line: li + 1 });
    }
  }
  return sites;
}

export function check(src) {
  const { scopeAtLine, functions } = buildScopeTree(src);
  const declaredNames = new Set(functions.map((f) => f.name));
  const sites = findCallSites(src, declaredNames);
  const problems = [];

  for (const site of sites) {
    const callScope = scopeAtLine[site.line - 1] ?? [];
    const candidates = functions.filter((f) => f.name === site.name);
    if (candidates.length === 0) continue;
    const visible = candidates.some((f) => isVisibleFrom(f.scope, callScope));
    if (!visible) {
      const where = candidates
        .map((f) => `line ${f.line} inside ${f.scope.length ? f.scope.join(" > ") : "the root scope"}`)
        .join("; ");
      problems.push(
        `${site.name}() is called at line ${site.line} (inside ` +
          `${callScope.length ? callScope.join(" > ") : "the root scope"}) but is only declared ` +
          `${where}. Firestore scopes a function to its enclosing match block, so this call fails ` +
          `at evaluation time with "Function not found error: Name: [${site.name}]".`
      );
    }
  }
  return { problems, functionCount: functions.length, callSites: sites.length };
}

function runSelftest() {
  const assert = (cond, msg) => { if (!cond) throw new Error(`selftest: ${msg}`); };

  // 1. The exact defect: declared inside a match, called from a sibling match.
  const bad = `
service cloud.firestore {
  match /databases/{database}/documents {
    match /worker_kyc/{uid} {
      function isVerifiedIdentity(u) {
        return exists(/databases/$(database)/documents/worker_kyc/$(u));
      }
      allow read: if isVerifiedIdentity(uid);
    }
    match /users/{uid} {
      allow delete: if !isVerifiedIdentity(uid);
    }
  }
}`;
  let r = check(bad);
  assert(r.problems.length === 1, `expected 1 problem, got ${r.problems.length}: ${r.problems.join(" | ")}`);
  assert(/isVerifiedIdentity/.test(r.problems[0]), "problem must name the function");
  assert(/called at line 11/.test(r.problems[0]), `problem must name the call line, got: ${r.problems[0]}`);

  // 2. The fix: same function hoisted to the outer scope.
  const good = `
service cloud.firestore {
  match /databases/{database}/documents {
    function isVerifiedIdentity(u) {
      return exists(/databases/$(database)/documents/worker_kyc/$(u));
    }
    match /worker_kyc/{uid} {
      allow read: if isVerifiedIdentity(uid);
    }
    match /users/{uid} {
      allow delete: if !isVerifiedIdentity(uid);
    }
  }
}`;
  r = check(good);
  assert(r.problems.length === 0, `expected no problems, got: ${r.problems.join(" | ")}`);

  // 3. A call from a DEEPER scope is fine -- visibility is ancestor-or-self.
  const nested = `
service cloud.firestore {
  match /databases/{database}/documents {
    function helper() { return true; }
    match /a/{id} {
      match /b/{sub} {
        allow read: if helper();
      }
    }
  }
}`;
  r = check(nested);
  assert(r.problems.length === 0, `deeper call must be visible, got: ${r.problems.join(" | ")}`);

  // 4. Functions in two sibling scopes with the same name resolve by scope, not globally.
  const shadow = `
service cloud.firestore {
  match /databases/{database}/documents {
    match /a/{id} {
      function onlyInA() { return true; }
      allow read: if onlyInA();
    }
    match /b/{id} {
      allow read: if onlyInA();
    }
  }
}`;
  r = check(shadow);
  assert(r.problems.length === 1, `expected 1 problem for the cross-scope call, got ${r.problems.length}`);

  // 5. Builtins and map methods are never reported.
  const builtins = `
service cloud.firestore {
  match /databases/{database}/documents {
    match /a/{id} {
      allow read: if request.resource.data.diff(resource.data).affectedKeys().hasAny(['x']) &&
        exists(/databases/$(database)/documents/b/$(id));
    }
  }
}`;
  r = check(builtins);
  assert(r.problems.length === 0, `builtins must be ignored, got: ${r.problems.join(" | ")}`);

  // 6. Comments cannot create phantom declarations or hide real ones.
  const commented = `
service cloud.firestore {
  match /databases/{database}/documents {
    // function ghost() { return true; }
    /* function ghost2() { return true; } */
    match /a/{id} {
      allow read: if ghost();
      allow write: if ghost2();
    }
  }
}`;
  r = check(commented);
  assert(r.problems.length === 0, `commented-out functions must not be treated as declared`);

  // 7. The live file must be clean.
  const live = readFileSync(join(repoRoot, "firestore.rules"), "utf8");
  const liveResult = check(live);
  assert(liveResult.problems.length === 0, `live firestore.rules has scope problems: ${liveResult.problems.join(" | ")}`);
  assert(liveResult.functionCount > 20, `expected the live file to declare many functions, found ${liveResult.functionCount}`);

  console.log(`check_rules_function_scope: 7 selftests passed (live file: ${liveResult.functionCount} functions, ${liveResult.callSites} call sites)`);
}

function main() {
  if (process.argv.includes("--selftest")) { runSelftest(); return; }
  const src = readFileSync(join(repoRoot, "firestore.rules"), "utf8");
  const { problems, functionCount, callSites } = check(src);
  if (problems.length > 0) {
    console.error(`check_rules_function_scope: ${problems.length} out-of-scope call(s)\n`);
    for (const p of problems) console.error(`  - ${p}`);
    console.error(
      "\nMove the function to an enclosing match block. A function is visible only to the match " +
        "block that contains it and to that block's descendants."
    );
    process.exit(1);
  }
  console.log(
    `check_rules_function_scope: OK (${functionCount} functions, ${callSites} call sites, all in scope)`
  );
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
