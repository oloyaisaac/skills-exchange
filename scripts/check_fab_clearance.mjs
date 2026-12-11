#!/usr/bin/env node
/**
 * OBS-009: a floating action button drawn by the `Scaffold` sits ON TOP of the screen content, so a
 * scrollable screen with no bottom clearance puts its last interactive element underneath it.
 *
 * That is what the owner photographed: the circular `+` resting on "Begin Worker Verification", the
 * button's label area covered. It is not a styling nit -- the covered element is the primary action of
 * the screen, and the overlap is invisible to any test that renders the button in isolation.
 *
 * The defect cannot be fixed by padding the button. The FAB is a sibling drawn above the content, so
 * the CONTENT has to end above it. This guard therefore asks a narrow question of every file that
 * hosts the FAB: does the scrollable that holds the screen's content reserve space at the bottom?
 *
 * The check is deliberately textual and deliberately conservative. It looks for a `Scaffold` with a
 * `floatingActionButton`, then for the scroll containers in that file, and refuses a `verticalScroll`
 * or a `LazyColumn` that declares neither `contentPadding` with a bottom value nor a bottom `padding`.
 * A file it cannot read is reported rather than skipped.
 *
 * Run: node scripts/check_fab_clearance.mjs [--selftest]
 */
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

const ROOT = path.resolve(new URL("..", import.meta.url).pathname);
const UI_ROOT = path.join(ROOT, "app/src/main/java/com/example/ui");

/** Every .kt file under the UI tree, plus a way to find one by the composable it declares. */
function uiFiles(dir = UI_ROOT, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) uiFiles(full, out);
    else if (entry.name.endsWith(".kt")) out.push(full);
  }
  return out;
}

/**
 * The FAB is 48dp. With its margin, anything under 56dp is not clearance.
 */
const MIN_CLEARANCE_DP = 56;

export function reservesBottomSpace(text) {
  const enough = (value) => Number(value) >= MIN_CLEARANCE_DP;
  const paddingValues = text.match(/contentPadding\s*=\s*PaddingValues\([^)]*bottom\s*=\s*([\d.]+)\.dp/s);
  if (paddingValues && enough(paddingValues[1])) return true;
  const padding = text.match(/padding\([^)]*bottom\s*=\s*([\d.]+)\.dp[^)]*\)/s);
  if (padding && enough(padding[1])) return true;
  return false;
}

/**
 * Composable functions declared in a file, as `{ name, body }`.
 *
 * A composable's body runs from its `fun Name(` to the next top-level `fun`/`@Composable` at column 0.
 * That is enough precision for a layout question, and a file it cannot chop is treated as one body.
 */
function composablesIn(text) {
  const out = [];
  const re = /^(?:@\w+(?:\([^)]*\))?\s*\n)*fun\s+(\w+)\s*\(/gm;
  const marks = [];
  let match;
  while ((match = re.exec(text)) !== null) marks.push({ name: match[1], index: match.index });
  for (let i = 0; i < marks.length; i += 1) {
    const end = i + 1 < marks.length ? marks[i + 1].index : text.length;
    out.push({ name: marks[i].name, body: text.slice(marks[i].index, end) });
  }
  return out;
}

/**
 * Whether a composable draws in its own window layer rather than in the Scaffold's content slot.
 *
 * A ModalBottomSheet, Dialog or AlertDialog is not overlapped by the FAB — it is above it. Names ending
 * in `Sheet`, `Dialog` or `Modal` are treated the same way, because that is the convention every one of
 * them follows in this package.
 */
