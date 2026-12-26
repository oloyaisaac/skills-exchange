#!/usr/bin/env node
/**
 * R16-4/C3: one definition of "line", used by every figure that counts compiled lines.
 *
 * ## The contradiction this settles
 *
 * The tree quoted two numbers for the same file. `wc -l lib/index.js` said **5,378**; the transparency
 * script said **5,379**. Both were "right" under a definition nobody had written down, and four
 * documents mixed the two: the numerator came from `wc`, the denominator from `split`. The ratio came
 * out at 40.8 % either way, which is precisely why it survived review — the error was invisible in the
 * conclusion and real in the evidence.
 *
 * ## The definition
 *
 * > A line is a run of characters ended by `\n`, plus a final run with no trailing newline.
 *
 * That is `String.prototype.split("\n").length`, and for these files it is the only count that
 * describes the artifact:
 *
 *   - `tsc` emits **every** compiled file without a trailing newline (all 55 of them; asserted by the
 *     guard that uses this module), so `wc -l`, which counts newline characters, reports one fewer
 *     line than the file has for every single module. `wc` is not measuring "lines of code here", it
 *     is measuring "newlines here".
 *   - Counting the final unterminated segment is what a reader means by "how long is this file", and
 *     it is what an editor shows in its gutter.
 *
 * `\r\n` and `\r` are normalised first, so a checkout with CRLF endings produces the same number
 * rather than doubling the count.
 *
 * ## Why it lives here
 *
 * `report_coverage_transparency.mjs` prints the figure and the guard cross-checks the figure against
 * the documents. Two copies of the arithmetic would be two chances to disagree — exactly the defect
 * being fixed — so both import this file.
 */
import fs from "node:fs";
import path from "node:path";

/** The number of lines in `text`, under this repository's definition. */
export function lineCount(text) {
  const normalised = text.replace(/\r\n?/g, "\n");
  if (normalised === "") return 0;
  return normalised.split("\n").length;
}

/** The same count for a file on disk. */
export function fileLineCount(file) {
  return lineCount(fs.readFileSync(file, "utf8"));
}

/** Every `.js` under `dir`, recursively, sorted. */
export function compiledFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  const found = [];
  const visit = (current) => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const next = path.join(current, entry.name);
      if (entry.isDirectory()) visit(next);
      else if (entry.isFile() && entry.name.endsWith(".js")) found.push(next);
    }
  };
  visit(dir);
  return found.sort();
}

/**
 * `lib/index.js` against the rest of `lib/`.
 *
 * `index` and `others` sum to `total` by construction — the check that caught the original error was
 * noticing that one of the addends was measured differently from the sum.
 */
export function compiledLineShare(functionsDir) {
  const files = compiledFiles(path.join(functionsDir, "lib"));
  let index = 0;
  let others = 0;
  const missingFinalNewline = [];
  for (const file of files) {
    const text = fs.readFileSync(file, "utf8");
    if (text !== "" && !text.endsWith("\n")) missingFinalNewline.push(file);
    const lines = lineCount(text);
    if (path.basename(file) === "index.js") index += lines;
    else others += lines;
  }
  return { index, others, total: index + others, files: files.length, missingFinalNewline };
}
