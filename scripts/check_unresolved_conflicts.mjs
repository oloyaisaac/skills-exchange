#!/usr/bin/env node
/**
 * A merge conflict that was committed, not resolved.
 *
 * Six `<<<<<<< / ======= / >>>>>>>` blocks sat in `docs/qa/TEST_STRATEGY.md` on this branch and
 * reached a pushed commit. Nothing went red:
 *
 *   - the documentation job passes because the file is still valid Markdown, and the two guards that
 *     read it (`check_suite_counts`, `report_coverage_transparency --check-docs`) both use a regex
 *     that finds its match in the FIRST of the two duplicated halves and never sees the second;
 *   - the conflict happened to duplicate near-identical lines, so even the counts inside it were
 *     half right, which is the worst case: a reviewer skimming the diff sees the numbers they expect.
 *
 * A conflict marker is never content. It is the residue of an interrupted merge, it means the author
 * did not read the file they committed, and in a document that other guards parse it silently doubles
 * every claim it encloses. So it is checked as its own failure rather than trusted to a reviewer.
 *
 * ## What counts as a marker
 *
 * Git writes them at column 0, and writes them as exactly `<<<<<<<`, `=======` and `>>>>>>>` followed
 * by the branch/commit description (the last one usually carries `>>>>>>> Stashed changes`). Three
 * deliberate exclusions keep this from firing on prose that merely looks like a marker:
 *
 *   1. **indented** markers — a Markdown code sample or a nested quote indents them, and git never
 *      writes an indented one;
 *   2. **inside a fenced code block** — documentation about merge conflicts is legitimate, and a
 *      fenced example is how you write about one;
 *   3. `=======` alone is not enough — a Setext H1 underline is exactly seven `=` at column 0, which
 *      is legal Markdown that this repository uses. It is only reported when it sits between a
 *      `<<<<<<<` and its `>>>>>>>`, i.e. as part of a real conflict.
 *
 * Binary files and anything under `.git/`, `node_modules/`, `lib/` (compiled) and `build/` are skipped:
 * a marker cannot occur in a binary, and a generated file is rebuilt rather than resolved.
 *
 * Run: node scripts/check_unresolved_conflicts.mjs [--selftest]
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..");

/** Directories that are generated, vendored, or not part of the tree a reviewer reads. */
const SKIP_DIRS = new Set([
  ".git", "node_modules", "build", "dist", "out", "coverage", "lib", ".gradle", ".idea",
  "__pycache__", ".venv", "target", ".next", ".nuxt", ".output", ".turbo",
]);

/** Extensions that are text. Anything else is assumed binary and not read. */
const TEXT_EXT = new Set([
  ".md", ".mjs", ".js", ".cjs", ".ts", ".tsx", ".jsx", ".json", ".yml", ".yaml", ".txt",
  ".xml", ".html", ".css", ".kt", ".kts", ".gradle", ".properties", ".rules", ".sh", ".toml",
]);

// `<<<<<<<` / `>>>>>>>` at column 0 with an optional description; seven or more of the character.
const OPEN = /^<{7}(?:\s|$)/;
const CLOSE = /^>{7}(?:\s|$)/;
// Seven `=` and nothing else. A Setext underline looks identical, so this is only a marker when it is
// bracketed by an OPEN above it and a CLOSE below it.
const SEP = /^={7}$/;

/**
 * Finds unresolved conflict blocks in one file's text.
 *
 * Returns `{ line, kind }` for the opening marker of each block, plus a `stray` entry when a
 * separator or close marker appears with no opener — that cannot be produced by an interrupted merge,
 * but it is never content either, so it is reported rather than ignored.
 *
 * `@returns {{line: number, kind: string}[]}`
 */
