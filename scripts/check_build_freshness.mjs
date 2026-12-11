#!/usr/bin/env node
/**
 * R16-2: tests run the COMPILED artifact, so a stale `lib/` is a lie.
 *
 * ## Why this exists
 *
 * Every suite imports `lib/*.js`, never `src/*.ts`, because that is the code Cloud Functions actually
 * runs. That is the right choice (see `COVERAGE_ARCHITECTURE_REPORT.md`), but it has a sharp edge:
 * `lib/` is generated and is **not tracked by git** (`git ls-tree origin/main -- functions/lib` is
 * empty). Edit `src/`, run `npm test` without rebuilding, and you are testing the previous compile —
 * green or red for code that is no longer in the tree.
 *
 * This was not theoretical. During the PR #176 review, restoring `src/index.ts` without re-running
 * `tsc` left an old `lib/index.js` containing a deliberately reintroduced defect, and `npm test`
 * reported 3 failures against source that was correct.
 *
 * CI is already safe: `.github/workflows/ci.yml` runs `npm run build` before `npm test`. Local runs
 * were not, and nothing said so.
 *
 * ## What it checks
 *
 * For each `src/**\/*.ts` there is a `lib/**\/*.js` that is at least as new, and every `.js` has a
 * source. Compares mtimes, which is exactly what "did I rebuild after editing" means.
 *
 * `--watch` is not offered on purpose: the correct action is always the same, and a guard that
 * rebuilds can mask a broken build.
 *
 * ## Escape hatch
 *
 * `SKILLS_EXCHANGE_SKIP_BUILD_FRESHNESS=1` skips the check. It exists for one legitimate case: running
 * a single test file while iterating, where you know you have not touched `src/`. It is deliberately
 * awkward to type and prints a loud notice, because the failure mode it prevents is silent.
 *
 * Run: node scripts/check_build_freshness.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const functionsDir = path.join(root, "functions");
const srcDir = path.join(functionsDir, "src");
const libDir = path.join(functionsDir, "lib");

/** Every file under `dir` with one of `extensions`, as POSIX paths relative to it. */
function walk(dir, extensions) {
  if (!fs.existsSync(dir)) return null;
  const found = [];
  const visit = (current) => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const next = path.join(current, entry.name);
      if (entry.isDirectory()) visit(next);
      else if (entry.isFile() && extensions.some((ext) => entry.name.endsWith(ext))) {
        found.push(path.relative(dir, next).split(path.sep).join("/"));
      }
    }
  };
  visit(dir);
  return found;
}

/** Returns the list of problems found under `functionsRoot`. Empty means the build is fresh. */
export function problems(functionsRoot) {
  const found = [];
  const src = path.join(functionsRoot, "src");
  const lib = path.join(functionsRoot, "lib");

  const sources = walk(src, [".ts"]);
  if (sources === null) return [`no ${path.relative(root, src)} directory — there is nothing to compile`];
  const compiled = walk(lib, [".js"]);
  if (compiled === null) {
    return [`no ${path.relative(root, lib)} directory — run \`npm run build\` before testing`];
  }

  const compiledSet = new Set(compiled);
  for (const file of sources) {
    const expected = file.replace(/\.ts$/, ".js");
    const libPath = path.join(lib, expected);
    if (!compiledSet.has(expected)) {
      found.push(`src/${file} has no compiled output at lib/${expected} — run \`npm run build\``);
      continue;
    }
    const srcTime = fs.statSync(path.join(src, file)).mtimeMs;
    const libTime = fs.statSync(libPath).mtimeMs;
    // A one-second tolerance absorbs filesystem timestamp granularity, not real staleness.
    if (libTime + 1000 < srcTime) {
      found.push(
        `lib/${expected} is older than src/${file} — the compiled artifact predates the source, so tests would run stale code; run \`npm run build\``,
      );
    }
  }

  // A compiled file with no source is dead weight that coverage would still count.
  const sourceSet = new Set(sources.map((file) => file.replace(/\.ts$/, ".js")));
  for (const file of compiled) {
    if (!sourceSet.has(file)) {
      found.push(`lib/${file} has no corresponding src file — it is stale output; run \`npm run build\``);
    }
  }

  return found;
}

if (process.argv.includes("--selftest")) {
  const os = await import("node:os");
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "build-freshness-"));
  const failures = [];
  const build = (spec) => {
    // spec: { "src/x.ts": mtimeSecondsAgo, "lib/x.js": mtimeSecondsAgo }
    fs.rmSync(tmp, { recursive: true, force: true });
    fs.mkdirSync(tmp, { recursive: true });
    for (const [rel, age] of Object.entries(spec)) {
      const p = path.join(tmp, rel);
      fs.mkdirSync(path.dirname(p), { recursive: true });
      fs.writeFileSync(p, "// fixture\n");
      const t = (Date.now() - age * 1000) / 1000;
      fs.utimesSync(p, t, t);
    }
  };
  const expect = (label, spec, shouldFail, needle) => {
    build(spec);
    const found = problems(tmp);
    if (shouldFail && found.length === 0) failures.push(`${label}: PASSED but should fail`);
    else if (!shouldFail && found.length > 0) failures.push(`${label}: failed but should pass (${found.join(" | ")})`);
    else if (shouldFail && needle && !found.some((m) => m.includes(needle))) {
      failures.push(`${label}: wrong reason (expected "${needle}", got: ${found.join(" | ")})`);
    }
  };
  try {
    expect("1 fresh build passes", { "src/a.ts": 100, "lib/a.js": 10 }, false);
    expect("2 stale lib is refused", { "src/a.ts": 10, "lib/a.js": 100 }, true, "older than src/a.ts");
    expect("3 missing compiled output", { "src/a.ts": 10, "lib/b.js": 5 }, true, "has no compiled output");
    expect("4 orphaned lib output", { "src/a.ts": 10, "lib/a.js": 5, "lib/gone.js": 5 }, true, "has no corresponding src file");
    expect("5 missing lib directory", { "src/a.ts": 10 }, true, "run `npm run build`");
    expect("6 missing src directory", { "lib/a.js": 10 }, true, "nothing to compile");

    if (failures.length > 0) {
      console.error("check_build_freshness selftest FAILED:");
      for (const m of failures) console.error(`  - ${m}`);
      process.exit(1);
    }
    console.log(
      "check_build_freshness --selftest: OK (fresh build passes; stale lib, missing output, orphaned output, missing lib dir and missing src dir are each refused for their intended reason)",
    );
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  process.exit(0);
}

if (process.env.SKILLS_EXCHANGE_SKIP_BUILD_FRESHNESS === "1") {
  console.log(
    "check_build_freshness: SKIPPED via SKILLS_EXCHANGE_SKIP_BUILD_FRESHNESS=1 — tests may run against stale compiled code",
  );
  process.exit(0);
}

const found = problems(functionsDir);
if (found.length > 0) {
  console.error("check_build_freshness: the compiled artifact does not match the source:");
  for (const message of found) console.error(`  - ${message}`);
  console.error("\nRun `npm run build` in functions/ (the `pretest` script does it for you).");
  process.exit(1);
}
console.log("check_build_freshness: OK (every src/*.ts has a lib/*.js at least as new)");
