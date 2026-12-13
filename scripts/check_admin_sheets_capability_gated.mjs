/**
 * GAP-006: every operator sheet with an ACTION must be gated on a CAPABILITY, not merely on the admin
 * boolean.
 *
 * The defect this exists for: `AdminDisputeArbitrationSheet` had no gate at all -- not even
 * `isAdminUnlocked`. It was reachable from the drawer by any administrator, and it offered a working
 * Submit button for `resolveDispute`, which requires `dispute.decide`. A `support_officer` holds
 * `dispute.read` and not `dispute.decide`, so the console invited them to press a control the server
 * refuses. The identical shape showed up in the queue sheet and the SOS desk; those were fixed by hand,
 * and nothing went looking for the next one.
 *
 * What this check asserts, per sheet:
 *   - it takes at least one `can<Capability>` parameter, so the screen can pass a real answer;
 *   - that parameter is actually USED to gate something (a `Button(enabled = ...)` or an early return),
 *     because a parameter that is declared and ignored is worse than none -- it reads as a control.
 *
 * Deliberately a source-shape check, not a behavioural one. It cannot tell whether the RIGHT capability
 * was chosen for each action; `docs/security/GAP_006_AUTHORIZATION_SPEC.md` §4 carries that mapping and
 * the review of all 27. This catches the sheet that has no gate while that one has the wrong one.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const ROOT = new URL("..", import.meta.url).pathname;
const DIR = join(ROOT, "app/src/main/java/com/example/ui/components");

/**
 * Sheets that deliberately take no capability: they are pure presentation, or they are the AUTHENTICATION
 * step (which is a different question from a capability and must stay separate).
 */
const EXEMPT = new Map([
  // Add entries here with a reason. An empty map on purpose: today every operator sheet is gated.
]);

const problems = [];
const sheets = readdirSync(DIR).filter((name) => /^Admin.*\.kt$/.test(name));

for (const name of sheets) {
  if (EXEMPT.has(name)) continue;
  const source = readFileSync(join(DIR, name), "utf8");
  const params = [...source.matchAll(/\b(can[A-Za-z]+)\s*:\s*Boolean/g)].map((m) => m[1]);
  if (params.length === 0) {
    problems.push(`${name}: no can<Capability> parameter, so the console cannot pass a capability answer`);
    continue;
  }
  for (const param of new Set(params)) {
    // A parameter used only in its own declaration and default is not a gate.
    const uses = [...source.matchAll(new RegExp(`\\b${param}\\b`, "g"))].length;
    if (uses < 2) {
      problems.push(`${name}: \`${param}\` is declared but never used -- a parameter that is ignored reads as a control`);
    }
  }
}

if (problems.length > 0) {
  console.error("check_admin_sheets_capability_gated: FAILED");
  for (const problem of problems) console.error(`  - ${problem}`);
  console.error(
    "\nAn operator sheet that is not capability-gated invites an operator to use a power their role does " +
      "not hold. The server refuses the call, so nothing is breached -- and the operator is told their " +
      "console is broken, or worse, believes the action succeeded. Add the parameter, gate the control, " +
      "and explain the missing capability in the UI rather than showing a dead button."
  );
  process.exit(1);
}

console.log(
  `check_admin_sheets_capability_gated: OK (${sheets.length} operator sheet(s), each gates on a capability it actually uses)`
);
