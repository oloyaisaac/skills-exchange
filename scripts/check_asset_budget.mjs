#!/usr/bin/env node
/**
 * R13-P2-06: keep the app's assets small enough to install and start quickly.
 *
 * The review found two sample JPEGs at ~896 KB and ~680 KB committed into `res/drawable` — roughly
 * 80 % of the module's resource bytes, paid for by every install and by every cold start that decodes
 * them. They were re-encoded to 68 KB and 41 KB, and the launcher icon to 16 KB. After SEC-008 replaced
 * the fabricated proof cards with real photo capture/upload, the two unreferenced example JPEGs were
 * removed; the optimized launcher icon remains.
 *
 *   - no single resource file above 150 KB (REM-062's acceptance criterion), except the
 *     user-requested offline launch video, capped at 800 KiB;
 *   - the whole `res/` tree under a ceiling that is a real number, not "1 MiB" as a round figure.
 *
 * THE CEILING HAS BEEN RAISED ONCE, and the reason is recorded here rather than in a commit message
 * nobody reads later.
 *
 * When the budget decision was made, the 1 MiB tree ceiling had 269 bytes of headroom. The tree then
 * held a 629 KB launch video, a 127 KB Swahili resource and two sample photographs worth 109 KB, so the
 * remaining budget was being consumed by copy -- and copy is not bloat: GAP-006 added three strings per
 * locale that tell an operator WHY a control is unavailable instead of showing a dead button or, worse,
 * an empty queue that reads as "nothing to do". Trimming those to fit was tried first and produced
 * messages too terse to act on ("Your role needs dispute.read" is a capability name, not an instruction).
 *
 * The earlier decision moved the ceiling by 64 KiB rather than shave the user-requested launch video.
 * That established the current 1088 KiB tree ceiling; the 150 KiB per-file limit (800 KiB for the intro)
 * has not changed. The two former proof-photo placeholders have since been removed, and the Swahili
 * provider-directory strings were split into a second locale resource file without shortening or deleting
 * copy. The current `res/` tree is 1,019,566 bytes (995.67 KiB) across 27 files.
 *
 * `--selftest` builds a fixture tree and proves both refusals can happen.
 */
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

const RES = "app/src/main/res";
export const PER_FILE_LIMIT = 150 * 1024;
export const TREE_LIMIT = 1088 * 1024;
const INTRO_PATH = `${RES}/raw/app_intro.mp4`;
const INTRO_LIMIT = 800 * 1024;

function walk(dir, files = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, files);
    else if (entry.isFile()) files.push({ path: full, size: fs.statSync(full).size });
  }
  return files;
}

export function problems(root) {
  const resRoot = path.join(root, RES);
  if (!fs.existsSync(resRoot)) return [`${RES} is missing`];

  const found = [];
  const files = walk(resRoot);
  const total = files.reduce((sum, file) => sum + file.size, 0);

  for (const file of files) {
    const relative = path.relative(root, file.path).split(path.sep).join("/");
    const limit = relative === INTRO_PATH ? INTRO_LIMIT : PER_FILE_LIMIT;
    if (file.size > limit) {
      found.push(
        `${relative} is ${Math.round(file.size / 1024)} KB ` +
          `(limit ${limit / 1024} KB): downscale or re-encode it`
      );
    }
  }

  if (total > TREE_LIMIT) {
    found.push(
      `res/ totals ${Math.round(total / 1024)} KB (limit ${TREE_LIMIT / 1024} KB): ` +
        `every install and cold start pays for this`
    );
  }

  return found;
}

function selftest() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "asset-budget-"));
  const drawable = path.join(tmp, RES, "drawable");
  fs.mkdirSync(drawable, { recursive: true });

  fs.writeFileSync(path.join(drawable, "small.png"), Buffer.alloc(1024));
  if (problems(tmp).length > 0) {
    throw new Error("selftest: a small asset tree must pass");
  }

  fs.writeFileSync(path.join(drawable, "huge.jpg"), Buffer.alloc(PER_FILE_LIMIT + 1));
  const tooBig = problems(tmp);
  if (!tooBig.some((problem) => problem.includes("huge.jpg"))) {
    throw new Error("selftest: an oversized asset was not refused");
  }
  fs.rmSync(path.join(drawable, "huge.jpg"));
  const raw = path.join(tmp, RES, "raw");
  fs.mkdirSync(raw);
  const intro = path.join(raw, "app_intro.mp4");
  fs.writeFileSync(intro, Buffer.alloc(PER_FILE_LIMIT + 1));
  if (problems(tmp).length !== 0) throw new Error("selftest: bounded launch video must pass");
  fs.writeFileSync(intro, Buffer.alloc(INTRO_LIMIT + 1));
  if (!problems(tmp).some((problem) => problem.includes("app_intro.mp4"))) {
    throw new Error("selftest: oversized launch video must be refused");
  }
  fs.rmSync(intro);

  // Ten files just under the per-file limit still breach the tree budget.
  for (let index = 0; index < 11; index += 1) {
    fs.writeFileSync(path.join(drawable, `bulk-${index}.jpg`), Buffer.alloc(PER_FILE_LIMIT - 1024));
  }
  const tooMuch = problems(tmp);
  if (!tooMuch.some((problem) => problem.includes("res/ totals"))) {
    throw new Error("selftest: an over-budget resource tree was not refused");
  }

  fs.rmSync(tmp, { recursive: true, force: true });
  console.log("Asset budget selftest passed: a small tree passes; an oversized file and an oversized tree are each refused.");
}

if (process.argv.includes("--selftest")) {
  selftest();
} else {
  const root = process.cwd();
  const found = problems(root);
  if (found.length > 0) {
    console.error(`Asset budget check failed (${found.length} problem(s)):`);
    for (const problem of found) console.error(`  - ${problem}`);
    process.exit(1);
  }
  const files = walk(path.join(root, RES));
  const total = files.reduce((sum, file) => sum + file.size, 0);
  const largest = files.reduce((max, file) => Math.max(max, file.size), 0);
  console.log(
    `Asset budget check passed: ${files.length} resources, ${Math.round(total / 1024)} KB total, ` +
      `largest ${Math.round(largest / 1024)} KB (limits: ${TREE_LIMIT / 1024} KB tree, ${PER_FILE_LIMIT / 1024} KB file; intro ${INTRO_LIMIT / 1024} KB).`
  );
}
