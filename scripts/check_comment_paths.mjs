#!/usr/bin/env node
/**
 * R12: a comment that cites a file must cite a file that exists.
 *
 * `check_doc_links.mjs` walks Markdown only. Source comments are where paths rot unnoticed:
 * `values/strings.xml` cited `scripts/check_hardcoded_copy.mjs`, which has never existed (the real
 * guard is `check_ui_copy.mjs`), and `values-sw/strings.xml` cited `docs/ux/LOCALISATION.md` when the
 * real file is `docs/ux/ACCESSIBILITY_AND_LOCALISATION.md`. Both read as authoritative — a comment
 * pointing at a guard that is not there is worse than no comment, because it tells the reader the
 * debt is policed when it is not.
 *
 * Scope, deliberately narrow:
 * - Kotlin, XML and JavaScript sources, excluding tests and vendored trees.
 * - Only paths that are repo-relative and end in a known extension. Bare filenames are skipped:
 *   "strings.xml" may legitimately mean "the one in this module".
 * - Only paths that look like a citation: inside a comment, or a string that starts `scripts/` or
 *   `docs/` or `app/`. A URL fragment or an example path is not a claim about this repository.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const ROOT = process.cwd();
const SKIP_DIRS = new Set([
  "node_modules", ".git", "build", ".gradle", "lib", "dist", "coverage", "__pycache__",
]);

/**
 * Only shipped code is policed. `scripts/` is excluded on purpose: a guard's selftest names
 * hypothetical files by construction (`app/src/main/java/com/example/ui/Foo.kt`), so scanning it
 * would flag every fixture and teach the reader to ignore the check. The defect this exists to catch
 * is a comment in *shipped* code that sends a reader to a guard or doc that is not there.
 */
const SCAN_DIRS = ["app/src/main", "functions/src", ".github/workflows"];

/** Build output. Absent in a fresh checkout, so a citation of it cannot be resolved here. */
const GENERATED_PREFIXES = ["app/build/", "functions/lib/", "build/", "dist/", "coverage/"];

const EXTENSIONS = new Set([".kt", ".kts", ".xml", ".js", ".mjs", ".ts", ".toml", ".yml", ".yaml"]);

const CITED = /(?<![\w/.-])((?:scripts|docs|app|functions|rules-test|audit)\/[A-Za-z0-9_.\-/]+\.(?:mjs|js|kt|kts|xml|md|json|toml|yml|yaml|rules|java|gradle)(?![\w/]))/g;

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) walk(path.join(dir, entry.name), out);
    } else if (EXTENSIONS.has(path.extname(entry.name))) {
      out.push(path.join(dir, entry.name));
    }
  }
  return out;
}

/** True when `index` falls inside a line/block comment of the given language. */
function inComment(text, index) {
  const lineStart = text.lastIndexOf("\n", index) + 1;
  const beforeOnLine = text.slice(lineStart, index);
  if (beforeOnLine.includes("//")) return true;
  const blockOpen = text.lastIndexOf("/*", index);
  const blockClose = text.lastIndexOf("*/", index);
  if (blockOpen !== -1 && blockOpen > blockClose) return true;
  // XML/HTML comments
  const xmlOpen = text.lastIndexOf("<!--", index);
  const xmlClose = text.lastIndexOf("-->", index);
  if (xmlOpen !== -1 && xmlOpen > xmlClose) return true;
  // A bare string literal that is clearly a repo path also counts as a citation.
  return /["'`]\s*$/.test(beforeOnLine);
}

function audit(root = ROOT) {
  const problems = [];
  const files = [];
  for (const dir of SCAN_DIRS) {
    const full = path.join(root, dir);
    if (fs.existsSync(full)) walk(full, files);
  }
  for (const file of files) {
    const rel = path.relative(root, file).split(path.sep).join("/");
    if (GENERATED_PREFIXES.some((prefix) => rel.startsWith(prefix))) continue;
    const text = fs.readFileSync(file, "utf8");
    for (const match of text.matchAll(CITED)) {
      const cited = match[1];
      if (GENERATED_PREFIXES.some((prefix) => cited.startsWith(prefix))) continue;
      if (cited.includes("...")) continue; // an abbreviated path is not a citation of one file
      if (!inComment(text, match.index)) continue;
      const resolved = path.join(root, cited);
      if (fs.existsSync(resolved)) continue;
      const line = text.slice(0, match.index).split("\n").length;
      problems.push(`${rel}:${line} cites ${cited}, which does not exist`);
    }
  }
  return problems;
}

function main() {
  const args = process.argv.slice(2);
  if (args.includes("--selftest")) return selftest();
  const problems = audit();
  if (problems.length > 0) {
    for (const problem of problems) console.error(`  - ${problem}`);
    console.error(`\ncheck_comment_paths: ${problems.length} cited path(s) do not exist`);
    process.exit(1);
  }
  console.log("check_comment_paths: OK (every path cited in a source comment exists)");
}

function selftest() {
  const fsos = fs.mkdtempSync(path.join(os.tmpdir(), "cmp-"));
  const cases = [];
  const run = (name, files, expectFail) => {
    for (const [rel, body] of Object.entries(files)) {
      const full = path.join(fsos, rel);
      fs.mkdirSync(path.dirname(full), { recursive: true });
      fs.writeFileSync(full, body);
    }
    const found = audit(fsos);
    const ok = expectFail ? found.length > 0 : found.length === 0;
    cases.push({ name, ok, detail: found.join("; ") });
    fs.rmSync(fsos, { recursive: true, force: true });
  };

  run("a comment citing a real file passes", {
    "app/src/main/A.kt": "// see docs/real.md for the rationale\nclass A\n",
    "docs/real.md": "# real\n",
  }, false);

  run("a comment citing a missing file fails", {
    "app/src/main/A.kt": "// see scripts/check_hardcoded_copy.mjs for the baseline\nclass A\n",
  }, true);

  run("a missing path in a non-comment code line passes", {
    "app/src/main/A.kt": "val p = somethingElse\n",
  }, false);

  run("a bare filename is not treated as a citation", {
    "app/src/main/A.kt": "// keep strings.xml in sync\nclass A\n",
  }, false);

  run("an XML comment is scanned", {
    "app/src/main/res/values/strings.xml": "<!-- see docs/ux/LOCALISATION.md -->\n<resources/>\n",
  }, true);

  run("generated build output is not a citation", {
    "app/src/main/A.kt": "// see app/build/reports/lint-results-debug.xml\nclass A\n",
  }, false);

  const failed = cases.filter((c) => !c.ok);
  for (const c of cases) {
    console.log(`  ${c.ok ? "ok  " : "FAIL"} ${c.name}${c.ok ? "" : ` — ${c.detail}`}`);
  }
  if (failed.length > 0) {
    console.error(`check_comment_paths --selftest: ${failed.length} failed`);
    process.exit(1);
  }
  console.log(`check_comment_paths --selftest: OK (${cases.length} cases)`);
}

main();
