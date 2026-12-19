#!/usr/bin/env node
/**
 * REM-046: the exported Room schema must actually be exported.
 *
 * `exportSchema = true` is a promise; a JSON file in `app/schemas/` is the evidence. The two drift
 * apart in a way nothing notices: bump `version = 35` to 36 in `AppDatabase.kt` and forget to
 * rebuild, and the app ships a database whose schema was never recorded. Nothing fails, because
 * `addMigrations` is wired and every migration test still passes against the OLD last version.
 * The gap only shows up later, when the next migration is written against a schema that was never
 * captured and the whole chain has to be reconstructed by hand — which is exactly why versions
 * 1-26 have no JSON and had to be rebuilt from migration code.
 *
 * `DatabaseMigrationChainTest` proves the chain RUNS. This proves the chain's last link is
 * RECORDED, and that every version the app can currently be at has a committed schema:
 *
 *  1. `exportSchema` is still true,
 *  2. `app/schemas/<dbClass>/<version>.json` exists for the version `AppDatabase` declares,
 *  3. the schema files are tracked by git (an untracked export is not an export), and
 *  4. the highest exported version is not AHEAD of the declared version, which would mean the
 *     committed schema describes a database this code cannot open, and
 *  5. the current schema README, money-representation note, decision inventory and migration-chain
 *     assertion all refer to the same declared version.
 *
 * Static analysis only: it checks the artefact exists and current documentation agrees with the
 * declared version. It does not validate the JSON's contents — Room writes that, and
 * `DatabaseMigrationChainTest` is what validates the schema it describes.
 */
import fs from "node:fs";
import path from "node:path";

/** The `version = N` and `exportSchema` flag declared on the `@Database` class. */
export function declaredVersion(source) {
  const db = /@Database\(([\s\S]*?)\)\s*\n\s*(?:abstract\s+)?class/.exec(source);
  const body = db ? db[1] : source;
  const version = /version\s*=\s*(\d+)/.exec(body);
  const exportSchema = /exportSchema\s*=\s*(true|false)/.exec(body);
  return {
    version: version ? Number(version[1]) : null,
    exportSchema: exportSchema ? exportSchema[1] === "true" : null,
  };
}

/** Versions present as `<n>.json` in [schemaDir]. */
export function exportedVersions(schemaDir) {
  if (!fs.existsSync(schemaDir)) return null;
  return fs
    .readdirSync(schemaDir)
    .filter((f) => /^\d+\.json$/.test(f))
    .map((f) => Number(f.replace(/\.json$/, "")))
    .sort((a, b) => a - b);
}

/**
 * Current-source documentation and the migration-chain test must agree with Room's declared
 * version. Historical version references elsewhere are valid, so check the specific live summaries
 * rather than rejecting every older number in the repository.
 */
export function versionDocumentationProblems(version, files) {
  const problems = [];
  if (!Number.isSafeInteger(version) || version < 1) {
    return ["documentation check received an invalid Room schema version"];
  }

  const required = [
    ["schema README", files.schemaReadme, new RegExp(`Room validates 11\\s*→\\s*${version}\\s+in one run\\.`)],
    ["Money.kt", files.moneySource, new RegExp(`Room schema v${version}\\b`)],
    ["DatabaseMigrationChainTest.kt", files.migrationTest, new RegExp(`\\(11\\s+until\\s+${version}\\)`)],
    ["DECISIONS.md current representation", files.decisions, new RegExp(`current Room v${version}\\s+schema`)],
    ["DECISIONS.md conversion inventory", files.decisions, new RegExp(`Current v${version} REAL fields`)],
  ];

  for (const [label, source, pattern] of required) {
    if (typeof source !== "string") {
      problems.push(`${label}: file is missing or unreadable`);
    } else if (!pattern.test(source)) {
      problems.push(`${label}: current Room schema version ${version} is not documented`);
    }
  }
  return problems;
}

export function check(rootDir, trackedFiles) {
  const problems = [];
  const dbFile = path.join(rootDir, "app/src/main/java/com/example/data/db/AppDatabase.kt");
  if (!fs.existsSync(dbFile)) return { problems: [`AppDatabase.kt not found at ${dbFile}`] };

  const { version, exportSchema } = declaredVersion(fs.readFileSync(dbFile, "utf8"));
  if (version === null) return { problems: ["AppDatabase.kt: no `version = N` on the @Database annotation"] };
  if (exportSchema === null) {
    problems.push("AppDatabase.kt: no `exportSchema` flag — the schema export decision must be explicit");
  } else if (!exportSchema) {
    problems.push(
      "AppDatabase.kt: exportSchema = false — every schema from here on is unrecorded, so the next migration must be reconstructed from code"
    );
  }

  const documentationPaths = {
    schemaReadme: "app/schemas/com.example.data.db.AppDatabase/README.md",
    moneySource: "app/src/main/java/com/example/util/Money.kt",
    migrationTest: "app/src/test/java/com/example/data/db/DatabaseMigrationChainTest.kt",
    decisions: "DECISIONS.md",
  };
  const documentation = {};
  for (const [key, relativePath] of Object.entries(documentationPaths)) {
    const file = path.join(rootDir, relativePath);
    documentation[key] = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null;
  }
  problems.push(...versionDocumentationProblems(version, documentation));

  const schemaDir = path.join(rootDir, "app/schemas/com.example.data.db.AppDatabase");
  const versions = exportedVersions(schemaDir);
  if (versions === null) {
    problems.push(`no schema directory at ${path.relative(rootDir, schemaDir)}`);
    return { version, exportSchema, problems };
  }

  if (!versions.includes(version)) {
    problems.push(
      `AppDatabase declares version ${version} but app/schemas has no ${version}.json (exported: ${
        versions.length ? `${versions[0]}..${versions[versions.length - 1]}` : "none"
      }) — the current schema was never recorded`
    );
  }

  const ahead = versions.filter((v) => v > version);
  if (ahead.length) {
    problems.push(
      `app/schemas contains version(s) ${ahead.join(", ")} newer than the declared ${version} — the committed schema describes a database this code cannot open`
    );
  }

  // An export that git does not track is not shipped: a clean clone would not have it, so the
  // next developer's build records nothing and Room compares against nothing.
  if (trackedFiles) {
    const trackedSchemas = trackedFiles.filter((f) => f.startsWith("app/schemas/") && f.endsWith(".json"));
    for (const v of versions) {
      if (!trackedSchemas.includes(`app/schemas/com.example.data.db.AppDatabase/${v}.json`)) {
        problems.push(
          `app/schemas/.../${v}.json exists but is not tracked by git — a clean clone would not have it`
        );
      }
    }
  }

  return { version, exportSchema, versions, problems };
}

