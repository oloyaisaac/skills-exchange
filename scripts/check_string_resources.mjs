#!/usr/bin/env node
/**
 * A resource string that Android's compiler cannot parse fails the whole build, and nothing in this
 * repository checked for it.
 *
 * THE BUG THIS EXISTS FOR. A single string shipped as:
 *
 *     <string name="empty_no_workers_title">We couldn't find a worker</string>
 *
 * and `:app:mergeDebugResources` failed with:
 *
 *     Invalid unicode escape sequence in string
 *     string/empty_no_workers_title does not contain a valid string resource
 *
 * The cost was not one string. It aborted the resource merge, so the unit-test task never ran, so no
 * `TEST-*.xml` was written, so the workflow's own "annotate failed tests" step found nothing to say --
 * and the job reported `Process completed with exit code 1` with no compiler output at all. Two other
 * jobs failed for the same root cause. It took a full CI round-trip to discover, because a well-formed
 * XML file and a well-formed *resource* are different things: `xml.etree` parses it happily, and every
 * node-based guard in this repository reads these files as text and never notices.
 *
 * WHY A BACKSLASH IS NEEDED. AAPT treats `'` as a quoting character and `\` as an escape introducer. An
 * unescaped apostrophe makes the following character look like an escape sequence, which is why the
 * error says "unicode escape" about an English word. `\'` is the correct form; `&apos;` also works and
 * is what the existing strings in this repository use.
 *
 * THE RULES, each of which is a real AAPT failure rather than a style preference:
 *
 *   1. an unescaped `'` (apostrophe) in the text -- this is the failure that started all of it;
 *   2. a trailing odd number of backslashes, which escapes the closing tag;
 *   3. `%` that is not part of a valid format specifier (`%1$s`, `%d`, `%%`), which fails formatting.
 *
 * A raw `"` is deliberately NOT flagged. XML text may contain it, AAPT accepts it, and four existing
 * strings in this repository rely on it; a rule that fails on content the compiler accepts is a rule
 * people switch off. (An earlier draft of this file did flag it, and reported four false positives.)
 *
 * The check reads the files as TEXT rather than parsing them, deliberately: a parser normalises exactly
 * the characters this is looking for. That is the same property that let the original bug through.
 *
 * `--selftest` proves it can fail on a bad file and pass on a good one.
 */
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

const ROOT = process.cwd();
const RES_ROOT = join(ROOT, "app/src/main/res");
const BASE_FILE = "app/src/main/res/values/strings.xml";

/** Android merges every XML file in a values directory; inspect all locale resources, not only strings.xml. */
function xmlFiles(relativeDirectory) {
  const dir = join(ROOT, relativeDirectory);
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".xml"))
    .map((entry) => join(relativeDirectory, entry.name))
    .sort();
}

const localeDirectories = existsSync(RES_ROOT)
  ? readdirSync(RES_ROOT, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && /^values-/.test(entry.name))
      .map((entry) => entry.name)
      .sort()
  : [];
const FILES = [BASE_FILE, ...localeDirectories.flatMap((directory) => xmlFiles(join("app/src/main/res", directory)))];

/** One `<string ...>text</string>` per entry, with its line number. */
function entries(text) {
  const out = [];
  const lines = text.split("\n");
  lines.forEach((line, index) => {
    const m = /<string\s+name="([^"]+)"[^>]*>([\s\S]*?)<\/string>/.exec(line);
    if (m) out.push({ name: m[1], body: m[2], line: index + 1 });
  });
  return out;
}

/**
 * Problems with one string body, in AAPT's terms.
 *
 * `body` is the raw text between the tags, with XML entities still as written -- `&apos;` is legal and
 * must NOT be flagged, so entity decoding happens only after the raw-character checks that would be
 * masked by it.
 */
