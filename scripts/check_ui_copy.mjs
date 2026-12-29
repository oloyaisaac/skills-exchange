#!/usr/bin/env node
/**
 * R12-P2-01 / R12-P2-06: keep the copy translatable and the palette readable.
 *
 * Three things this refuses:
 *
 * 1. **A locale that falls behind.** Every string in `values/strings.xml` must exist somewhere in the
 *    corresponding `values-<lang>/` resource XML files. Android merges these files, so translations
 *    can be split to respect the per-file asset budget. A missing key silently falls back to English,
 *    which is how "mostly translated" ships.
 * 2. **Copy that grows back.** The UI still builds most of its sentences inline. That is a known,
 *    counted debt (the review's finding), so it is baselined: the count may fall, never rise. Any new
 *    sentence must be a resource.
 * 3. **Graphics tint used as text colour.** `Slate400` is a 3.5:1 tone: fine for a bullet or an arrow,
 *    below the 4.5:1 body floor for a sentence. The three decorative glyphs are allow-listed by name.
 *
 * `--selftest` builds fixtures in a temporary directory and proves each refusal can happen; a check
 * that cannot fail is a claim, not a check.
 */
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

const RES = "app/src/main/res";
const UI = "app/src/main/java/com/example/ui";

/** Brand and product names that are the same in every language. */
const LOCALE_EXEMPT = new Set(["app_name"]);

/** The only places Slate400 may colour a Text: punctuation, not prose. */
const DECORATIVE_GLYPHS = ['"•"', '"➔"', '"→"', '"·"'];

/**
 * Sentences still built inline in the UI; nothing may raise it. Lowering it is the remaining half of
 * R12-P2-01 and the number should fall with every subsequent round.
 *
 * Was 472 measured over two spellings, then 552 over seven. The rise is not new debt — it is the debt
 * that was always there, made visible. The 472 figure was cited in `audit/REVIEWER_30.md` for several
 * rounds as evidence of progress while the counter was blind to a fifth of the copy.
 *
 * Lowered 552 → 542 when the privacy policy moved to resources (#98). The first attempt left it at
 * 552 with 10 units of slack, which defeats the ratchet: the guard exists to stop the number rising,
 * and a baseline above the true count lets the next ten strings through unremarked. Whenever the real
 * count drops, this drops with it in the same commit.
 *
 * 651 → 612 when the navigation drawer's 31 labels moved to resources. Note the drop is 39, not 31:
 * the conditional form counts both branches of `subtitle = if (auth) "..." else "..."`, so draining a
 * conditional site removes more than the labels you can see. That is correct — both branches were
 * English-only and both are now translated.
 *
 * 651 → 607 when SEC-008 replaced the escrow sheet's fabricated proof cards: the two "before"/"after"
 * captions, the "Upload 'After' Photo" prompt and the two tap-to-assign hints are gone, and the copy
 * that replaced them (absence, attach, failure, read-only) is eight resources in both locales. The
 * drop is 43 rather than the handful of literals in that one section because the conditional form
 * counts both branches of the `text = if (...) "..." else "..."` sites this replaced.
 *
 * 542 → 651 when the conditional form was counted. Eight spellings assumed a literal sits immediately
 * after `=`, so every button written `text = if (busy) "Submitting…" else "Submit"` was invisible —
 * 111 literals, the single most common inline-copy shape in the app. See `countConditionalCopy`.
 *
 * Lowered 607 → 187 on 2026-11-24 after a fresh count of the current tree. The previous ceiling had
 * 420 strings of headroom, so it did not enforce the documented no-growth rule. The new ceiling is the
 * measured count; localise existing copy before lowering it again.
 */
const HARDCODED_COPY_BASELINE = 187;

function stringResourceFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".xml"))
    .map((entry) => path.join(dir, entry.name))
    .sort();
}

function readStringNames(files) {
  const names = new Map();
  for (const file of Array.isArray(files) ? files : [files]) {
    if (!fs.existsSync(file)) continue;
    const text = fs.readFileSync(file, "utf8");
    for (const match of text.matchAll(/<string\s+name="([^"]+)"\s*>([\s\S]*?)<\/string>/g)) {
      names.set(match[1], match[2].trim());
    }
  }
  return names;
}