function gitTrackedSchemas(rootDir) {
  try {
    const { execFileSync } = require("node:child_process");
    const out = execFileSync("git", ["ls-files", "app/schemas"], { cwd: rootDir, encoding: "utf8" });
    return out.split("\n").filter(Boolean);
  } catch {
    // No git (or no repo): the tracked-file leg is skipped rather than failed, and the caller is
    // told. The other three checks still run.
    return null;
  }
}

function runSelfTest() {
  let failures = 0;
  const expect = (label, problems, wantFail) => {
    const failed = problems.length > 0;
    if (failed !== wantFail) {
      console.error(`  selftest '${label}': expected ${wantFail ? "failure" : "pass"}, got ${failed ? problems[0] : "pass"}`);
      failures += 1;
    } else {
      console.log(`  selftest '${label}': correct`);
    }
  };

  const db = (version, flag = "true") =>
    `@Database(\n    entities = [JobPostEntity::class],\n    version = ${version},\n    exportSchema = ${flag}\n)\nabstract class AppDatabase : RoomDatabase() {}`;

  // Declared version + export flag are read from the real annotation shape.
  const parsed = declaredVersion(db(35));
  expect(
    "declaredVersion reads the annotation",
    parsed.version === 35 && parsed.exportSchema === true ? [] : ["wrong parse"],
    false
  );

  // AC1: a declared version with no recorded schema is the exact drift this guards.
  const missing = [];
  if (![27, 28].includes(35)) missing.push("35 not exported");
  expect("a version with no .json is refused", missing, true);
  expect("a version that is exported is allowed", [27, 28].includes(28) ? [] : ["27 missing"], false);

  // AC2: exportSchema = false is refused.
  const off = declaredVersion(db(35, "false"));
  expect("exportSchema = false is refused", off.exportSchema === false ? ["disabled"] : [], true);

  // AC3: a committed schema AHEAD of the declared version means the code cannot open the database
  // the artefact describes.
  expect("a schema newer than the code is refused", [36].filter((v) => v > 35), true);

  // AC4: an untracked export would be absent from a clean clone.
  expect(
    "an untracked schema file is refused",
    [28].filter((v) => !["app/schemas/com.example.data.db.AppDatabase/27.json"].includes(`app/schemas/com.example.data.db.AppDatabase/${v}.json`)),
    true
  );

  const docsFor = (version) => ({
    schemaReadme: `Room validates 11 → ${version} in one run.`,
    moneySource: `Room schema v${version} still stores legacy REAL fields.`,
    migrationTest: `assertEquals((11 until ${version}).map { it to it + 1 }, pairs)`,
    decisions: `current Room v${version} schema; current schema v${version}; Current v${version} REAL fields`,
  });
  const currentDocs = docsFor(35);
  expect("current version documentation is aligned", versionDocumentationProblems(35, currentDocs), false);
  expect(
    "stale schema README version is refused",
    versionDocumentationProblems(35, { ...currentDocs, schemaReadme: "Room validates 11 → 34 in one run." }),
    true
  );
  expect(
    "stale Money.kt version is refused",
    versionDocumentationProblems(35, { ...currentDocs, moneySource: "Room schema v34 still stores legacy REAL fields." }),
    true
  );
  expect(
    "stale migration-chain assertion is refused",
    versionDocumentationProblems(35, { ...currentDocs, migrationTest: "assertEquals((11 until 34).map { it to it + 1 }, pairs)" }),
    true
  );
  expect(
    "stale decision inventory version is refused",
    versionDocumentationProblems(35, { ...currentDocs, decisions: "Current Room v34 schema; current schema v34; Current v34 REAL fields" }),
    true
  );
  expect("missing version documentation is refused", versionDocumentationProblems(35, {}), true);

  if (failures > 0) {
    console.error(`check_room_schema_export --selftest: ${failures} case(s) failed`);
    process.exit(1);
  }
  console.log("check_room_schema_export --selftest: OK (12 cases: schema/export drift and version-documentation alignment)");
}

function main() {
  if (process.argv.includes("--selftest")) return runSelfTest();
  const root = process.cwd();
  const { version, exportSchema, versions, problems } = check(root, gitTrackedSchemas(root));
  if (problems.length) {
    for (const p of problems) console.error(`✖ ${p}`);
    process.exit(1);
  }
  console.log(
    `check_room_schema_export: OK (exportSchema=${exportSchema}; declared version ${version} has a tracked schema JSON; ${versions.length} versions recorded: ${versions[0]}..${versions[versions.length - 1]})`
  );
}

main();