export function findConflicts(text) {
  const problems = [];
  const lines = text.split("\n");
  let fence = null; // the fence marker currently open (``` or ~~~), if any
  let inConflict = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trimStart();

    // A fenced block is entered and left on the same delimiter; a marker inside one is an example.
    if (fence === null) {
      const open = /^(```+|~~~+)/.exec(trimmed);
      if (open) {
        fence = open[1][0];
      }
    } else if (trimmed.startsWith(fence.repeat(3))) {
      fence = null;
      continue;
    }
    if (fence !== null) continue;

    // Indented markers are samples, not residue: git writes its markers at column 0.
    if (line !== trimmed) continue;

    if (OPEN.test(line)) {
      problems.push({ line: i + 1, kind: "conflict starts here (`<<<<<<<`) and was never resolved" });
      inConflict = true;
      continue;
    }
    if (CLOSE.test(line)) {
      if (!inConflict) problems.push({ line: i + 1, kind: "`>>>>>>>` with no `<<<<<<<` above it" });
      inConflict = false;
      continue;
    }
    if (inConflict && SEP.test(line)) {
      problems.push({ line: i + 1, kind: "`=======` between markers — the conflict body was kept twice" });
      continue;
    }
  }
  return problems;
}

/** Walks the tree and returns `{ file, problems }` for every file with an unresolved conflict. */
export function scanTree(root) {
  const found = [];
  const walk = (dir) => {
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.name.startsWith(".") && entry.name !== ".github") {
        if (entry.isDirectory()) continue;
      }
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (SKIP_DIRS.has(entry.name)) continue;
        walk(full);
        continue;
      }
      if (!entry.isFile()) continue;
      const dot = entry.name.lastIndexOf(".");
      const ext = dot === -1 ? "" : entry.name.slice(dot);
      if (!TEXT_EXT.has(ext)) continue;
      // A file this large is generated; it is not something a human resolved by hand.
      try {
        if (statSync(full).size > 2_000_000) continue;
      } catch {
        continue;
      }
      const problems = findConflicts(readFileSync(full, "utf8"));
      if (problems.length > 0) found.push({ file: relative(root, full), problems });
    }
  };
  walk(root);
  return found;
}

function selftest() {
  const cases = [
    {
      name: "a real conflict is reported",
      text: "before\n<<<<<<< Updated upstream\na\n=======\nb\n>>>>>>> Stashed changes\nafter\n",
      expect: 2,
      why: "the opener and the separator are both problems",
    },
    {
      name: "an indented marker is a sample",
      text: "before\n  <<<<<<< Updated upstream\n  a\n  =======\n  b\n  >>>>>>> Stashed changes\nafter\n",
      expect: 0,
      why: "git writes markers at column 0; an indented one is prose",
    },
    {
      name: "a fenced example is a sample",
      text: "Here is what a conflict looks like:\n\n```\n<<<<<<< HEAD\nmine\n=======\ntheirs\n>>>>>>> branch\n```\n",
      expect: 0,
      why: "documentation about conflicts is legitimate",
    },
    {
      name: "a Setext H1 underline is not a separator",
      text: "A heading\n=======\n\nbody text\n",
      expect: 0,
      why: "seven `=` at column 0 with no opener is a heading underline",
    },
    {
      name: "a stray close marker is reported",
      text: "before\na\n>>>>>>> Stashed changes\n",
      expect: 1,
      why: "a close with no open is never content either",
    },
    {
      name: "clean text is clean",
      text: "# Title\n\nNo conflicts here.\n",
      expect: 0,
      why: "nothing to report",
    },
  ];
  for (const c of cases) {
    const actual = findConflicts(c.text).length;
    if (actual !== c.expect) {
      throw new Error(`selftest: "${c.name}": expected ${c.expect}, got ${actual} — ${c.why}`);
    }
  }
  console.log(`check_unresolved_conflicts --selftest: OK (${cases.length} cases)`);
}

function main() {
  if (process.argv.includes("--selftest")) {
    selftest();
    return;
  }
  const found = scanTree(repoRoot);
  if (found.length === 0) {
    console.log("check_unresolved_conflicts: OK (no unresolved merge conflicts)");
    return;
  }
  console.error("check_unresolved_conflicts: unresolved merge conflicts were committed:");
  for (const { file, problems } of found) {
    for (const p of problems) {
      console.error(`  ${file}:${p.line}: ${p.kind}`);
    }
  }
  console.error(
    "\nResolve the conflict and delete the markers. A marker is never content, and in a document " +
      "that a guard parses it doubles every claim it encloses: the regexes find their match in the " +
      "first half and go green on a file nobody read.",
  );
  process.exit(1);
}

// Importable, so a proof can call `findConflicts` on a known-bad file instead of trusting the walk.
if (import.meta.url === `file://${process.argv[1]}`) main();
