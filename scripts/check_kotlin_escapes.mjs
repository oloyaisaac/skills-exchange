#!/usr/bin/env node
/**
 * A malformed escape in a Kotlin string literal is a COMPILE ERROR, and one of them broke both
 * Android jobs on 2026-11-24 (run 49076341789).
 *
 * `SkillsExchangeViewModel.kt` held:
 *
 *     private val ISO_DATE = Regex("^\d{4}-\d{2}-\d{2}$")
 *
 * In a regular Kotlin string `\d` is not a legal escape -- the backslash must be doubled, or the
 * literal made raw. The compiler does not warn, it refuses the file: "Unsupported escape sequence"
 * three times, on a 5500-line file that the author had no reason to look at again. `Compile debug
 * Kotlin` and `Assemble release` both failed on that single line.
 *
 * WHY THIS GUARD EXISTS. Nothing in this repository could catch it before CI:
 *
 *   - `verification/kotlin-check/run.sh` compiles a hand-listed set of six files, and this was not
 *     one of them. Widening it is not the answer: the file needs the full Compose and androidx
 *     surface, which the stubs deliberately do not model.
 *   - A regex in an escape sequence looks *correct* to a reviewer. It is what the author meant to
 *     write, and what the pattern would be in Python, JS, Ruby, Java and sed.
 *   - The mistake is invisible in a diff: `"^\d{4}"` and `"^\\d{4}"` differ by one character in a
 *     wall of punctuation, and a review that reads either one as "a date regex" is doing its job.
 *
 * So the check is mechanical and total: every regular string literal in every Kotlin source is
 * scanned, and every backslash must begin one of Kotlin's real escapes. Raw strings (`"""..."""`)
 * are skipped, because there `\d` is the correct spelling -- and the repo's convention is raw
 * strings for regexes, which is why this was the only offending site in 255 files.
 *
 * `--selftest` proves the scanner can fail in both directions: it must catch the exact line CI
 * rejected, and must NOT flag raw strings, escaped backslashes, comments, or unambiguous literals
 * like `"line\nbreak"` and `"cost: \$5"`.
 */
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, relative } from "node:path";

const ROOT = process.cwd();
const SCAN_ROOTS = ["app/src", "verification/kotlin-check/runner"];

/** Kotlin's legal escape introducers: \t \b \n \r \' \" \\ \$ and \uXXXX. */
const VALID_ESCAPES = new Set(["t", "b", "n", "r", "'", '"', "\\", "$", "u"]);

/**
 * Scan one Kotlin source and return every malformed escape as { line, text }.
 *
 * A character walk, not a regex: distinguishing a string literal from a raw string, a comment and
 * an interpolated `${...}` needs state that a regex cannot hold, and a regex that strips comments
 * first corrupts `http://` inside string literals.
 */
export function findMalformedEscapes(src) {
  const problems = [];
  let i = 0;
  let line = 1;
  const n = src.length;

  while (i < n) {
    const c = src[i];

    if (c === "\n") {
      line += 1;
      i += 1;
      continue;
    }

    // Raw string: everything up to the closing `"""` is literal, escapes included.
    if (src.startsWith('"""', i)) {
      const end = src.indexOf('"""', i + 3);
      if (end === -1) break; // unterminated; the compiler has its own opinion on that
      line += (src.slice(i, end).match(/\n/g) || []).length;
      i = end + 3;
      continue;
    }

    if (src.startsWith("//", i)) {
      const end = src.indexOf("\n", i);
      if (end === -1) break;
      i = end;
      continue;
    }

    // Block comments NEST in Kotlin: /* /* */ */ is one comment. Track depth.
    if (src.startsWith("/*", i)) {
      let depth = 0;
      while (i < n) {
        if (src.startsWith("/*", i)) { depth += 1; i += 2; continue; }
        if (src.startsWith("*/", i)) { depth -= 1; i += 2; if (depth === 0) break; continue; }
        if (src[i] === "\n") line += 1;
        i += 1;
      }
      continue;
    }

    // Character literal: '\n', '\u0041'. Skipped so its escapes are not double-counted.
    if (c === "'") {
      i += 1;
      while (i < n) {
        if (src[i] === "\\") { i += 2; continue; }
        if (src[i] === "'") { i += 1; break; }
        if (src[i] === "\n") break;
        i += 1;
      }
      continue;
    }

    if (c === '"') {
      const startLine = line;
      i += 1;
      while (i < n) {
        const ch = src[i];
        if (ch === "\n") break; // unterminated on this line
        if (ch === "\\") {
          const next = src[i + 1];
          if (next === undefined) break;
          if (!VALID_ESCAPES.has(next)) {
            const at = src.lastIndexOf("\n", i) + 1;
            const end = src.indexOf("\n", i);
            problems.push({
              line: startLine,
              text: src.slice(at, end === -1 ? n : end).trim(),
              escape: `\\${next}`,
            });
          }
          // `\u` consumes four hex digits; skipping them cannot hide a malformed pair because a
          // bad \u is a different compiler error and the digits are not escapes themselves.
          i += 2;
          continue;
        }
        if (ch === '"') { i += 1; break; }
        i += 1;
      }
      continue;
    }

    i += 1;
  }

  return problems;
}

