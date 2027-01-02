#!/usr/bin/env node
/**
 * REM-048: a release must never be destructive.
 *
 * `fallbackToDestructiveMigration()` makes Room DROP every table and recreate it when it meets a
 * schema version it has no migration for. That is the right convenience for a prototype and the
 * wrong behaviour for a marketplace whose local database holds a resident's jobs, escrow state and
 * unsent work: the upgrade silently erases them, and the user's first sign of it is that their
 * history is gone. There is exactly one legitimate response to "no migration for version N", and it
 * is to write the migration.
 *
 * This checks the database builder, because that is the only place the decision is made:
 *
 *  1. no `fallbackToDestructiveMigration` variant anywhere in main source, and
 *  2. the builder still calls `addMigrations`, so the alternative to the fallback is actually wired
 *     and the check above is not passing on a builder that migrates nothing.
 *
 * It is a source check. It cannot prove every migration is correct -- DatabaseMigrationChainTest
 * does that, by running the chain -- it proves the app cannot choose to drop the data instead.
 */
import fs from "node:fs";
import path from "node:path";

const DB_FILE = "app/src/main/java/com/example/data/db/AppDatabase.kt";
const MAIN_ROOT = "app/src/main/java";

/** Every spelling Room has offered for the destructive fallback. */
const DESTRUCTIVE = [
  "fallbackToDestructiveMigration",
  "fallbackToDestructiveMigrationOnDowngrade",
  "fallbackToDestructiveMigrationFrom",
];

function walk(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else if (entry.name.endsWith(".kt")) out.push(full);
  }
  return out;
}

export function check(rootDir) {
  const problems = [];
  const absolute = path.join(rootDir, MAIN_ROOT);
  if (!fs.existsSync(absolute)) return [`cannot verify migration safety: ${MAIN_ROOT} is missing`];

  for (const file of walk(absolute)) {
    // Comments discuss the fallback precisely to say why it is not used; only code counts.
    const code = fs
      .readFileSync(file, "utf8")
      .split("\n")
      .map((line) => (line.trim().startsWith("//") ? "" : line))
      .join("\n");
    for (const spelling of DESTRUCTIVE) {
      if (code.includes(spelling)) {
        problems.push(
          `${path.relative(rootDir, file)} calls ${spelling}: an unmigratable version would DROP ` +
            `every table, erasing jobs and escrow state the user has not synced. Write the migration.`
        );
      }
    }
  }

  const builderPath = path.join(rootDir, DB_FILE);
  if (!fs.existsSync(builderPath)) {
    problems.push(`cannot verify migration safety: ${DB_FILE} is missing`);
    return problems;
  }
  const builder = fs.readFileSync(builderPath, "utf8");
  if (!/\.addMigrations\s*\(/.test(builder)) {
    problems.push(
      `${DB_FILE} no longer calls addMigrations; without it the only route past a version bump ` +
        `is the destructive fallback this guard forbids`
    );
  }
  return problems;
}

function runSelfTest() {
  let failures = 0;
  const expect = (label, got, wantFail) => {
    const failed = got.length > 0;
    if (failed !== wantFail) {
      console.error(`  selftest '${label}': expected ${wantFail ? "failure" : "pass"}, got ${failed ? got[0] : "pass"}`);
      failures += 1;
    } else {
      console.log(`  selftest '${label}': correct`);
    }
  };
  const tmp = fs.mkdtempSync(path.join(process.env.TMPDIR || "/tmp", "migsafe-"));
  const dbDir = path.join(tmp, "app/src/main/java/com/example/data/db");
  fs.mkdirSync(dbDir, { recursive: true });
  const write = (builderBody) => fs.writeFileSync(path.join(dbDir, "AppDatabase.kt"), builderBody);

  write("Room.databaseBuilder(ctx, AppDatabase::class.java, \"app\").addMigrations(*ALL)\n");
  expect("migrations wired, no fallback", check(tmp), false);

  write("Room.databaseBuilder(ctx, AppDatabase::class.java, \"app\").fallbackToDestructiveMigration().build()\n");
  expect("the destructive fallback is called", check(tmp), true);

  write("Room.databaseBuilder(ctx, AppDatabase::class.java, \"app\").fallbackToDestructiveMigrationOnDowngrade().build()\n");
  expect("the downgrade-only fallback is still destructive", check(tmp), true);

  write("Room.databaseBuilder(ctx, AppDatabase::class.java, \"app\").build()\n");
  expect("no migrations wired at all", check(tmp), true);

  write("// never call fallbackToDestructiveMigration() here\nRoom.databaseBuilder(ctx, AppDatabase::class.java, \"app\").addMigrations(*ALL)\n");
  expect("a comment explaining the rule is allowed", check(tmp), false);

  fs.rmSync(tmp, { recursive: true, force: true });
  if (failures > 0) {
    console.error(`check_migration_safety --selftest: ${failures} case(s) failed`);
    process.exit(1);
  }
  console.log("check_migration_safety --selftest: OK (5 cases: fallback and missing migrations refused, comments allowed)");
}

function main() {
  if (process.argv.includes("--selftest")) return runSelfTest();
  const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
  const problems = check(root);
  if (problems.length > 0) {
    console.error(`Migration-safety check failed (${problems.length} problem(s)):`);
    for (const problem of problems) console.error(`  - ${problem}`);
    process.exit(1);
  }
  console.log(
    "check_migration_safety: OK (no destructive fallback in main source; the builder wires " +
      "addMigrations, so a version bump must be migrated rather than dropped)"
  );
}

if (import.meta.url === `file://${process.argv[1]}`) main();