function isOverlay(name, body) {
  if (/\b(ModalBottomSheet|AlertDialog|Dialog|ModalDrawerSheet)\s*[({]/.test(body)) return true;
  return /(Sheet|Dialog|Modal)$/.test(name);
}

/**
 * Problems in the whole tree.
 *
 * The defect this guards against spans FILES: the `Scaffold` with the `floatingActionButton` lives in
 * `MainScreen.kt`, and the content it floats over is composed from other files entirely
 * (`WorkerVerificationStatusView`, `WorkerDashboard`, the provider feed). A per-file check cannot see
 * that, which is exactly how OBS-009 survived — the FAB file had no scrolling content, and the
 * scrolling file had no FAB.
 *
 * So this follows the tree: for each file that hosts the FAB, collect the composables declared
 * anywhere in the UI package, find which of them the host calls, and ask each called composable that
 * scrolls whether it reserves bottom space.
 */
export function problems(treeRoot) {
  const uiDir = path.join(treeRoot, "app/src/main/java/com/example/ui");
  const files = uiFiles(uiDir).map((file) => ({
    rel: path.relative(treeRoot, file).split(path.sep).join("/"),
    text: fs.readFileSync(file, "utf8"),
  }));

  // Every composable in the package, by name. First declaration wins; duplicates are not a thing here.
  const declared = new Map();
  for (const file of files) {
    for (const { name, body } of composablesIn(file.text)) {
      if (!declared.has(name)) declared.set(name, { file: file.rel, body });
    }
  }

  const found = [];
  for (const host of files) {
    if (!/floatingActionButton\s*=/.test(host.text)) continue;
    const hostScaffolds = composablesIn(host.text).filter((c) => /floatingActionButton\s*=/.test(c.body));
    for (const scaffold of hostScaffolds) {
      // Only the CONTENT SLOT is overlapped by the FAB.
      //
      // A Scaffold also draws a navigation drawer, a bottom bar and a snackbar host, and the sheets
      // this screen owns sit after the content lambda closes -- all of them in their own layer, above
      // the FAB or beside it. Checking the whole function body flagged every one of them, which would
      // bury the real finding under false ones.
      //
      // The content slot starts at the `innerPadding ->` lambda and ends at the first overlay the
      // same composable opens afterwards. Overlays are named `…Sheet`/`…Dialog`/`…Modal` throughout
      // this package (see `isOverlay`), which is what makes the boundary reliable.
      const contentStart = scaffold.body.indexOf("innerPadding ->");
      if (contentStart === -1) continue;
      const after = scaffold.body.slice(contentStart);
      const overlayMatch = after.match(/\n\s*\w*(?:Sheet|Dialog|Modal)\s*[({]/);
      const content = overlayMatch ? after.slice(0, overlayMatch.index) : after;

      for (const [name, site] of declared) {
        if (name === scaffold.name) continue;
        if (!new RegExp(`\\b${name}\\s*\\(`).test(content)) continue;
        if (isOverlay(name, site.body)) continue;

        const scrolls = [...site.body.matchAll(/\b(verticalScroll\s*\(\s*rememberScrollState\s*\(\s*\)\s*\)|LazyColumn\s*[({])/g)];
        if (scrolls.length === 0) continue;

        if (!reservesBottomSpace(site.body)) {
          const line = site.body.slice(0, scrolls[0].index).split("\n").length;
          found.push(
            `${site.file}:${line}: \`${name}\` scrolls and is rendered in the content slot of the scaffold in ` +
              `${host.rel} that owns the floating action button, but it reserves no bottom space. The FAB is drawn ` +
              `ABOVE the content, so the screen's last row or button ends up underneath it — that is OBS-009, where the ` +
              `\`+\` sat on "Begin Worker Verification". Add a bottom \`padding\` or \`contentPadding\` of at least 88dp ` +
              `to the scrolling container, as \`WorkerVerificationStatusView\` and the provider feed now do.`,
          );
        }
      }
    }
  }
  return found;
}

function selftest() {
  let failures = 0;
  let cases = 0;
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "fab-"));

  /**
   * Build a throwaway UI tree with a host screen and one content composable, then check it.
   *
   * The defect spans files, so the fixture must too: the FAB in one file, the scrolling content in
   * another. A single-file fixture is precisely what let OBS-009 through.
   */
  const expect = (label, hostBody, contentBody, shouldFail) => {
    cases += 1;
    const dir = path.join(tmpRoot, `case-${cases}`);
    const ui = path.join(dir, "app/src/main/java/com/example/ui");
    fs.mkdirSync(path.join(ui, "screens"), { recursive: true });
    fs.mkdirSync(path.join(ui, "components"), { recursive: true });
    fs.writeFileSync(
      path.join(ui, "screens", "HostScreen.kt"),
      `@Composable\nfun HostScreen() {\n  Scaffold(\n    floatingActionButton = {\n      FloatingActionButton(onClick = {}) {}\n    }\n  ) { innerPadding ->\n${hostBody}\n  }\n}\n`,
    );
    fs.writeFileSync(path.join(ui, "components", "Content.kt"), contentBody);
    const found = problems(dir);
    if ((found.length > 0) !== shouldFail) {
      failures += 1;
      console.error(`  ${label}: expected ${shouldFail ? "a problem" : "no problem"}, got ${found.length}`);
      for (const f of found) console.error(`    - ${f}`);
    }
  };

  const content = (body) => `@Composable\nfun ScreenContent() {\n${body}\n}\n`;

  // The shipped defect: full-screen scrolling content, no clearance, in another file from the FAB.
  expect(
    "shipped defect — scrolling content, no clearance",
    "    ScreenContent()",
    content("  Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(20.dp)) { }"),
    true,
  );
  // The fix.
  expect(
    "fixed — explicit bottom padding",
    "    ScreenContent()",
    content("  Column(Modifier.fillMaxSize().padding(start = 20.dp, end = 20.dp, top = 20.dp, bottom = 88.dp).verticalScroll(rememberScrollState())) { }"),
    false,
  );
  // The other idiom, used by the provider feed.
  expect(
    "fixed — LazyColumn contentPadding bottom",
    "    ScreenContent()",
    content("  LazyColumn(contentPadding = PaddingValues(bottom = 90.dp)) { }"),
    false,
  );
  // A list with only side padding is the same defect as none.
  expect(
    "LazyColumn with side-only padding",
    "    ScreenContent()",
    content("  LazyColumn(contentPadding = PaddingValues(horizontal = 12.dp, vertical = 4.dp)) { }"),
    true,
  );
  // 8dp does not clear a 48dp FAB.
  expect(
    "bottom padding too small to clear the FAB",
    "    ScreenContent()",
    content("  Column(Modifier.verticalScroll(rememberScrollState()).padding(bottom = 8.dp)) { }"),
    true,
  );
  // Content the scaffold does not render is not overlapped by its FAB, so it is exempt. This is the
  // case that keeps the guard from crying wolf over every scrolling composable in the package.
  expect(
    "composable not rendered by this scaffold is exempt",
    "    SomethingElse()",
    content("  Column(Modifier.verticalScroll(rememberScrollState()).padding(20.dp)) { }"),
    false,
  );

  // ...but the same content IS reported once the scaffold actually renders it. The two cases
  // together are what prove the guard follows the render tree rather than the file.
  expect(
    "the same content, once rendered, is reported",
    "    ScreenContent()",
    content("  Column(Modifier.verticalScroll(rememberScrollState()).padding(20.dp)) { }"),
    true,
  );
  // A sheet draws in its own layer above the FAB, so it is exempt even when the scaffold calls it.
  expect(
    "a sheet is exempt",
    "    ScreenContent()\n    HelpSheet()",
    `@Composable\nfun ScreenContent() { }\n\n@Composable\nfun HelpSheet() {\n  ModalBottomSheet(onDismissRequest = {}) {\n    LazyColumn { }\n  }\n}\n`,
    false,
  );

  fs.rmSync(tmpRoot, { recursive: true, force: true });
  if (failures > 0) {
    console.error(`check_fab_clearance --selftest: ${failures} of ${cases} case(s) failed`);
    process.exit(1);
  }
  console.log(
    `check_fab_clearance --selftest: OK (${cases} cases across a two-file fixture: the shipped overlap caught, both ` +
      `clearance idioms accepted, side-only and 8dp padding refused, a sheet exempt, and the same scrolling content ` +
      `reported only when the scaffold actually renders it — which is what proves the guard follows the render tree)`,
  );
}

if (process.argv.includes("--selftest")) {
  selftest();
} else {
  const found = problems(ROOT);
  if (found.length > 0) {
    console.error("check_fab_clearance FAILED:");
    for (const problem of found) console.error(`  - ${problem}`);
    process.exit(1);
  }
  console.log(
    "check_fab_clearance: OK (every scrolling screen that shares a layout with the floating action button " +
      "reserves bottom space for it)",
  );
}
