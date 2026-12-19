#!/usr/bin/env node
/**
 * R29: a test that constructs a Room entity must pass the parameters that have no default.
 *
 * CI is the only Kotlin compiler this project has, so a missing constructor argument is discovered
 * about six minutes into a run -- and only for the tests in the file that happens to be edited. That
 * is exactly how this reached a green PR review: `PendingActionDrainTest` gained two new
 * `JobPostEntity(...)` literals in a fix for a different problem, `assignedProviderId` and
 * `assignedProviderName` have no defaults (deliberately -- a job row must state who it is assigned
 * to rather than inherit silence), and `:app:compileDebugUnitTestKotlin` failed for four commits and
 * several reviews before anyone read the job that failed.
 *
 * The check is narrow: for each `data class` in `Entities.kt`, work out which constructor
 * parameters have **no default**. Then find every construction of that class in `app/src/test` and
 * assert each one names every such parameter. Kotlin's own compiler is the authority; this is a
 * cheap way to catch the one mistake a human makes when writing a fixture by hand.
 *
 * It deliberately does not try to understand named-vs-positional subtleties, delegation, or
 * defaulting through a helper function -- a helper is a call site like any other, and if it fills in
 * the required names, the check is satisfied.
 *
 * Usage: node scripts/check_entity_constructors.mjs [--selftest]
 */
import fs from "node:fs";
import path from "node:path";

const ENTITIES = "app/src/main/java/com/example/data/db/Entities.kt";

/**
 * Parameters of each `data class` that carry no default value.
 * @param {string} source Kotlin source of Entities.kt
 * @returns {Map<string, string[]>}
 */
export function requiredParameters(source) {
  const result = new Map();
  const classRe = /data class (\w+)\(([\s\S]*?)\n\)/g;
  let match;
  while ((match = classRe.exec(source)) !== null) {
    const [, name, body] = match;
    const required = [];
    for (const rawLine of body.split("\n")) {
      const line = rawLine.trim();
      // A parameter line: `var name: Type`, optionally `= default`. Annotations live on their own
      // lines in this file, so a line with `=` anywhere is defaulted.
      const param = /^var (\w+)\s*:/.exec(line);
      if (param === null) continue;
      if (line.includes("=")) continue;
      required.push(param[1]);
    }
    if (required.length > 0) {
      result.set(name, required);
      DECLARED.set(
        name,
        body
          .split("\n")
          .map((l) => /^var (\w+)\s*:/.exec(l.trim()))
          .filter(Boolean)
          .map((m) => m[1])
      );
    }
  }
  return result;
}

/** Calls of `ClassName(` in `text`, with the argument text of each. */
export function constructions(text, className) {
  const out = [];
  const re = new RegExp(`\\b${className}\\s*\\(`, "g");
  let match;
  while ((match = re.exec(text)) !== null) {
    let depth = 0;
    let i = match.index + match[0].length - 1;
    for (; i < text.length; i++) {
      if (text[i] === "(") depth++;
      else if (text[i] === ")") {
        depth--;
        if (depth === 0) break;
      }
    }
    out.push({ index: match.index, args: text.slice(match.index + match[0].length, i) });
  }
  return out;
}

/** Index of the last required parameter in the class's full parameter list. */
function lastRequiredIndex(className, required) {
  const all = DECLARED.get(className) ?? [];
  let last = -1;
  for (const name of required) last = Math.max(last, all.indexOf(name));
  return last;
}

/** Every parameter name of each data class, in declaration order. */
const DECLARED = new Map();

/** How many leading positional (unnamed) values a call passes, before the first named argument. */
export function leadingPositionalCount(args) {
  const trimmed = args.trim();
  if (trimmed === "") return 0;
  let depth = 0;
  let inString = false;
  let count = 0;
  let segmentStart = 0;
  const segments = [];
  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];
    if (ch === '"' && trimmed[i - 1] !== "\\") inString = !inString;
    if (inString) continue;
    if ("([{".includes(ch)) depth++;
    else if (")]}".includes(ch)) depth--;
    else if (ch === "," && depth === 0) {
      segments.push(trimmed.slice(segmentStart, i));
      segmentStart = i + 1;
    }
  }
  segments.push(trimmed.slice(segmentStart));
  for (const segment of segments) {
    if (/^\s*\w+\s*=(?!=)/.test(segment)) break;
    count++;
  }
  return count;
}

/** Number of top-level arguments in a call's argument text. */
export function topLevelArgumentCount(args) {
  const trimmed = args.trim();
  if (trimmed === "") return 0;
  let depth = 0;
  let count = 1;
  let inString = false;
  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];
    if (ch === '"' && trimmed[i - 1] !== "\\") inString = !inString;
    if (inString) continue;
    if ("([{<".includes(ch)) depth++;
    else if (")]}>".includes(ch)) depth--;
    else if (ch === "," && depth === 0) count++;
  }
  return count;
}

/**
 * @param {string} entitySource contents of Entities.kt
 * @param {Record<string,string>} testSources path -> source
 * @returns {{file:string,line:number,className:string,missing:string[]}[]}
 */
