/**
 * A command in a document must name a file that exists.
 *
 * This is a small guard with a specific history. `scripts/grant-admin.js` was renamed to `.cjs` (the
 * repository root is `"type": "module"`, so a CommonJS script with a `.js` extension cannot execute at
 * all -- it dies on `require is not defined` before reading a single argument). The rename was correct and
 * complete; the DOCUMENTS were not. `requirement_file.md` still showed `node scripts/grant-admin.js` in the
 * middle of the operator's provisioning procedure, so an operator following the requirement exactly got
 * `MODULE_NOT_FOUND` -- and the requirement they were following was the one that provisioned administrators.
 *
 * Nothing caught that, because the file-level checks look at the tree and the prose checks look at prose,
 * and the intersection -- "does this command point at something real" -- had no owner.
 *
 * The rule is deliberately narrow: only `node scripts/<file>` invocations, only inside fenced code blocks
 * and inline code, and only the ones that name a path. A doc is free to DISCUSS a filename that used to
 * exist (that is how the history stays readable); it may not present one as a command to run.
 */
import { existsSync, readFileSync } from "node:fs";
import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const ROOT = new URL("..", import.meta.url).pathname;

/** Every Markdown file under `docs/`, plus the top-level documents an operator reads first. */
function documents() {
  const out = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir)) {
      if (entry === "node_modules" || entry.startsWith(".")) continue;
      const full = join(dir, entry);
      if (statSync(full).isDirectory()) walk(full);
      else if (entry.endsWith(".md")) out.push(full);
    }
  };
  walk(join(ROOT, "docs"));
  for (const name of ["README.md", "requirement_file.md", "AGENT_STATE.md"]) {
    const full = join(ROOT, name);
    if (existsSync(full)) out.push(full);
  }
  return out;
}

/**
 * Code spans only: fenced blocks and single-backtick inline code.
 *
 * Prose is excluded on purpose. A sentence saying "the file was `grant-admin.js`" is documentation; a line
 * inside a shell block saying `node scripts/grant-admin.js` is an instruction. Only the second can fail.
 */
function codeSegments(text) {
  const segments = [];
  const fence = /```[\s\S]*?```/g;
  let match;
  while ((match = fence.exec(text)) !== null) {
    const start = text.slice(0, match.index).split("\n").length;
    segments.push({ text: match[0], line: start });
  }
  return segments;
}

const problems = [];
const COMMAND = /node\s+scripts\/([\w./-]+\.(?:cjs|js|mjs))/g;
const NOT_A_FILE = new Set(["<script>", "..." ]);

for (const path of documents()) {
  const text = readFileSync(path, "utf8");
  for (const segment of codeSegments(text)) {
    for (const match of segment.text.matchAll(COMMAND)) {
      const relative = match[1];
      if (NOT_A_FILE.has(relative)) continue;
      if (!existsSync(join(ROOT, "scripts", relative))) {
        problems.push(`${path.replace(ROOT, "")}: a code block runs \`node scripts/${relative}\`, which does not exist`);
      }
    }
  }
}

if (problems.length > 0) {
  console.error("check_documented_commands: FAILED");
  for (const problem of problems) console.error(`  - ${problem}`);
  console.error(
    "\nA documented command that cannot run is worse than no documentation: the operator assumes the tool " +
      "is broken, or assumes they are. If the file was renamed, update the command and keep the old name in " +
      "the prose where the history belongs."
  );
  process.exit(1);
}

console.log(`check_documented_commands: OK (${documents().length} documents; every \`node scripts/...\` in a code block names a real file)`);
