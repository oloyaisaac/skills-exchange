#!/usr/bin/env node
/**
 * AUDIT-R39 follow-up: a test double that does not satisfy the interface it stands in for.
 *
 * This guard exists because of a specific, quiet failure. `PayoutDeps` gained two required members
 * (`reservePayout`, `releasePayout`) and `submitDisbursement` began calling one of them. The test
 * fixture never gained them. **All 31 tests still passed.** They passed because the suite is
 * `.mjs`, so `tsc` never sees it, and because none of the existing tests happened to exercise the
 * path that touches the new member. The first thing that noticed was a hand-written probe:
 *
 *     THREW: TypeError - deps.reservePayout is not a function
 *
 * A green suite over a fixture that cannot run the code is worse than no suite, because it
 * certifies. `functions/tsconfig.json` includes `test`, but tsc only reads `.ts`/`.tsx`, and there
 * are 86 `.mjs` files and zero `.ts` ones, so that include has never done anything.
 *
 * What this checks: for every exported `interface XxxDeps` in `functions/src`, every REQUIRED
 * (non-optional) member must appear as a key somewhere in the test tree. It cannot prove the
 * fixture is complete for a given test -- that needs types -- but it does catch the case that
 * actually happened: an interface grows and its doubles do not.
 *
 * The honest limitation, stated so nobody over-reads it: a member present but with a wrong shape, or
 * a fixture that omits it while another test file defines it, passes this check. It is a floor.
 */
import * as fs from "node:fs";
import path from "node:path";

const SRC = "functions/src";
const TESTS = "functions/test";

/** Members of `interface <Name>Deps { ... }` that have no `?` and are not method-only overloads. */
export function requiredDepsMembers(source) {
  const found = new Map(); // interfaceName -> [members]
  const re = /export interface (\w*Deps)\s*\{/g;
  let m;
  while ((m = re.exec(source)) !== null) {
    const name = m[1];
    const start = m.index + m[0].length;
    let depth = 1;
    let i = start;
    while (i < source.length && depth > 0) {
      if (source[i] === "{") depth += 1;
      else if (source[i] === "}") depth -= 1;
      i += 1;
    }
    const body = source.slice(start, i - 1);
    const members = [];
    for (const line of body.split("\n")) {
      // Two shapes, and missing the second one is why this guard silently covered only one of the
      // three `*Deps` interfaces in the tree when it was written:
      //   property:  `name: (a: string) => Promise<void>;`
      //   method:    `name(a: string): Promise<void>;`
      // `CollectionDeps` and `ConfirmationDeps` are written in method form, so every one of their
      // members was invisible and the guard reported OK over two interfaces it never read.
      const property = line.match(/^\s{2}([A-Za-z_][A-Za-z0-9_]*)(\??)\s*:/);
      const method = line.match(/^\s{2}([A-Za-z_][A-Za-z0-9_]*)\??\s*\(/);
      if (property && property[2] !== "?") members.push(property[1]);
      else if (method) members.push(method[1]);
    }
    if (members.length) found.set(name, members);
  }
  return found;
}

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (/\.(mjs|js|ts)$/.test(entry.name)) out.push(full);
  }
  return out;
}

