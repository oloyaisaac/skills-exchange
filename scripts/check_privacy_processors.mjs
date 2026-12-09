#!/usr/bin/env node
/**
 * R09: a telemetry dependency must be named in the processor list before it is added to the build.
 *
 * `docs/privacy/PROCESSORS.md` states its own rule:
 *
 *   "A processor must not be enabled in production until this table names it, its data categories and
 *    its transfer basis."
 *
 * Nothing enforced it. That is the same defect the audit records repeatedly — a rule written in prose
 * is a suggestion — and it matters more here than most, because the failure has a delay: a telemetry
 * SDK added to `app/build.gradle.kts` starts sending on first launch in production, and the omission
 * is discovered by a privacy reviewer, not by a test.
 *
 * The app is close to this line: `docs/privacy/CRASH_REPORTING.md` is an unapproved proposal to add a
 * crash reporter. This guard makes the next step of that proposal fail loudly if someone adds the
 * dependency first.
 *
 * Scope, deliberately narrow: SDKs whose primary purpose is diagnostics or analytics. A Firebase
 * module that happens to emit usage data (`firebase-ai`) is a product feature whose processor row
 * already exists; this is not an attempt to enumerate every telemetry path in every library.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const ROOT = process.cwd();

/** Dependency coordinate fragment -> the name PROCESSORS.md must contain. */
const TELEMETRY = [
  ["firebase-crashlytics", "Crashlytics"],
  ["firebase-analytics", "Analytics"],
  ["firebase-perf", "Performance"],
  ["play-services-measurement", "Analytics"],
  ["sentry", "Sentry"],
  ["bugsnag", "Bugsnag"],
  ["instabug", "Instabug"],
  ["newrelic", "New Relic"],
  ["datadog", "Datadog"],
  ["amplitude", "Amplitude"],
  ["mixpanel", "Mixpanel"],
  ["segment", "Segment"],
];

const BUILD_FILES = ["app/build.gradle.kts", "gradle/libs.versions.toml"];

function readIfPresent(root, rel) {
  const full = path.join(root, rel);
  return fs.existsSync(full) ? fs.readFileSync(full, "utf8") : "";
}

/** Commented-out dependencies are not dependencies; strip comment lines before searching. */
function stripComments(text) {
  return text
    .split("\n")
    .map((line) => {
      const trimmed = line.trim();
      if (trimmed.startsWith("//") || trimmed.startsWith("#")) return "";
      const blockComment = line.indexOf("/*");
      return blockComment === -1 ? line : line.slice(0, blockComment);
    })
    .join("\n");
}

export function audit(root = ROOT) {
  const processors = readIfPresent(root, "docs/privacy/PROCESSORS.md");
  if (processors === "") {
    return ["docs/privacy/PROCESSORS.md is missing — the processor rule cannot be checked"];
  }
  const build = BUILD_FILES.map((rel) => stripComments(readIfPresent(root, rel))).join("\n");
  const problems = [];
  for (const [coordinate, name] of TELEMETRY) {
    const used = build.toLowerCase().includes(coordinate.toLowerCase());
    if (!used) continue;
    // The processor table is markdown; the name must appear in a table row, not in prose about a rule.
    const inTable = processors
      .split("\n")
      .some((line) => line.startsWith("|") && line.toLowerCase().includes(name.toLowerCase()));
    if (!inTable) {
      problems.push(
        `${coordinate} is a dependency but ${name} is not named in docs/privacy/PROCESSORS.md — ` +
          "its rule 1 forbids enabling a processor that the table does not describe"
      );
    }
  }
  return problems;
}

/** The proposal must say it is unapproved; a proposal that reads as policy is the hazard. */
export function auditProposalStatus(root = ROOT) {
  const rel = "docs/privacy/CRASH_REPORTING.md";
  const text = readIfPresent(root, rel);
  if (text === "") return [];
  const build = BUILD_FILES.map((file) => stripComments(readIfPresent(root, file))).join("\n");
  const enabled = /firebase-crashlytics|sentry|bugsnag/i.test(build);
  if (!enabled) return [];
  if (!/Status: PROPOSAL/.test(text)) return [];
  return [
    `${rel} still says "Status: PROPOSAL" but a crash reporter is in the build — ` +
      "record the approval in DECISIONS.md and update this document before shipping it",
  ];
}