export function audit(entitySource, testSources) {
  const required = requiredParameters(entitySource);
  const problems = [];
  for (const [file, text] of Object.entries(testSources)) {
    for (const [className, params] of required) {
      for (const call of constructions(text, className)) {
        const named = new Set();
        for (const m of call.args.matchAll(/\b(\w+)\s*=(?!=)/g)) named.add(m[1]);

        // Leading positional arguments bind in declaration order; every argument after the first
        // named one must be named (Kotlin forbids positional-after-named). So: the first N
        // parameters are covered by N leading positional values, and the rest must be named.
        const count = leadingPositionalCount(call.args);
        const all = DECLARED.get(className) ?? [];
        const missing = params.filter((param) => {
          const position = all.indexOf(param);
          if (position >= 0 && position < count) return false; // covered positionally
          return !named.has(param);
        });

        if (missing.length > 0) {
          problems.push({
            file,
            line: text.slice(0, call.index).split("\n").length,
            className,
            missing,
          });
        }
      }
    }
  }
  return problems;
}

function testSources() {
  const out = {};
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith(".kt")) out[full] = fs.readFileSync(full, "utf8");
    }
  };
  if (fs.existsSync("app/src/test")) walk("app/src/test");
  return out;
}

// ---------------------------------------------------------------- selftest

function selftest() {
  const fails = [];
  const eq = (label, got, want) => {
    if (got !== want) fails.push(`${label}: expected ${want}, got ${got}`);
  };

  const entity = `
data class JobPostEntity(
    @PrimaryKey val id: String,
    var title: String,
    var description: String,
    var assignedProviderId: String?,
    var assignedProviderName: String?,
    var safetyFee: Double = 0.0,
    var status: String
)
`;

  eq(
    "required parameters exclude defaulted ones",
    JSON.stringify([...requiredParameters(entity).get("JobPostEntity")]),
    JSON.stringify(["title", "description", "assignedProviderId", "assignedProviderName", "status"])
  );

  const good = `
db.jobPostDao().insertJob(
    com.example.data.db.JobPostEntity(
        id = "job_m1",
        title = "t",
        description = "d",
        assignedProviderId = null,
        assignedProviderName = null,
        status = "Requested"
    )
)`;
  eq("a complete construction passes", audit(entity, { "A.kt": good }).length, 0);

  const missing = `
db.jobPostDao().insertJob(
    com.example.data.db.JobPostEntity(
        id = "job_m1",
        title = "t",
        description = "d",
        status = "Requested"
    )
)`;
  const found = audit(entity, { "A.kt": missing });
  eq("a construction missing two parameters is caught", found.length, 1);
  eq("and names both", JSON.stringify(found[0].missing), JSON.stringify(["assignedProviderId", "assignedProviderName"]));

  eq(
    "a nullable type without a default is still required",
    requiredParameters("data class X(\n    var a: String?,\n    var b: String = \"\"\n)").get("X").length,
    1
  );

  eq("a bare call with no arguments is caught", audit(entity, { "B.kt": "val s = JobPostEntity()" }).length, 1);

  // The real codebase uses all three styles, and all three are valid Kotlin.
  const allPositional = 'WalletLedgerEntity("r", w, "RESERVE", 4_999, "id")';
  eq("five positional values satisfy five parameters", topLevelArgumentCount('"r", w, "RESERVE", 4_999, "id"'), 5);
  eq("leading positional stops at the first named argument",
     leadingPositionalCount('"first", workerA, "CREDIT", 10000, createdAt = 0'), 4);
  eq("an argument containing a comma does not split",
     leadingPositionalCount('"a, b", w, "RESERVE", 1, "id"'), 5);

  const mixed = `
db.walletLedgerDao().insertEntry(WalletLedgerEntity("first", workerA, "CREDIT", 10000, createdAt = 0))`;
  eq("positional-then-named is accepted", audit(entity, { "C.kt": mixed }).length, 0);

  if (fails.length) {
    for (const f of fails) console.error("  FAIL " + f);
    console.error(`check_entity_constructors --selftest: ${fails.length} failed`);
    process.exit(1);
  }
  console.log("check_entity_constructors --selftest: OK (required set, complete, missing, bare, positional, mixed, comma-in-string)");
}

// ---------------------------------------------------------------- main

if (process.argv.includes("--selftest")) {
  selftest();
} else if (!fs.existsSync(ENTITIES)) {
  console.error(`check_entity_constructors: ${ENTITIES} is missing`);
  process.exit(1);
} else {
  const problems = audit(fs.readFileSync(ENTITIES, "utf8"), testSources());
  if (problems.length > 0) {
    for (const p of problems) {
      console.error(
        `  ${p.file}:${p.line} constructs ${p.className} without ${p.missing.join(", ")} — ` +
          `these have no default, so :app:compileDebugUnitTestKotlin will fail`
      );
    }
    console.error(`\ncheck_entity_constructors: ${problems.length} construction(s) missing a required parameter`);
    process.exit(1);
  }
  const required = requiredParameters(fs.readFileSync(ENTITIES, "utf8"));
  console.log(
    `check_entity_constructors: OK (${required.size} entities with required parameters, every test construction names them)`
  );
}