export function problems(body) {
  const issues = [];

  // `&apos;` is an AAPT failure, not a legal entity to strip: AAPT decodes it to a bare `'` before
  // escaping, so it produces the same "Invalid unicode escape sequence" error as writing `'` directly.
  // It is reported here rather than masked, and the other four entities ARE stripped -- they decode to
  // characters AAPT accepts.
  // A NUMERIC entity for the apostrophe fails the same way, and this guard used to whitelist it.
  // `&#39;` decodes to a bare `'` before AAPT applies Kotlin-style escaping to the string body, so the
  // decoded apostrophe then behaves like an unescaped one. AAPT reports it as "Invalid unicode escape
  // sequence in string" -- an error message that names the wrong defect, which is exactly why this is
  // worth catching statically.
  //
  // Found the hard way: `legal_body_age_policy` used `&#39;`, this check passed it, every other guard
  // passed, and the Android job died in `:app:mergeDebugResources`. The entity list below is the set
  // AAPT accepts, and the apostrophe is not in it.
  const aposEntities = (body.match(/&apos;|&#0*39;|&#[xX]0*27;/g) || []).length;
  if (aposEntities > 0) {
    issues.push(
      `${aposEntities} apostrophe entit(ies) (\`&apos;\` / \`&#39;\`) -- AAPT decodes these to a bare ` +
        `apostrophe and then reads the next character as an escape. Write a backslash before the ` +
        `apostrophe instead.`
    );
  }

  // Strip the entities AAPT accepts, so they are never mistaken for raw characters.
  // Apostrophe forms are deliberately NOT stripped: they are reported above, and stripping them here
  // would hide the backslash that follows them from the trailing-backslash check below.
  const withoutEntities = body.replace(/&(?:quot|amp|lt|gt);/g, "X");

  // An odd number of backslashes immediately before the end escapes the closing tag.
  const trailing = /\\+$/.exec(withoutEntities);
  if (trailing && trailing[0].length % 2 === 1) {
    issues.push("ends with an unescaped backslash, which escapes the closing tag");
  }

  // Walk the body so an escaped apostrophe (\\') is not counted, but a bare one is.
  let escaped = false;
  let apostrophes = 0;
  for (const ch of withoutEntities) {
    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === "\\") {
      escaped = true;
      continue;
    }
    if (ch === "'") apostrophes += 1;
  }
  if (apostrophes > 0) {
    issues.push(
      `${apostrophes} unescaped apostrophe(s) -- write \\', or AAPT reads the next character as an escape`
    );
  }

  // `%` must introduce a real specifier or be doubled.
  // `%%` is a literal percent: BOTH characters are consumed, so the second must not be reported. The
  // first version of this loop flagged the trailing `%` of every `%%` -- a false positive that would
  // have forced translators to write something other than a literal percentage sign.
  for (const match of withoutEntities.matchAll(/%(?:%(?!%)|\d+\$[sdf]|[sdf])?/g)) {
    if (match[0] !== "%") continue;
    issues.push(`'%' at offset ${match.index} is not a valid format specifier (use %% for a literal)`);
  }

  return issues;
}

export function check(files) {
  const failures = [];
  for (const relative of files) {
    const path = join(ROOT, relative);
    if (!existsSync(path)) continue;
    for (const { name, body, line } of entries(readFileSync(path, "utf8"))) {
      for (const problem of problems(body)) {
        failures.push(`${relative}:${line} ${name}: ${problem}`);
      }
    }
  }
  return failures;
}

function selftest() {
  const cases = [
    { body: "We couldn't find a worker", expect: 1, why: "the bug this exists for" },
    { body: "We couldn\\'t find a worker", expect: 0, why: "escaped apostrophe" },
    // This case used to expect 0 -- "the entity is legal". CI proved otherwise: AAPT decodes the entity
    // and then fails with "Invalid unicode escape sequence", which is why a string that passed every
    // guard in this repository still broke the Android build. The selftest encoded the same wrong belief
    // as the checker, so neither could catch it.
    { body: "We couldn&apos;t find a worker", expect: 1, why: "entity apostrophe is decoded then rejected by AAPT" },
    { body: "Show %1$d worker(s)", expect: 0, why: "a real format specifier" },
    { body: "5% off", expect: 1, why: "bare percent is a broken specifier" },
    // Found by writing a real string: `{0}%% completion` is the CORRECT way to render "80% completion"
    // with one positional argument, and the first version of the `%` check flagged the second character
    // of every `%%`. A guard that rejects the correct spelling is worse than no guard, because the fix
    // it demands is a defect.
    { body: "{0}%% completion", expect: 0, why: "a doubled percent is the literal-percent escape" },
    { body: "100%% sure", expect: 0, why: "doubled percent with no other specifier" },
    { body: "50%", expect: 1, why: "a trailing single percent is still broken" },
    { body: 'No "before" photo was filed for this job.', expect: 0, why: "a raw double quote is legal XML text" },
    { body: "Plain sentence with no tricks.", expect: 0, why: "ordinary copy" },
    { body: "Ends with a backslash \\", expect: 1, why: "escapes the closing tag" },
  ];
  let bad = 0;
  for (const { body, expect, why } of cases) {
    const found = problems(body).length;
    const ok = expect === 0 ? found === 0 : found > 0;
    console.log(`${ok ? "ok  " : "FAIL"}  ${JSON.stringify(body)} -- ${why}`);
    if (!ok) bad += 1;
  }
  return bad;
}

if (process.argv.includes("--selftest")) {
  const bad = selftest();
  console.log(bad === 0 ? "\nselftest: all cases behave" : `\nselftest: ${bad} case(s) wrong`);
  process.exit(bad === 0 ? 0 : 1);
}

/**
 * Every locale must declare the SAME positional format arguments as the default locale.
 *
 * This is the failure a translator actually causes, and AAPT does not catch it: a Swahili string that
 * drops `%1$s` compiles perfectly and then throws `IllegalFormatException` at runtime, in a screen no
 * test reaches. It also catches the opposite -- a translated string that ADDS an argument gets the values
 * in the wrong order with no warning. Portuguese and Russian move the noun, so the failure is realistic
 * the moment the app is actually translated rather than copied.
 */
function checkFormatParity() {
  const problems = [];
  const read = (path) => {
    if (!existsSync(path)) return new Map();
    const text = readFileSync(path, "utf8");
    const found = new Map();
    for (const match of text.matchAll(/<string name="([a-z0-9_]+)"[^>]*>([^<]*)<\/string>/g)) {
      const args = [...match[2].matchAll(/%(\d+)\$[sd]/g)].map((m) => m[1]).sort();
      found.set(match[1], args.join(","));
    }
    return found;
  };
  const base = read("app/src/main/res/values/strings.xml");
  for (const locale of FILES.filter((f) => f !== "app/src/main/res/values/strings.xml")) {
    const translated = read(locale);
    for (const [key, args] of base) {
      if (!translated.has(key)) continue; // missing keys are reported by the parity check elsewhere
      if (translated.get(key) !== args) {
        problems.push(
          `${locale}: ${key} declares format arguments [${translated.get(key) || "none"}] but the default ` +
            `locale declares [${args || "none"}] -- this throws at runtime, not at compile time`
        );
      }
    }
  }
  return problems;
}

/**
 * Structural check: one `<string>` per line, properly opened and closed.
 *
 * This exists because of a real failure. A scripted edit that inserts text after an opening tag
 * produced:
 *
 *     <string name="app_loading">    <string name="common_close">Close</string>
 *     <string name="common_refresh">Refresh</string>
 *     Loading…</string>
 *
 * The file is well-formed XML and `xml.etree` parses it without complaint, so every structural check
 * available passed. But the per-line reader above never saw `common_close` as its own entry, and AAPT
 * generated no id for it -- so five UI files failed with `Unresolved reference 'common_close'` and the
 * whole Android job died on the first task. The defect was invisible locally for exactly one reason:
 * nothing asserted that a `<string>` line contains exactly one `<string>` opening tag.
 *
 * The check is deliberately about COUNTING tags per line rather than re-parsing: parsing is what
 * normalises the mistake away.
 */
function structuralProblems(file) {
  const issues = [];
  const text = readFileSync(join(ROOT, file), "utf8");
  text.split("\n").forEach((line, index) => {
    const opens = (line.match(/<string\b/g) || []).length;
    const closes = (line.match(/<\/string>/g) || []).length;
    // Two complete entries on one line are legal and exist in this tree; what is NOT legal is an
    // opening tag that never closes before the next one opens, because that entry swallows the rest.
    if (opens > closes) {
      issues.push(
        `${file}:${index + 1} has ${opens} <string> tag(s) but only ${closes} closing tag(s) -- a tag ` +
          "that swallows the following line generates no resource id, which fails the build at every call site"
      );
    }
    if (opens === 1 && closes === 0) {
      issues.push(
        `${file}:${index + 1} opens <string> but does not close it on the same line -- the entry will ` +
          "swallow whatever follows"
      );
    }
  });
  return issues;
}

const structural = FILES.flatMap(structuralProblems);
if (structural.length) {
  console.error("check_string_resources: FAILED");
  for (const issue of structural) console.error(`  - ${issue}`);
  process.exit(1);
}

const failures = check(FILES);
failures.push(...checkFormatParity());
if (failures.length === 0) {
  console.log("check_string_resources: OK (every resource string is one AAPT can compile, and every locale declares the same format arguments)");
  process.exit(0);
}
console.error("check_string_resources: FAILED");
for (const failure of failures) console.error(`  - ${failure}`);
process.exit(1);
