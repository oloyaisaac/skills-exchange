#!/usr/bin/env node
/**
 * AUDIT-R38: a Kotlin block comment inside a block comment never ends.
 *
 * This was found the hard way. A KDoc line documenting a glob — the two characters that open a
 * comment, followed by a dot and `ts` — opened a second `/*` that Kotlin treats as NESTED, so the
 * comment did not close until the end of the file. The compiler reported
 *
 *     e: NotificationVocabulary.kt:148:1 Syntax error: Unclosed comment.
 *     e: NotificationVocabulary.kt:56:32 Syntax error: Missing '}.
 *
 * which points at the *syntax* and never at the sentence that caused it. Nothing in this repository
 * could catch it earlier: `check_repo_hygiene` looks at tracked paths, `check_ui_copy` looks at
 * strings, and the file parses fine as Markdown.
 *
 * Unlike Java, C and JS, Kotlin nests block comments — that is the whole trap. It is also why the
 * naive "count the openers and closers" scan this guard used during the investigation reports five
 * innocent files: `"image/*"` is a string, and a doc line that MENTIONS a comment is not one.
 *
 * So the scan is quote-aware and comment-aware:
 *
 *   1. walk the source once, tracking whether it is inside a string, a char literal or a raw
 *      (triple-quoted) string, and skipping comments while they are open;
 *   2. report a `/*` that opens while a comment is already open (that is the bug);
 *   3. report a file that ends with a comment still open (that is the symptom the compiler shows).
 *
 * `--selftest` proves both directions fail on a copy of the real layout.
 *
 * Run: node scripts/check_comment_nesting.mjs [--selftest]
 */
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SOURCE_ROOT = "app/src";

/**
 * Scan one Kotlin file. Returns `{ nested: [line], unclosed: boolean }`.
 *
 * String handling matters as much as comment handling: `"image/*"` and `"https://…"` both contain
 * sequences that look like comment delimiters. A raw string (`"""…"""`) may hold anything at all.
 */
export function scan(source) {
  const nested = [];
  let inBlock = false;
  let inLine = false;
  let inString = false;
  let inRaw = false;
  let inChar = false;
  let blockStartLine = 0;
  let line = 1;

  for (let i = 0; i < source.length; i += 1) {
    const c = source[i];
    const next = source[i + 1];

    if (c === "\n") {
      line += 1;
      inLine = false;
      continue;
    }

    if (inLine) continue;

    if (inBlock) {
      if (c === "*" && next === "/") {
        inBlock = false;
        i += 1;
        continue;
      }
      if (c === "/" && next === "*") {
        // The defect: a comment that opens inside a comment. Kotlin nests, so this silently
        // swallows everything up to the next `*/` — possibly the rest of the file.
        nested.push(line);
        i += 1;
        continue;
      }
      continue;
    }

    if (inRaw) {
      if (c === '"' && source.startsWith('"""', i)) {
        inRaw = false;
        i += 2;
      }
      continue;
    }

    if (inString) {
      if (c === "\\") {
        i += 1;
        continue;
      }
      if (c === '"') inString = false;
      continue;
    }

    if (inChar) {
      if (c === "\\") {
        i += 1;
        continue;
      }
      if (c === "'") inChar = false;
      continue;
    }

    if (c === "/" && next === "/") {
      inLine = true;
      i += 1;
      continue;
    }
    if (c === "/" && next === "*") {
      inBlock = true;
      blockStartLine = line;
      i += 1;
      continue;
    }
    if (c === '"') {
      if (source.startsWith('"""', i)) {
        inRaw = true;
        i += 2;
      } else {
        inString = true;
      }
      continue;
    }
    if (c === "'") {
      inChar = true;
      continue;
    }
  }

  return { nested, unclosed: inBlock, blockStartLine };
}

function kotlinFiles(treeRoot) {
  const out = [];
  const walk = (dir) => {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith(".kt")) out.push(full);
    }
  };
  walk(path.join(treeRoot, SOURCE_ROOT));
  return out;
}

function check(treeRoot) {
  const problems = [];
  let scanned = 0;
  for (const file of kotlinFiles(treeRoot)) {
    scanned += 1;
    const relative = path.relative(treeRoot, file);
    const { nested, unclosed, blockStartLine } = scan(fs.readFileSync(file, "utf8"));
    for (const line of nested) {
      problems.push(
        `${relative}:${line}: a block comment opens inside a block comment. Kotlin NESTS them, ` +
          `so this one does not end where it looks like it ends; the compiler will report the ` +
          `end of the file instead of this line. Rephrase the text so it does not contain the ` +
          `two characters that open a comment.`
      );
    }
    if (unclosed && nested.length === 0) {
      problems.push(
        `${relative}:${blockStartLine}: a block comment is never closed (file ends inside it).`
      );
    }
    if (scanned === 0) problems.push(`no .kt files under ${SOURCE_ROOT} — the scan found nothing`);
  }
  return { problems, scanned };
}

function main() {
  if (process.argv.includes("--selftest")) return runSelfTest();

  const { problems, scanned } = check(root);
  if (problems.length > 0) {
    console.error(`Comment-nesting check failed (${problems.length} problem(s)):`);
    for (const problem of problems) console.error(`  - ${problem}`);
    process.exit(1);
  }
  console.log(`check_comment_nesting: OK (${scanned} Kotlin files, no nested or unclosed block comment)`);
}

function runSelfTest() {
  const cases = [
    {
      name: "a KDoc that mentions a glob, which opens a comment",
      body: '/**\n * Compare against the sources under `functions/src/**` then `.ts`.\n */\nobject A\n',
    },
    {
      name: "a comment never closed",
      body: '/**\n * Fine so far.\nobject A\n',
    },
  ];

  const casesThatMustPass = [
    {
      name: 'a string holding "image/*"',
      body: 'fun pick() {\n    launcher.launch("image/*")\n}\n',
    },
    {
      name: "a URL in a string",
      body: 'val u = "https://example.com/a/*/b"\n',
    },
    {
      name: "a raw string containing comment characters",
      body: 'val s = """/* not a comment */"""\n',
    },
    {
      name: "a doc comment that describes a comment, spelled without the delimiter",
      body: '/** Drops line comments, block comments and KDoc. */\nobject A\n',
    },
  ];

  let failures = 0;

  for (const testCase of cases) {
    const { problems } = scanOnly(testCase.body);
    if (problems.length === 0) {
      console.error(`  selftest "${testCase.name}": guard did NOT fail — it is decoration`);
      failures += 1;
    } else {
      console.log(`  selftest "${testCase.name}": caught (${problems[0]})`);
    }
  }

  for (const testCase of casesThatMustPass) {
    const { problems } = scanOnly(testCase.body);
    if (problems.length !== 0) {
      console.error(`  selftest "${testCase.name}": false positive — ${problems[0]}`);
      failures += 1;
    } else {
      console.log(`  selftest "${testCase.name}": correctly clean`);
    }
  }

  if (failures > 0) {
    console.error(`check_comment_nesting --selftest: ${failures} case(s) failed`);
    process.exit(1);
  }
  console.log(
    `check_comment_nesting --selftest: OK (${cases.length} defects caught, ` +
      `${casesThatMustPass.length} innocent files left alone)`
  );
}

/** Run the scanner over one snippet, phrased as problems the way `check` reports them. */
function scanOnly(body) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "comment-nesting-"));
  const dir = path.join(tmp, SOURCE_ROOT, "kotlin");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "Fixture.kt"), body);
  const { problems } = check(tmp);
  fs.rmSync(tmp, { recursive: true, force: true });
  return { problems };
}

main();
