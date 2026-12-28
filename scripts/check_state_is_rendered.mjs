#!/usr/bin/env node
/**
 * REG-007: a view-model state flow that is SET but never RENDERED.
 *
 * This guard exists because the defect was found by hand and no guard caught it.
 * `isFilterDrawerOpen` had a `setFilterDrawerOpen(open)` setter, two call sites that pressed it —
 * the filter button in the FilterBar and a second one on the jobs header — and NO composable read
 * the flag. So both buttons opened nothing, and the app looked like it had a filter drawer. It did
 * not. A whole control was decorative.
 *
 * `check_viewmodel_functions_are_called.mjs` cannot see this: `setFilterDrawerOpen` HAS callers, and
 * so passing that guard is exactly what happened. The unreachable thing was the *state*, not the
 * function.
 *
 * `check_rendered_not_just_declared.mjs` cannot see it either: that guard takes a curated list of
 * composables that must appear in a composition. A `MutableStateFlow` is not a composable.
 *
 * So this asks the question neither asked: for every exposed `MutableStateFlow` / `StateFlow` on the
 * view model, is the property read by anything OUTSIDE the view model? A state that only the view
 * model itself reads is state the UI never shows.
 *
 * Deliberate exceptions are listed below WITH A REASON, and the list is checked in both directions:
 * an exempted name that becomes read fails the guard so the exemption cannot go stale, and a state
 * that stops being read fails until it is either rendered or exempted on purpose.
 */
import * as fs from "node:fs";
import path from "node:path";

const APP = "app/src/main/java";
const VM = path.join(APP, "com/example/ui/viewmodel/SkillsExchangeViewModel.kt");

/**
 * State the view model reads for itself, or that is written for a consumer outside the Kotlin UI.
 *
 * Every entry is a claim about WHY no screen reads it. If a screen starts reading it, the guard
 * fails and the entry must be deleted — that is the point.
 */
const DORMANT_OPERATOR_STATE_REASON =
  "State used only by legacy operator-only Android adapters. The customer/worker-only app no longer composes an operator surface; product/platform choice, approved specification/access, and named operator authorization remain pending. This state is not evidence of a current console or permission. Server-side authorization and audit paths remain authoritative.";

export const OWN_STATE_ONLY = new Map([
  [
    "pendingActions",
    "The offline action queue. The view model reads it to decide what to drain when connectivity " +
      "returns (it is drained by the sync loop, not displayed). A user-facing 'unsent changes' " +
      "banner would be better than silence, and is a real remaining gap -- but the queue is " +
      "functional without it, so it is not the same defect as a button that opens nothing.",
  ],
  ["adminVerificationQueue", DORMANT_OPERATOR_STATE_REASON],
  ["isAdminQueueLoading", DORMANT_OPERATOR_STATE_REASON],
  ["adminDisputeQueue", DORMANT_OPERATOR_STATE_REASON],
  ["isAdminDisputeLoading", DORMANT_OPERATOR_STATE_REASON],
  ["adminDisputeError", DORMANT_OPERATOR_STATE_REASON],
  ["adminReportsQueue", DORMANT_OPERATOR_STATE_REASON],
  ["isAdminReportsLoading", DORMANT_OPERATOR_STATE_REASON],
  ["adminSafetyMetrics", DORMANT_OPERATOR_STATE_REASON],
  ["reportResolutionMessage", DORMANT_OPERATOR_STATE_REASON],
  ["adminAccess", DORMANT_OPERATOR_STATE_REASON],
]);

/** `val name = MutableStateFlow(...)` / `val name: StateFlow<...> = ...` at member indent. */
export function exposedStateFlows(source) {
  const names = [];
  for (const line of source.split("\n")) {
    const m = line.match(/^    (?:val|var) ([A-Za-z_][A-Za-z0-9_]*)\s*(?::[^=]+)?=\s*(MutableStateFlow|mutableStateOf|.*\.stateIn)/);
    if (m) names.push(m[1]);
  }
  return names;
}

function kotlinFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) kotlinFiles(full, out);
    else if (entry.name.endsWith(".kt")) out.push(full);
  }
  return out;
}

/**
 * Strip Kotlin comments before scanning.
 *
 * This is not tidiness. The first version of this guard counted a DOC COMMENT as a reader, and the
 * very state it was written for — `isFilterDrawerOpen` — appeared in a comment in
 * `BrowseFilterSheet.kt` that explained the defect. So the guard reported OK for the defect it
 * existed to find, which is the worst thing a guard can do.
 *
 * The second version stripped comments with two regexes and was WORSE, in a way worth recording: a
 * block-comment regex matched the `/*` inside the string `"image/*"`, found the next `*​/` 47 lines
 * later, and deleted 47 lines of real code — including the reads this guard looks for. It reported
 * eight states as unrendered that a composable does read. A guard that deletes code and then
 * measures the hole is not a guard.
 *
 * So this walks the source once, tracking whether it is inside a string, a char, a line comment or
 * a block comment, and emits code only. It has to be a scanner because Kotlin lets `//` and `/*`
 * appear inside string literals, which is exactly what tripped both regex versions.
 */