function walk(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, out);
    else if (entry.endsWith(".kt")) out.push(full);
  }
  return out;
}

function check() {
  const files = SCAN_ROOTS.flatMap((r) => walk(join(ROOT, r)));
  const findings = [];
  for (const file of files) {
    for (const problem of findMalformedEscapes(readFileSync(file, "utf8"))) {
      findings.push({ file: relative(ROOT, file), ...problem });
    }
  }
  return { files, findings };
}

function selftest() {
  const cases = [
    {
      name: "the exact line CI rejected is caught",
      src: 'private val ISO_DATE = Regex("^\\d{4}-\\d{2}-\\d{2}$")',
      expected: 3,
    },
    {
      name: "the raw-string form is not flagged",
      src: 'private val ISO_DATE = Regex("""^\\d{4}-\\d{2}-\\d{2}$""")',
      expected: 0,
    },
    {
      name: "a doubled backslash is not flagged",
      src: 'Regex("^\\\\d{4}$")',
      expected: 0,
    },
    {
      name: "ordinary escapes are not flagged",
      src: 'val s = "line\\nbreak\\tcost: \\$5 \\u0041"',
      expected: 0,
    },
    {
      name: "a malformed escape inside a comment is not flagged",
      src: '// Regex("^\\d{4}$") was wrong\nval ok = "fine"',
      expected: 0,
    },
    {
      name: "a malformed escape inside a NESTED block comment is not flagged",
      src: '/* outer /* inner "\\d" */ still comment "\\d" */\nval ok = "fine"',
      expected: 0,
    },
    {
      name: "a URL inside a string is not mistaken for a comment",
      src: 'val url = "https://example.com/a"',
      expected: 0,
    },
    {
      name: "\\. in a non-raw regex is caught too, since Kotlin has no \\. escape",
      src: 'val r = Regex("^a\\.b$")',
      expected: 1,
    },
    {
      name: "a single malformed escape is caught",
      src: 'val r = Regex("\\w+")',
      expected: 1,
    },
    {
      name: "an escape in a character literal is not double-counted",
      src: "val c = '\\\\'\nval s = \"ok\"",
      expected: 0,
    },
  ];

  let failures = 0;
  for (const testCase of cases) {
    const got = findMalformedEscapes(testCase.src).length;
    const ok = got === testCase.expected;
    if (!ok) failures += 1;
    console.log(`  ${ok ? "ok  " : "FAIL"} ${testCase.name} (expected ${testCase.expected}, got ${got})`);
  }
  if (failures > 0) {
    console.error(`check_kotlin_escapes selftest: ${failures} case(s) wrong`);
    process.exit(1);
  }
  console.log("check_kotlin_escapes selftest: OK");
}

if (process.argv.includes("--selftest")) {
  selftest();
} else {
  const { files, findings } = check();
  if (findings.length > 0) {
    console.error("Kotlin escape check failed:");
    for (const f of findings) {
      console.error(` - ${f.file}:${f.line}: ${f.escape} is not a legal Kotlin escape`);
      console.error(`   ${f.text}`);
      console.error('   Legal escapes are: tab, backspace, newline, return, single quote, double quote, backslash, dollar, and the u-hex form.');
      console.error("   For a regex, use a raw string: \"\"\"...\\d...\"\"\"");
    }
    process.exit(1);
  }
  console.log(`Kotlin escape check passed: ${files.length} files, every string escape is legal.`);
}