function localeDirs(resRoot) {
  if (!fs.existsSync(resRoot)) return [];
  return fs
    .readdirSync(resRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && /^values(-|$)/.test(entry.name))
    .map((entry) => entry.name)
    .filter((name) =>
      stringResourceFiles(path.join(resRoot, name)).some((file) => /<string\s+name=/.test(fs.readFileSync(file, "utf8")))
    )
    .sort();
}

/**
 * Copy spellings that hold user-facing text.
 *
 * The original counter knew two of them (`Text("` and `text = "`) and therefore certified a number that
 * omitted every string passed through a named composable parameter. Measured across `ui/`, that was
 * 93 misses: 41 `title =`, 30 `label =`, 12 `subtitle =`, 8 `body =`, 2 `message =`. The eight `body`
 * strings are the entire privacy policy (audit/REVIEWER_30.md §5d).
 *
 * A guard that undercounts is worse than no guard, because it certifies the thing it measures.
 */
const COPY_SPELLINGS = [
  /Text\(\s*"/g,
  /text = "/g,
  /title = "[^"]{2,}"/g,
  /label = "[^"]{2,}"/g,
  /subtitle = "[^"]{2,}"/g,
  /body = "[^"]{2,}"/g,
  /message = "[^"]{2,}"/g,
];

/**
 * Copy literals written as an expression rather than directly after `=`.
 *
 * `text = if (busy) "Submitting…" else "Submit"` is the most common button shape in the app, and every
 * spelling in `COPY_SPELLINGS` requires the quote to follow `=` immediately, so all of them were
 * invisible — 111 literals across 58 lines.
 *
 * Scope is deliberately narrow. A literal only counts when:
 *   - the line assigns to a parameter that holds copy, and
 *   - no existing spelling already matches the line (so nothing is double-counted), and
 *   - the literal is not an UPPER_CASE constant. `text = if (s) "NOT_STARTED" else "DRAFT"` is a
 *     status token, not a sentence; counting it would put a number in the baseline that no translator
 *     can ever remove.
 *
 * Counting every quoted literal in `ui/` would be 1,985 and meaningless — most are keys, routes and
 * format fragments. This counts the ones a translator would have to touch.
 */
const CONDITIONAL_PARAMS = ["title", "label", "subtitle", "body", "message", "badgeText", "text"];
const CONDITIONAL_ASSIGN = new RegExp(`\\b(?:${CONDITIONAL_PARAMS.join("|")}) = `);
const LITERAL = /(?<![\w$])"((?:[^"\\\n]|\\.)*)"/g;
const CONSTANT_TOKEN = /^[A-Z][A-Z0-9_]{2,}$/;

function countConditionalCopy(source) {
  let total = 0;
  for (const line of source.split("\n")) {
    if (!CONDITIONAL_ASSIGN.test(line)) continue;
    const afterEquals = line.slice(line.indexOf("= ") + 2);
    if (afterEquals.startsWith('"')) continue; // already counted by COPY_SPELLINGS
    if (COPY_SPELLINGS.some((pattern) => new RegExp(pattern.source).test(line))) continue;
    for (const match of afterEquals.matchAll(LITERAL)) {
      if (match[1].length < 2) continue;
      if (CONSTANT_TOKEN.test(match[1])) continue;
      total += 1;
    }
  }
  return total;
}

function countHardcodedCopy(uiRoot) {
  let total = 0;
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith(".kt")) {
        const text = fs.readFileSync(full, "utf8");
        for (const pattern of COPY_SPELLINGS) total += (text.match(pattern) ?? []).length;
        total += countConditionalCopy(text);
      }
    }
  };
  if (fs.existsSync(uiRoot)) walk(uiRoot);
  return total;
}