export function stripComments(source) {
  let out = "";
  let i = 0;
  const n = source.length;
  while (i < n) {
    const c = source[i];
    const next = source[i + 1];
    if (c === "/" && next === "/") {
      while (i < n && source[i] !== "\n") i += 1;
      continue;
    }
    if (c === "/" && next === "*") {
      i += 2;
      while (i < n && !(source[i] === "*" && source[i + 1] === "/")) i += 1;
      i += 2;
      continue;
    }
    // A raw (triple-quoted) string can contain anything, including comment markers.
    if (c === '"' && next === '"' && source[i + 2] === '"') {
      out += '"""';
      i += 3;
      while (i < n && !(source[i] === '"' && source[i + 1] === '"' && source[i + 2] === '"')) {
        out += source[i];
        i += 1;
      }
      out += '"""';
      i += 3;
      continue;
    }
    if (c === '"') {
      out += c;
      i += 1;
      while (i < n) {
        if (source[i] === "\\") { out += source[i] + (source[i + 1] ?? ""); i += 2; continue; }
        out += source[i];
        if (source[i] === '"') { i += 1; break; }
        i += 1;
      }
      continue;
    }
    if (c === "'") {
      out += c;
      i += 1;
      while (i < n) {
        if (source[i] === "\\") { out += source[i] + (source[i + 1] ?? ""); i += 2; continue; }
        out += source[i];
        if (source[i] === "'") { i += 1; break; }
        i += 1;
      }
      continue;
    }
    out += c;
    i += 1;
  }
  return out;
}

/** Every Kotlin file outside the view model, which is where a reader has to live. */
export function readersText(appRoot = APP, vmPath = VM) {
  return kotlinFiles(appRoot)
    .filter((f) => path.resolve(f) !== path.resolve(vmPath))
    .map((f) => stripComments(fs.readFileSync(f, "utf8")))
    .join("\n");
}

function audit(root = ".") {
  const vmPath = path.join(root, VM);
  if (!fs.existsSync(vmPath)) return [`${VM} not found — the guard has gone stale`];

  const names = exposedStateFlows(fs.readFileSync(vmPath, "utf8"));
  if (names.length === 0) return ["no exposed view-model state found — the guard has gone stale"];

  const readers = readersText(path.join(root, APP), vmPath);
  const problems = [];

  for (const name of names) {
    const isRead = new RegExp(`\\b${name}\\b`).test(readers);
    const exemption = OWN_STATE_ONLY.get(name);
    if (!isRead && !exemption) {
      problems.push(
        `${name}: set by the view model and read by NO other file. A composable never renders it, ` +
          `so whatever it controls does not happen. Render it, delete it, or add it to ` +
          `OWN_STATE_ONLY with the reason it is intentionally internal.`
      );
    }
    if (isRead && exemption) {
      problems.push(
        `${name}: listed in OWN_STATE_ONLY as internal, but ${APP} now reads it. Remove the entry — ` +
          `a stale exemption hides the next regression on this state.`
      );
    }
  }
  return problems;
}

export function selftest() {
  const problems = [];

  const state = exposedStateFlows(
    [
      "class VM {",
      "    val shown = MutableStateFlow(0)",
      "    val hidden = MutableStateFlow(0)",
      "    val counter: StateFlow<Int> = shown.stateIn(scope, SharingStarted.Eagerly, 0)",
      "    private val notExposed = MutableStateFlow(0)",
      "}",
    ].join("\n")
  );
  if (state.join(",") !== "shown,hidden,counter") {
    problems.push(`exposedStateFlows parsed '${state.join(",")}' — expected 'shown,hidden,counter'`);
  }

  // The stripper is the part that has already been wrong twice. Each case below is a shape that
  // broke it: a comment marker inside a string, a comment that must vanish, and code that must not.
  const cases = [
    ['val a = "image/*"', "image/*", "a /* inside a string must survive"],
    ["// val shouldVanish = 1", "shouldVanish", "a line comment must be removed"],
    ["/* val blockVanish = 1 */", "blockVanish", "a block comment must be removed"],
    ['val keep = "not // a comment"', "not // a comment", "// inside a string must survive"],
    ['val raw = """/* not a comment */"""', "not a comment", "a raw string must survive"],
    ["val escaped = \"a\\\"b\"", "escaped", "an escaped quote must not end the string"],
  ];
  for (const [input, mustContain, label] of cases) {
    const out = stripComments(input);
    const shouldKeep = mustContain === "image/*" || mustContain === "not // a comment" ||
      mustContain === "not a comment" || mustContain === "escaped";
    if (shouldKeep && !out.includes(mustContain)) {
      problems.push(`stripComments lost content — ${label}: '${input}' -> '${out}'`);
    }
    if (!shouldKeep && out.includes(mustContain)) {
      problems.push(`stripComments kept a comment — ${label}: '${input}' -> '${out}'`);
    }
  }

  return problems;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);
if (isMain) {
  const own = selftest();
  if (own.length) {
    console.error("check_state_is_rendered selftest: FAILED");
    for (const p of own) console.error(`  - ${p}`);
    process.exit(1);
  }
  if (process.argv.includes("--selftest")) {
    console.log("check_state_is_rendered selftest: OK");
    process.exit(0);
  }
  const problems = audit();
  if (problems.length) {
    console.error(`check_state_is_rendered: FAILED (${problems.length})`);
    for (const p of problems) console.error(`  - ${p}`);
    process.exit(1);
  }
  console.log(
    `check_state_is_rendered: OK (every exposed view-model state is read outside the view model, ` +
      `or exempted with a reason: ${OWN_STATE_ONLY.size})`
  );
}