export function check(root = ".") {
  const srcDir = path.join(root, SRC);
  const testDir = path.join(root, TESTS);
  if (!fs.existsSync(srcDir)) return [`${SRC} not found — the guard has gone stale`];

  const interfaces = new Map();
  for (const file of walk(srcDir).filter((f) => f.endsWith(".ts"))) {
    const source = fs.readFileSync(file, "utf8");
    for (const [name, members] of requiredDepsMembers(source)) {
      interfaces.set(name, { members, file });
    }
  }
  if (interfaces.size === 0) return ["no `*Deps` interface found — the guard has gone stale"];

  const testFiles = walk(testDir);
  if (testFiles.length === 0) return [`${TESTS} has no test source — the guard has gone stale`];

  // Search for the member AS A DEFINED PROPERTY, not as any occurrence of the word.
  //
  // The first version tested `\bmember\b` anywhere in the test tree, and it passed while the
  // fixture was deliberately broken: my own new tests call `deps.reservePayout(...)` and name it in
  // assertions, so the word was present twenty times while the double had none. That is the same
  // false-pass shape this file's subject line is about, committed by the guard itself — so the
  // match is restricted to the shapes an object literal or class method actually takes.
  //
  // The second version still scanned the tree as ONE string, and that has the sibling bug: a member
  // present in ANY file satisfies it. `payoutCore.test.mjs` builds its own `PayoutDeps` fake and was
  // reported clean only because `momoDisbursement.test.mjs` had the member. Two fixture files, one
  // fixed, one not, and the guard said OK. So the scan is PER FILE: a file that constructs a deps
  // object must define every required member itself, because that is how the code at runtime sees it.
  const definesMember = (source, member) =>
    new RegExp(`(?:^|[\\s,{])(?:async\\s+)?${member}\\s*[(:]`, "m").test(source);

  const problems = [];
  for (const [name, { members, file }] of interfaces) {
    // Which test files build a double for THIS interface? By naming it, not by guessing from a
    // member: the first version used the interface's first required member as the marker, and
    // because that member was `now` it matched six unrelated suites that happen to have a `now()`
    // clock helper. Thirty-two false failures -- which is its own kind of broken guard, because a
    // guard that cries wolf gets switched off. Every real fixture here names the interface in the
    // comment above it, so that is the signal, and a fixture that names nothing is found by the
    // "no builder" branch below rather than silently skipped.
    const builders = testFiles.filter((f) =>
      new RegExp(`\\b${name}\\b`).test(fs.readFileSync(f, "utf8"))
    );
    if (builders.length === 0) {
      problems.push(
        `${name} (${path.relative(root, file)}) is not named in any test file. Either its double ` +
          `does not exist or it was renamed — no test exercises this interface.`
      );
      continue;
    }
    for (const builder of builders) {
      const source = fs.readFileSync(builder, "utf8");
      const missing = members.filter((member) => !definesMember(source, member));
      if (missing.length) {
        problems.push(
          `${path.relative(root, builder)} builds a ${name} double but omits required member(s) ` +
            `${missing.join(", ")}. A fixture missing a required dependency throws ` +
            `\`is not a function\` only if a test happens to reach it — the rest of the suite stays ` +
            `green over code it cannot run. Add the member to THIS file's fixture.`
        );
      }
    }
  }
  return problems;
}

export function selftest() {
  const problems = [];
  const iface = [
    "export interface ThingDeps {",
    "  required: () => void;",
    "  optional?: () => void;",
    "  alsoRequired: (a: string) => Promise<void>;",
    "  methodForm(a: string): Promise<void>;",
    "}",
  ].join("\n");
  const found = requiredDepsMembers(iface).get("ThingDeps");
  if (!found) problems.push("requiredDepsMembers found no ThingDeps interface");
  else {
    if (!found.includes("required")) problems.push("missed a required member");
    if (!found.includes("alsoRequired")) problems.push("missed a required member with parameters");
    if (!found.includes("methodForm")) problems.push("missed a member declared in METHOD form");
    if (found.includes("optional")) problems.push("treated an optional member as required");
  }
  return problems;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);
if (isMain) {
  const own = selftest();
  if (own.length) {
    console.error("check_test_doubles_are_complete selftest: FAILED");
    for (const p of own) console.error(`  - ${p}`);
    process.exit(1);
  }
  if (process.argv.includes("--selftest")) {
    console.log("check_test_doubles_are_complete selftest: OK");
    process.exit(0);
  }
  const problems = check();
  if (problems.length) {
    console.error(`check_test_doubles_are_complete: FAILED (${problems.length})`);
    for (const p of problems) console.error(`  - ${p}`);
    process.exit(1);
  }
  console.log("check_test_doubles_are_complete: OK (every required `*Deps` member appears in the test tree)");
}
