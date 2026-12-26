#!/usr/bin/env node
/**
 * T47 / OBS-002: text that is clipped must say so.
 *
 * ## What this found
 *
 * The owner's screenshots showed settings rows reading "National ID &", "Delete Account &",
 * "Privacy Policy & Terms" clipped at the right edge, and subtitles ending mid-sentence —
 * "Update photo, backup number &". The strings themselves were complete in `strings.xml`
 * ("National ID & Verification"). The rows simply had:
 *
 *     maxLines = 1
 *
 * with no `overflow` argument. Compose's default is `TextOverflow.Clip`, which slices the last
 * visible glyph at the container edge. A reader cannot tell a clipped string from a broken one, so
 * every affected label looks like a typo in the shipped app.
 *
 * There were five such declarations across three files, including two in the drawer row composable
 * that renders every settings entry.
 *
 * ## The rule
 *
 * A `Text(...)` call that sets `maxLines` must also set `overflow`. `softWrap = false` is exempt: it
 * is used for single-token badges (`"ADMIN"`, `"PENDING"`) that are sized to fit by construction, and
 * an ellipsis on a badge would look like a bug.
 *
 * A `maxLines` of exactly 1 is not required for the rule to apply — a 2-line clip with no ellipsis is
 * the same defect — but `maxLines` alone is the trigger. Text with no `maxLines` wraps, which is fine.
 *
 * Usage: node scripts/check_text_overflow.mjs [--selftest]
 */
import fs from "node:fs";
import path from "node:path";

const UI_ROOT = "app/src/main/java/com/example/ui";

/**
 * Find each `Text(` call and the text of its argument list.
 *
 * @param {string} source
 * @returns {Array<{index: number, block: string}>}
 */
function textCalls(source) {
  const out = [];
  const re = /\bText\s*\(/g;
  let m;
  while ((m = re.exec(source)) !== null) {
    const start = m.index + m[0].length;
    let depth = 1;
    let i = start;
    while (i < source.length && depth > 0) {
      if (source[i] === "(") depth++;
      else if (source[i] === ")") depth--;
      i++;
    }
    out.push({ index: m.index, block: source.slice(start, i) });
  }
  return out;
}

/**
 * @param {{path: string, source: string}} file
 * @returns {string[]} problems
 */
export function audit(file) {
  const problems = [];
  // Comments would otherwise satisfy the "sets overflow" test with prose.
  const code = file.source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\/\/[^\n]*/g, "");

  for (const { index, block } of textCalls(code)) {
    if (!/\bmaxLines\s*=/.test(block)) continue;
    if (/\boverflow\s*=/.test(block)) continue;
    if (/\bsoftWrap\s*=\s*false/.test(block)) continue;

    const line = code.slice(0, index).split("\n").length;
    const maxLines = (block.match(/\bmaxLines\s*=\s*([^,)\n]+)/) ?? [])[1] ?? "?";
    problems.push(
      `${file.path}:${line}: Text with maxLines = ${maxLines.trim()} has no \`overflow\` — ` +
        `the default is Clip, which cuts a string mid-word (use TextOverflow.Ellipsis)`
    );
  }
  return problems;
}

// ---------------------------------------------------------------- selftest

function selftest() {
  const fails = [];
  const eq = (label, got, want) => {
    if (got !== want) fails.push(`${label}: got ${got}, want ${want}`);
  };
  const F = "app/src/main/java/com/example/ui/A.kt";

  eq(
    "clipped with no overflow is caught",
    audit({
      path: F,
      source: 'Text(text = title, fontSize = 12.sp, maxLines = 1)'
    }).length,
    1
  );

  eq(
    "clipped with an ellipsis is fine",
    audit({
      path: F,
      source: 'Text(text = title, maxLines = 1, overflow = TextOverflow.Ellipsis)'
    }).length,
    0
  );

  eq(
    "a badge with softWrap = false is exempt",
    audit({
      path: F,
      source: 'Text(text = "ADMIN", maxLines = 1, softWrap = false)'
    }).length,
    0
  );

  eq(
    "text with no maxLines wraps, so it is not a clip",
    audit({ path: F, source: 'Text(text = subtitle, fontSize = 10.sp)' }).length,
    0
  );

  eq(
    "two lines with no overflow is the same defect",
    audit({ path: F, source: 'Text(text = subtitle, maxLines = 2)' }).length,
    1
  );

  eq(
    "a comment claiming overflow does not satisfy the rule",
    audit({
      path: F,
      source: 'Text(\n  text = title,\n  // overflow = TextOverflow.Ellipsis  TODO\n  maxLines = 1\n)'
    }).length,
    1
  );

  eq(
    "a nested Text inside another call is found",
    audit({
      path: F,
      source: 'Row { Column { Text(text = a, maxLines = 1) } }'
    }).length,
    1
  );

  if (fails.length) {
    for (const f of fails) console.error("  FAIL " + f);
    console.error(`check_text_overflow --selftest: ${fails.length} failed`);
    process.exit(1);
  }
  console.log(
    "check_text_overflow --selftest: OK (clip caught, ellipsis allowed, badge exempt, no-maxLines " +
      "allowed, two-line clip, comment immunity, nested)"
  );
}

// ---------------------------------------------------------------- main

if (process.argv.includes("--selftest")) {
  selftest();
} else {
  if (!fs.existsSync(UI_ROOT)) {
    console.error(`check_text_overflow: ${UI_ROOT} is missing`);
    process.exit(1);
  }
  const files = [];
  (function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = `${dir}/${entry.name}`;
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile() && full.endsWith(".kt")) {
        files.push({ path: full, source: fs.readFileSync(full, "utf8") });
      }
    }
  })(UI_ROOT);

  const problems = files.flatMap(audit);
  if (problems.length > 0) {
    for (const p of problems) console.error(`  ${p}`);
    console.error(
      `\ncheck_text_overflow: ${problems.length} clipped text declaration(s) — ` +
        `a clipped string looks like a typo`
    );
    process.exit(1);
  }
  console.log(`check_text_overflow: OK (every clipped Text sets an overflow across ${files.length} files)`);
}
