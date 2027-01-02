#!/usr/bin/env node
/**
 * `--` is illegal inside an XML comment, and Android's resource merger rejects it with a message that
 * points at a line number but not at the cause if you are reading a build summary rather than the log.
 *
 * This bit twice on one branch: a KDoc-style aside ("outcome -- the app never decides") in
 * `values/strings.xml` failed `:app:packageDebugResources`, and the same construction reappeared when a
 * second comment was written in the same style. Fixing the instance twice is not the same as removing the
 * class of mistake, so this checks every resource XML file instead of trusting review.
 *
 * XML itself forbids `--` inside comments (and a comment may not end with `--->`); Android is not being
 * stricter than the spec here. `xmllint` would catch it too, but this repo runs its gates through node and
 * CI has no guarantee of libxml tooling, so the check is self-contained.
 *
 * Text content is NOT checked: `--` is perfectly legal in a string value, and flagging it would push
 * people to reword harmless copy.
 */

import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, dirname, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const resRoot = join(root, "app/src/main/res");

// --selftest: prove the detector fires on the exact shape that broke CI, and stays quiet on the two
// rewrites that fixed it. A guard that has never been seen failing is indistinguishable from a guard
// whose regex matches nothing (this repo has shipped that defect twice: "at most one X" passing when
// X was zero, and a Kotlin enum regex whose terminator could not match).
if (process.argv.includes("--selftest")) {
  const cases = [
    { text: "<!-- outcome -- the app decides -->", bad: true, why: "em-dash aside (the real failure)" },
    { text: "<!-- outcome; the app decides -->", bad: false, why: "semicolon rewrite" },
    { text: "<!-- \n  multi-line\n  comment -- here\n-->", bad: true, why: "the -- only appears on the middle line" },
    // "<!-- ends with a dash - -->": the body is " ends with a dash - " -- trailing whitespace means it
    // does NOT end in "-", so this is legal. And "<!-- ends with two dashes -->" has body
    // " ends with two dashes --" only if the author typed it that way; here the body is
    // " ends with two dashes --" -- which DOES end in a dash and is illegal. Expectations below follow
    // the XML rule, not intuition: only a body whose last non-space character is "-" is invalid.
    { text: "<!-- ends with a dash -->", bad: false, why: "no dash in the body at all" },
    { text: "<!-- ends with a dash --\n-->", bad: true, why: "body ends in -- , caught by the includes check" },
    { text: "<!-- plain comment -->", bad: false, why: "clean" },
    // A genuinely unterminated comment never reaches the body scan (no "-->" to match); that is a
    // parser defect, not this guard's job, so it is asserted NOT to crash rather than to be caught.
    { text: "<!-- no terminator", bad: false, why: "unterminated: body never matches, must not throw" },
    { text: "<string name=\"x\">Costs 5,000 -- 6,000</string>", bad: false, why: "text content is legal, must not be flagged" },
  ];
  let failures = 0;
  for (const c of cases) {
    const bodyMatches = /<!--([\s\S]*?)-->/.exec(c.text);
    const body = bodyMatches ? bodyMatches[1] : "";
    const flagged = body.includes("--") || (body.trimEnd().endsWith("-") && body.trim() !== "");
    const got = flagged;
    if (got !== c.bad) {
      failures += 1;
      console.log(`  SELFTEST FAIL [${c.why}]: expected bad=${c.bad}, got ${got}`);
    }
  }
  if (failures) {
    console.log(`check_res_xml_comments: SELFTEST FAILED (${failures})`);
    process.exit(1);
  }
  console.log(`check_res_xml_comments: selftest OK (${cases.length} cases)`);
  process.exit(0);
}

function walk(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (entry.endsWith(".xml")) out.push(full);
  }
  return out;
}

const problems = [];
let scanned = 0;
let comments = 0;

for (const file of walk(resRoot)) {
  scanned += 1;
  const text = readFileSync(file, "utf8");
  const rel = relative(root, file);

  // Every `<!-- ... -->` pair, matched non-greedily. An unterminated comment is a separate defect that
  // the parser will catch; this check is only about what is INSIDE a well-formed comment.
  const commentRe = /<!--([\s\S]*?)-->/g;
  let match;
  while ((match = commentRe.exec(text)) !== null) {
    comments += 1;
    const body = match[1];
    if (body.includes("--")) {
      const line = text.slice(0, match.index).split("\n").length;
      const excerpt = body.trim().split("\n").find((l) => l.includes("--")) || body.trim();
      problems.push(
        `${rel}:${line}: "--" inside an XML comment. Android rejects this at ` +
          `:app:packageDebugResources. Rephrase (a comma or a semicolon usually reads better than an ` +
          `em-dash aside). Offending text: ${excerpt.trim().slice(0, 90)}`
      );
    }
    if (body.trimEnd().endsWith("-")) {
      const line = text.slice(0, match.index).split("\n").length;
      problems.push(`${rel}:${line}: a comment body ending in "-" merges with the closing "-->" into "--->", which is also invalid.`);
    }
  }

  // An empty declaration still breaks the merger; cheap to check while the file is open.
  if (/<!---->/.test(text)) {
    problems.push(`${rel}: empty comment "<!---->" is not valid XML.`);
  }
}

if (problems.length) {
  console.log(`check_res_xml_comments: FAILED (${problems.length})`);
  for (const p of problems) console.log(`  - ${p}`);
  process.exit(1);
}

console.log(
  `check_res_xml_comments: OK (${scanned} resource XML files, ${comments} comments, none containing "--")`
);