function slate400AsText(uiRoot) {
  const offenders = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.name.endsWith(".kt")) {
        const lines = fs.readFileSync(full, "utf8").split("\n");
        lines.forEach((line, index) => {
          if (!line.includes("color = Slate400")) return;
          if (DECORATIVE_GLYPHS.some((glyph) => line.includes(glyph))) return;
          offenders.push(`${full}:${index + 1}: ${line.trim()}`);
        });
      }
    }
  };
  if (fs.existsSync(uiRoot)) walk(uiRoot);
  return offenders;
}

/**
 * Icon-only buttons with no accessible name — the one accessibility defect that is unambiguously a
 * defect and unambiguously detectable: `IconButton { Icon(contentDescription = null) }` reads as
 * "button" to a screen reader. A string literal or localized `stringResource(...)` description, and an
 * icon beside a `Text` label, provide a name; the scan looks at the whole button block so it can recognize
 * all three cases.
 */
function unlabelledIconButtons(uiRoot) {
  const offenders = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.name.endsWith(".kt")) {
        const lines = fs.readFileSync(full, "utf8").split("\n");
        lines.forEach((line, index) => {
          if (!line.includes("IconButton(")) return;
          // Wide enough for a button whose onClick is a lambda spanning a dozen lines.
          const block = lines.slice(index, index + 30).join("\n");
          const labelled = /contentDescription\s*=\s*(?:"[^"]*"|stringResource\s*\()/.test(block) || block.includes("Text(");
          if (!labelled) offenders.push(`${full}:${index + 1}: an IconButton has no accessible name`);
        });
      }
    }
  };
  if (fs.existsSync(uiRoot)) walk(uiRoot);
  return offenders;
}

/**
 * Icon buttons constrained below the 48dp floor. Material's `IconButton` is 48dp by default; a
 * `Modifier.size(24.dp)` on it silently shrinks the hit area to a quarter of that. The icon inside may
 * be any size — this rule looks only at the button's own size modifier.
 */
function smallIconButtons(uiRoot) {
  const offenders = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.name.endsWith(".kt")) {
        const lines = fs.readFileSync(full, "utf8").split("\n");
        lines.forEach((line, index) => {
          if (!line.includes("IconButton(")) return;
          // Only the button's own modifier counts: stop at the content lambda, so the icon's
          // size inside the button body is not mistaken for the button's size.
          const raw = lines.slice(index, index + 12).join("\n");
          const header = raw.split(") {")[0];
          const sized = header.match(/\.size\((\d+)\.dp\)/);
          if (sized && Number(sized[1]) < 48) {
            offenders.push(`${full}:${index + 1}: an IconButton is ${sized[1]}dp, below the 48dp floor`);
          }
        });
      }
    }
  };
  if (fs.existsSync(uiRoot)) walk(uiRoot);
  return offenders;
}

export function problems(root) {
  const found = [];
  const resRoot = path.join(root, RES);
  const uiRoot = path.join(root, UI);

  const baseFile = path.join(resRoot, "values", "strings.xml");
  if (!fs.existsSync(baseFile)) return ["app/src/main/res/values/strings.xml is missing"];

  const base = readStringNames(baseFile);
  const locales = localeDirs(resRoot);
  if (locales.length < 2) {
    found.push("no translated locale exists: the app targets four countries and ships English only");
  }

  for (const locale of locales) {
    if (locale === "values") continue;
    const translated = readStringNames(stringResourceFiles(path.join(resRoot, locale)));
    for (const name of base.keys()) {
      if (LOCALE_EXEMPT.has(name)) continue;
      if (!translated.has(name)) found.push(`${locale}: string "${name}" is not translated`);
    }
    for (const [name, value] of translated) {
      if (!base.has(name)) found.push(`${locale}: "${name}" does not exist in values/strings.xml`);
      if (!value) found.push(`${locale}: "${name}" is empty`);
    }
  }

  for (const [name, value] of base) {
    if (!value) found.push(`values: "${name}" is empty`);
  }

  const total = countHardcodedCopy(uiRoot);
  if (total > HARDCODED_COPY_BASELINE) {
    found.push(
      `hardcoded user-facing copy grew from ${HARDCODED_COPY_BASELINE} to ${total}: ` +
        `add the sentence to res/values/strings.xml instead (the remaining debt is R12-P2-01)`
    );
  }

  for (const offender of unlabelledIconButtons(uiRoot)) {
    found.push(offender);
  }

  for (const offender of smallIconButtons(uiRoot)) {
    found.push(offender);
  }

  for (const offender of slate400AsText(uiRoot)) {
    found.push(`Slate400 colours text below the 4.5:1 floor — use Slate500 (${offender})`);
  }

  return found;
}

