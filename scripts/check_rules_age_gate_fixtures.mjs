/**
 * GAP-008 AC3: every rules test that CREATES a job must confirm the age first.
 *
 * WHY THIS GUARD EXISTS, AND WHAT IT WOULD HAVE SAVED. The age gate was added to the `jobs` create
 * rule, and four existing tests began failing -- each for a reason that had nothing to do with what
 * it was actually testing. One of them ("canonical new request with validated price shape") failed on
 * its SUCCESS case because the positive path had never been given a confirmation; that test's whole
 * point is the price shape, and it would have reported a price bug. Another ("paused NEW_WORK refuses
 * a new job") would have KEPT PASSING for the wrong reason -- the job was refused because the account
 * had no age record, not because NEW_WORK was paused -- so the pause rule would have silently stopped
 * being covered while its test stayed green.
 *
 * That second failure mode is the dangerous one: a negative assertion passes when ANY precondition
 * fails, so adding a new precondition to a rule quietly guts every negative test that relies on it.
 * A guard is the only thing that scales past remembering.
 *
 * WHAT IT CHECKS. For each `test(` block that writes a job as a signed-in client, the block must
 * either call the `confirmAge(...)` helper, or write as an account the helper established in the same
 * block's setup. Blocks that write with rules DISABLED are exempt: `withSecurityRulesDisabled` is
 * already a deliberate statement that this write is not about what a client may do.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = new URL("..", import.meta.url).pathname;
const FILE = join(ROOT, "rules-test/firestore.rules.test.mjs");
const source = readFileSync(FILE, "utf8");
const lines = source.split("\n");

/** Split the file into `test(...)` blocks by brace matching. */
function blocks() {
  const found = [];
  const head = /^test\(/;
  for (let i = 0; i < lines.length; i += 1) {
    if (!head.test(lines[i])) continue;
    // The block's name, for the error message.
    const nameMatch = /^test\(\s*"([^"]+)"/.exec(lines[i]);
    let depth = 0;
    let started = false;
    let end = i;
    for (let j = i; j < lines.length; j += 1) {
      for (const ch of lines[j]) {
        if (ch === "{") {
          depth += 1;
          started = true;
        } else if (ch === "}") {
          depth -= 1;
        }
      }
      if (started && depth === 0) {
        end = j;
        break;
      }
    }
    found.push({
      name: nameMatch ? nameMatch[1] : `(unnamed test at line ${i + 1})`,
      startLine: i + 1,
      text: lines.slice(i, end + 1).join("\n"),
    });
    i = end;
  }
  return found;
}

/**
 * A CREATE of a `jobs` document, as opposed to a read or an update of an existing one.
 *
 * `setDoc(doc(..., "jobs", ...))` and `addDoc(collection(..., "jobs"))` are creates; `updateDoc` is
 * not, and neither is `getDoc`. The path may be a literal or a variable, so the pattern stops at the
 * collection name rather than assuming a literal id.
 */
function createsJob(text) {
  // The path after the collection is a document id, then optionally MORE segments. A write to
  // `jobs/{id}/messages/{m}` is a subcollection write governed by its own rule, not by the jobs create
  // rule -- and an earlier version of this matcher flagged exactly those, because `[^)]*` ran straight
  // through the nested parens. So: `"jobs"` must be followed by exactly one id and then the close.
  const setDoc = /setDoc\(\s*doc\(\s*[^,]+,\s*"jobs"\s*,\s*[^,)]+\s*\)/g;
  const addDoc = /addDoc\(\s*collection\(\s*[^,]+,\s*"jobs"\s*\)/g;
  // A subcollection write names a third path segment; those are never matched above, because the
  // close paren must follow the second argument.
  return setDoc.test(text) || addDoc.test(text);
}

const problems = [];
let checked = 0;
let exempt = 0;

for (const block of blocks()) {
  if (!createsJob(block.text)) continue;

  // Writes that only ever happen with rules disabled are not about client permission.
  const clientWrites = block.text.replace(/withSecurityRulesDisabled\([\s\S]*?\);\s*\}\);/g, "");
  if (!createsJob(clientWrites)) {
    exempt += 1;
    continue;
  }
  checked += 1;
  if (!/confirmAge\(/.test(block.text)) {
    problems.push(
      `${block.name} (line ${block.startLine}) creates a job as a client but never calls confirmAge(...). ` +
        `The jobs create rule now requires a recorded age confirmation, so this test either fails for a ` +
        `reason unrelated to what it proves, or -- if it asserts a REFUSAL -- passes for the wrong reason ` +
        `and stops testing its own subject.`
    );
  }
}

if (checked === 0) {
  problems.push(
    "no job-creating test blocks were analysed -- the matcher has gone stale, which would make this " +
      "guard pass by finding nothing"
  );
}

if (problems.length > 0) {
  console.error("check_rules_age_gate_fixtures: FAILED");
  for (const problem of problems) console.error(`  - ${problem}`);
  console.error(
    "\nAdd `await confirmAge(<uid>)` at the top of the block, for every account whose write is meant to " +
      "reach the rule under test."
  );
  process.exit(1);
}

console.log(
  `check_rules_age_gate_fixtures: OK (${checked} job-creating test block(s) confirm the age first; ` +
    `${exempt} write only with rules disabled)`
);
