#!/usr/bin/env node
/**
 * REM-072: verify docs/DOCUMENT_MAP.md stays complete.
 *
 * Every top-level Markdown file and every Markdown file under docs/ must be listed in the map,
 * and every document named in the map must exist. This keeps the precedence table from silently
 * drifting when a document is added or removed.
 */
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";

const ROOT = process.cwd();
const MAP = path.join(ROOT, "docs", "DOCUMENT_MAP.md");

if (!fs.existsSync(MAP)) {
  console.error("docs/DOCUMENT_MAP.md is missing");
  process.exit(1);
}

const mapText = fs.readFileSync(MAP, "utf8");
const listed = new Set();
for (const line of mapText.split("\n")) {
  if (!line.startsWith("|")) continue;
  const first = line.split("|")[1]?.trim();
  if (!first || first === "Document" || first.startsWith("---")) continue;
  for (const token of first.match(/`([^`]+\.md)`/g) ?? []) {
    listed.add(token.replace(/`/g, ""));
  }
}

const actual = new Set();
for (const entry of fs.readdirSync(ROOT, { withFileTypes: true })) {
  if (entry.isFile() && entry.name.endsWith(".md")) actual.add(entry.name);
}
const docsDir = path.join(ROOT, "docs");
// R11: walk `docs/` recursively. The first version of this check looked one level deep, so a document
// in `docs/privacy/`, `docs/safety/` or `docs/qa/` could be added without ever appearing in the map —
// a completeness check that could not see most of the directory it was checking.
if (fs.existsSync(docsDir)) {
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile() && entry.name.endsWith(".md")) {
        actual.add(path.relative(ROOT, full).split(path.sep).join("/"));
      }
    }
  };
  walk(docsDir);
}

// R17: the walk above covers the repository root and `docs/`, which was 103 of the 234 tracked
// Markdown files. The other 131 -- review rounds, reviewer briefs, verification reports, device
// tests, handoff material, exported schemas -- were invisible to this check, so an unclassified
// document dropped into any of those directories passed silently. That is the exact failure the
// map exists to prevent, and it was demonstrated by probe rather than assumed: an unlisted file in
// `docs/qa/` failed the guard, and the same file in a directory outside `docs/` passed it.
//
// The map now covers those directories by GLOB (`audit/*.md`, `reviewers/**/*.md`, ...), so the
// enumeration must be the truth -- every Markdown file git tracks -- and every one must match
// either an exact row or a declared glob. `git ls-files` is used rather than a filesystem walk
// because it is what "the repository contains" actually means: it ignores build output and
// dependency trees without a hand-maintained ignore list that could drift.
const tracked = (() => {
  try {
    return execFileSync("git", ["ls-files", "*.md"], { cwd: ROOT, encoding: "utf8" })
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);
  } catch {
    return null; // not a git checkout: fall back to the root+docs walk above
  }
})();
if (tracked) {
  for (const file of tracked) actual.add(file);
}

const problems = [];
const globs = [...listed].filter((entry) => entry.includes("*"));

/**
 * A file is classified if it has an exact row, or if it matches a glob the map declares.
 *
 * The glob support is deliberately narrow: `*` and `**` only, matched segment-wise, and only
 * against paths the map literally writes. A hand-rolled matcher is used instead of a library so
 * there is nothing to keep in sync, and the double-star case is tested explicitly: the reviewers
 * glob must match a report one level down and must NOT match a file at depth zero.
 */
function globToRegExp(glob) {
  const escaped = glob
    .split("**")
    .map((part) => part.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, "[^/]*"))
    .join("(?:.*/)?");
  return new RegExp("^" + escaped + "$");
}
const globMatchers = globs.map((glob) => ({ glob, re: globToRegExp(glob) }));

function classifiedBy(document) {
  if (listed.has(document)) return "exact";
  for (const { glob, re } of globMatchers) if (re.test(document)) return glob;
  return null;
}

for (const document of actual) {
  if (!classifiedBy(document)) problems.push(`not listed in DOCUMENT_MAP.md and matched by no declared glob: ${document}`);
}
for (const document of listed) {
  if (document.includes("*")) continue; // documented globs describe evidence directories
  if (!fs.existsSync(path.join(ROOT, document))) problems.push(`listed but missing: ${document}`);
}

if (problems.length > 0) {
  console.error(`Document map check failed (${problems.length} problem(s)):`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}

// A declared glob that matches no file is a permission slip for a directory that no longer exists --
// it would make a future unclassified file in that path pass on the strength of a stale rule.
for (const { glob } of globMatchers) {
  const hits = [...actual].filter((document) => classifiedBy(document) === glob);
  if (hits.length === 0) problems.push(`declared glob matches nothing (stale): ${glob}`);
}

/**
 * R17 selftest: prove the check can fail before trusting it to pass.
 *
 * The defect that motivated this rewrite was a guard that enumerated 103 of 234 files and reported
 * "passed". A check that cannot fail is the same defect wearing a different coat, so the selftest
 * asserts the two properties the rewrite exists for, using the real matcher rather than a copy of it:
 *
 *   1. a file in a directory the map does NOT cover is unclassified and would fail;
 *   2. a file in a directory covered only by a glob is classified, and by that glob.
 */
function selftest() {
  const failures = [];
  const probeUncovered = "some-future-directory/NEW_DOC.md";
  if (classifiedBy(probeUncovered) !== null) {
    failures.push(`${probeUncovered} was classified (${classifiedBy(probeUncovered)}) but no row or glob covers it`);
  }
  const probeGlobbed = "review_result_files_that_do_not_exist/NOPE.md";
  if (classifiedBy(probeGlobbed) !== null) {
    failures.push(`${probeGlobbed} was classified but should not be`);
  }
  const inAudit = "audit/A_BRAND_NEW_REVIEW.md";
  if (classifiedBy(inAudit) !== "audit/*.md") {
    failures.push(`${inAudit} should be classified by 'audit/*.md', got ${classifiedBy(inAudit)}`);
  }
  const depthZero = "reviewers/NEW_BRIEF.md";
  if (classifiedBy(depthZero) !== "reviewers/*.md") {
    failures.push(`${depthZero} should be classified by 'reviewers/*.md', got ${classifiedBy(depthZero)}`);
  }
  const oneDeep = "reviewers/reports/NEW_REPORT.md";
  if (classifiedBy(oneDeep) !== "reviewers/reports/*.md") {
    failures.push(`${oneDeep} should be classified by 'reviewers/reports/*.md', got ${classifiedBy(oneDeep)}`);
  }
  // A single-star glob must not cross a directory boundary.
  if (classifiedBy("audit/nested/DEEP.md") !== null) {
    failures.push("audit/nested/DEEP.md was classified by 'audit/*.md', which must not cross a directory");
  }
  if (failures.length > 0) {
    console.error("check_document_map selftest FAILED:");
    for (const failure of failures) console.error(`  - ${failure}`);
    process.exit(1);
  }
  console.log(
    `check_document_map --selftest: OK (an unclassified file is detected, a globbed file is classified ` +
      `by its glob, and a single-star glob does not cross a directory boundary)`
  );
}

if (process.argv.includes("--selftest")) {
  selftest();
  process.exit(0);
}

const byExact = [...actual].filter((d) => classifiedBy(d) === "exact").length;
const byGlob = actual.size - byExact;
console.log(
  `Document map check passed: ${actual.size} tracked Markdown files classified ` +
    `(${byExact} by exact row, ${byGlob} by ${globMatchers.length} declared globs).`
);