function main() {
  if (process.argv.includes("--selftest")) return selftest();
  const problems = [...audit(), ...auditProposalStatus()];
  if (problems.length > 0) {
    for (const problem of problems) console.error(`  - ${problem}`);
    console.error(`\ncheck_privacy_processors: ${problems.length} processor rule violation(s)`);
    process.exit(1);
  }
  console.log("check_privacy_processors: OK (no telemetry dependency is missing from the processor list)");
}

function selftest() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "cpp-"));
  const cases = [];
  const write = (rel, body) => {
    const full = path.join(tmp, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, body);
  };
  const reset = () => fs.rmSync(tmp, { recursive: true, force: true });
  const run = (name, files, expectFail) => {
    reset();
    for (const [rel, body] of Object.entries(files)) write(rel, body);
    const found = [...audit(tmp), ...auditProposalStatus(tmp)];
    cases.push({ name, ok: expectFail ? found.length > 0 : found.length === 0, detail: found.join("; ") });
  };

  const table = `| Processor | Purpose |\n|---|---|\n| Google Firebase (Authentication) | Accounts |\n`;
  const lean = `dependencies {\n  implementation("com.google.firebase:firebase-auth")\n}\n`;

  run("no telemetry dependency passes", {
    "docs/privacy/PROCESSORS.md": table,
    "app/build.gradle.kts": lean,
  }, false);

  run("an unlisted crash reporter fails", {
    "docs/privacy/PROCESSORS.md": table,
    "app/build.gradle.kts": `${lean}implementation("com.google.firebase:firebase-crashlytics")\n`,
  }, true);

  run("a commented-out crash reporter is not a dependency", {
    "docs/privacy/PROCESSORS.md": table,
    "app/build.gradle.kts": `${lean}// implementation("com.google.firebase:firebase-crashlytics")\n`,
  }, false);

  run("a listed crash reporter passes", {
    "docs/privacy/PROCESSORS.md": `${table}| Firebase Crashlytics | Crash diagnostics |\n`,
    "app/build.gradle.kts": `${lean}implementation("com.google.firebase:firebase-crashlytics")\n`,
  }, false);

  run("an unlisted analytics SDK fails", {
    "docs/privacy/PROCESSORS.md": table,
    "gradle/libs.versions.toml": `analytics = { group = "com.google.firebase", name = "firebase-analytics" }\n`,
  }, true);

  run("shipping a reporter while the doc is still a proposal fails", {
    "docs/privacy/PROCESSORS.md": `${table}| Firebase Crashlytics | Crash diagnostics |\n`,
    "docs/privacy/CRASH_REPORTING.md": `# Proposal\n\nStatus: PROPOSAL — not approved.\n`,
    "app/build.gradle.kts": `${lean}implementation("com.google.firebase:firebase-crashlytics")\n`,
  }, true);

  run("an approved doc with the reporter in the build passes", {
    "docs/privacy/PROCESSORS.md": `${table}| Firebase Crashlytics | Crash diagnostics |\n`,
    "docs/privacy/CRASH_REPORTING.md": `# Decision\n\nStatus: APPROVED 2026-12-02.\n`,
    "app/build.gradle.kts": `${lean}implementation("com.google.firebase:firebase-crashlytics")\n`,
  }, false);

  reset();
  const failed = cases.filter((c) => !c.ok);
  for (const c of cases) console.log(`  ${c.ok ? "ok  " : "FAIL"} ${c.name}${c.ok ? "" : ` — ${c.detail}`}`);
  if (failed.length > 0) {
    console.error(`check_privacy_processors --selftest: ${failed.length} failed`);
    process.exit(1);
  }
  console.log(`check_privacy_processors --selftest: OK (${cases.length} cases)`);
}

main();