function selftest() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ui-copy-"));
  const res = path.join(tmp, RES);
  const ui = path.join(tmp, UI);
  fs.mkdirSync(path.join(res, "values"), { recursive: true });
  fs.mkdirSync(path.join(res, "values-sw"), { recursive: true });
  fs.mkdirSync(ui, { recursive: true });

  const write = (target, body) => {
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, body);
  };
  const baseStrings = (extra = "") =>
    `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n  <string name="app_name">Skills Exchange</string>\n  <string name="safety_sos_panic">SOS PANIC</string>\n  <string name="receipt_sheet_title">Payment receipts</string>\n${extra}</resources>\n`;

  write(path.join(res, "values", "strings.xml"), baseStrings());
  write(
    path.join(res, "values-sw", "strings.xml"),
    `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n  <string name="safety_sos_panic">MSAADA WA HARAKA</string>\n</resources>\n`
  );
  write(
    path.join(res, "values-sw", "strings_payments.xml"),
    `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n  <string name="receipt_sheet_title">Risiti za malipo</string>\n</resources>\n`
  );
  write(
    path.join(ui, "Clean.kt"),
    `class Clean {\n  fun a() { Text("•", color = Slate400) }\n  fun b() { Text(stringResource(R.string.safety_sos_panic)) }\n}\n`
  );

  const cleanProblems = problems(tmp);
  if (cleanProblems.length > 0) {
    throw new Error(`selftest: a clean tree must pass, got ${JSON.stringify(cleanProblems)}`);
  }

  // 1. a locale that is missing a key
  write(
    path.join(res, "values-sw", "strings.xml"),
    `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n</resources>\n`
  );
  const missingKey = problems(tmp);
  if (!missingKey.some((problem) => problem.includes('"safety_sos_panic" is not translated'))) {
    throw new Error("selftest: a missing translation was not refused");
  }
  write(
    path.join(res, "values-sw", "strings.xml"),
    `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n  <string name="safety_sos_panic">MSAADA WA HARAKA</string>\n</resources>\n`
  );

  // 2. copy that grows back
  write(
    path.join(ui, "Loud.kt"),
    `class Loud {\n${Array.from({ length: HARDCODED_COPY_BASELINE + 1 }, () => '  fun f() { Text("hello") }').join("\n")}\n}\n`
  );
  const grown = problems(tmp);
  if (!grown.some((problem) => problem.includes("hardcoded user-facing copy grew"))) {
    throw new Error("selftest: a new hardcoded sentence was not refused");
  }
  fs.rmSync(path.join(ui, "Loud.kt"));

  // 2b. the conditional form — invisible until this rule existed. `text = if (busy) "..." else "..."`
  //     matches no spelling in COPY_SPELLINGS, so a whole screen of button labels could be added and
  //     the guard would stay green.
  write(
    path.join(ui, "Conditional.kt"),
    `class Conditional {\n  fun f(busy: Boolean) {\n${Array.from(
      { length: HARDCODED_COPY_BASELINE + 1 },
      () => '    B(text = if (busy) "Submitting the request" else "Submit the request")'
    ).join("\n")}\n  }\n}\n`
  );
  const conditional = problems(tmp);
  if (!conditional.some((problem) => problem.includes("hardcoded user-facing copy grew"))) {
    throw new Error("selftest: copy inside an if/else was not counted");
  }
  fs.rmSync(path.join(ui, "Conditional.kt"));

  // 2c. ...but an UPPER_CASE token in the same position is a status constant, not a sentence.
  //     Counting it would put a number in the baseline that no translator can ever remove.
  write(
    path.join(ui, "Tokens.kt"),
    `class Tokens {\n  fun f(done: Boolean) {\n${Array.from(
      { length: HARDCODED_COPY_BASELINE + 1 },
      () => '    B(text = if (done) "NOT_STARTED" else "DRAFT")'
    ).join("\n")}\n  }\n}\n`
  );
  const tokens = problems(tmp);
  if (tokens.some((problem) => problem.includes("hardcoded user-facing copy grew"))) {
    throw new Error("selftest: an UPPER_CASE status token was counted as copy");
  }
  fs.rmSync(path.join(ui, "Tokens.kt"));

  // 3. graphics tint used as text colour
  write(path.join(ui, "Tinted.kt"), `class Tinted {\n  fun f() { Text("Cancel", color = Slate400) }\n}\n`);
  const tinted = problems(tmp);
  if (!tinted.some((problem) => problem.includes("Slate400 colours text"))) {
    throw new Error("selftest: Slate400 as a text colour was not refused");
  }

  // 4. an icon-only button with no accessible name
  write(
    path.join(ui, "Unlabelled.kt"),
    `class Unlabelled {\n  fun f() {\n    IconButton(onClick = {}) {\n      Icon(Icons.Default.Close, contentDescription = null)\n    }\n  }\n}\n`
  );
  const unlabelled = problems(tmp);
  if (!unlabelled.some((problem) => problem.includes("no accessible name"))) {
    throw new Error("selftest: an unlabelled IconButton was not refused");
  }
  fs.rmSync(path.join(ui, "Unlabelled.kt"));

  // 4b. a localized string resource is also an accessible name; do not require hardcoded English copy.
  write(
    path.join(ui, "LocalizedButton.kt"),
    `class LocalizedButton {\n  fun f() {\n    IconButton(onClick = {}) {\n      Icon(Icons.Default.Close, contentDescription = stringResource(R.string.safety_sos_panic))\n    }\n  }\n}\n`
  );
  const localizedButton = problems(tmp);
  if (localizedButton.some((problem) => problem.includes("no accessible name"))) {
    throw new Error("selftest: a localized IconButton description was incorrectly refused");
  }
  fs.rmSync(path.join(ui, "LocalizedButton.kt"));

  // 5. an icon button smaller than the touch floor
  write(
    path.join(ui, "Tiny.kt"),
    `class Tiny {\n  fun f() {\n    IconButton(onClick = {}, modifier = Modifier.size(24.dp)) {\n      Icon(Icons.Default.Close, contentDescription = "Close")\n    }\n  }\n}\n`
  );
  const tiny = problems(tmp);
  if (!tiny.some((problem) => problem.includes("below the 48dp floor"))) {
    throw new Error("selftest: a 24dp IconButton was not refused");
  }
  fs.rmSync(path.join(ui, "Tiny.kt"));

  fs.rmSync(tmp, { recursive: true, force: true });
  console.log("UI copy guard selftest passed: clean passes; a missing translation, new hardcoded copy, a tint-as-text, an unlabelled IconButton and a 24dp IconButton are each refused.");
}

if (process.argv.includes("--selftest")) {
  selftest();
} else {
  const found = problems(process.cwd());
  if (found.length > 0) {
    console.error(`UI copy check failed (${found.length} problem(s)):`);
    for (const problem of found) console.error(`  - ${problem}`);
    process.exit(1);
  }
  const resRoot = path.join(process.cwd(), RES);
  const base = readStringNames(path.join(resRoot, "values", "strings.xml"));
  const locales = localeDirs(resRoot).filter((locale) => locale !== "values");
  const total = countHardcodedCopy(path.join(process.cwd(), UI));
  console.log(
    `UI copy check passed: ${base.size} strings in ${locales.length + 1} locale(s) ` +
      `(${locales.join(", ")}), ${total}/${HARDCODED_COPY_BASELINE} inline sentences left before the baseline moves, ` +
      `no Slate400 text.`
  );
}
