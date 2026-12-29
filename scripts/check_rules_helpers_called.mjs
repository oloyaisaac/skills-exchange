/**
 * GAP-006: a helper defined in a rules file must be CALLED by at least one rule.
 *
 * Found while executing the role predicates: `hasMalformedRoles()` is defined in `firestore.rules`,
 * documented at length, and referenced by nothing. It is the predicate that would let a screen explain
 * "this token's role claim is malformed" instead of rendering a grid of controls that each fail -- and
 * because no rule calls it, it enforces nothing and no test can make it matter.
 *
 * A dead helper in a rules file is worse than dead code in an application. It reads as a control that
 * exists (the reviewer sees `hasMalformedRoles()` and the paragraph justifying it), it compiles, and the
 * only way to discover it does nothing is to count the call sites. That is precisely the kind of
 * "documented but not wired" defect this milestone keeps finding.
 *
 * Scope: `firestore.rules` and `storage.rules`. Helpers are `function name(...) { ... }`; a helper is
 * live if its name appears after its own closing brace, outside comments.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = new URL("..", import.meta.url).pathname;
const FILES = ["firestore.rules", "storage.rules"];

/**
 * The offenders that exist TODAY. This is a ratchet, not a licence.
 *
 * Each of these is a role restriction (or, for `isPrivatePhotoPath`, a path scoping) that is defined,
 * documented in `docs/security/SEC_010_RULES_VERIFICATION.md`, and called by no rule -- so it enforces
 * nothing. They are listed rather than fixed because wiring them in narrows who can read real
 * collections: `canReadPayments()` would revoke the money books from six of the eight backend roles the moment
 * it deployed, and that is a change with a blast radius, not a tidy-up during a verification pass.
 *
 * The ratchet is the point. A fifth dead helper fails this guard. Wiring one of these into its rule, or
 * deleting it, SHRINKS this set -- and the guard fails until the entry is removed, so the list can only
 * ever get shorter. Do not add a name here to get a build green.
 */
const KNOWN_DEAD_HELPERS = new Map([
  // `isPrivatePhotoPath` is gone: it was deleted rather than wired, because the collections whose paths it
  // validated are `allow write: if false` -- the Admin SDK writes them and bypasses these rules, so a path
  // predicate here could never run. The real check is in `submitGuarantorVerification` (server) and in
  // storage.rules (object keys). Deleting it is recorded in SEC_010_CAPABILITY_MAPPING.md.
]);

/**
 * ...and the two role helpers that remain. Both are wired now (`canReadPayments()` on the money books,
 * `canReadAccounts()` on `users`/`consents`); the only dead helper left is `hasMalformedRoles()`, which is
 * a UI predicate rather than a rule gate.
 */
const STILL_UNWIRED_IN_RULES = new Map([
  // EMPTY, and it should stay that way. `hasMalformedRoles()` was the last one; it is now wired into the
  // `platform_config` write, which is the highest-privilege statement a client can reach and the one place
  // where "legacy token" and "corrupt token" must give different answers. Every rules helper is now called
  // by at least one rule, so this ratchet has nothing left to pin and any future entry is a new defect.
]);

/** Strip comments so a helper NAMED in prose does not count as a call site. */
function withoutComments(text) {
  return text.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/\/\/[^\n]*/g, " ");
}

function helpers(text) {
  const code = withoutComments(text);
  const found = [];
  const declaration = /function\s+([a-zA-Z_][\w]*)\s*\(/g;
  let match;
  while ((match = declaration.exec(code)) !== null) {
    const name = match[1];
    const braceStart = code.indexOf("{", match.index);
    let depth = 0;
    let end = -1;
    for (let i = braceStart; i < code.length; i += 1) {
      if (code[i] === "{") depth += 1;
      else if (code[i] === "}") {
        depth -= 1;
        if (depth === 0) {
          end = i;
          break;
        }
      }
    }
    found.push({ name, end });
  }
  return { code, found };
}

const problems = [];
let checked = 0;
let stillDead = 0;

for (const file of FILES) {
  const text = readFileSync(join(ROOT, file), "utf8");
  const { code, found } = helpers(text);

  for (const { name, end } of found) {
    checked += 1;
    // Every occurrence of `name(` AFTER this helper's body. Recursion inside its own body does not count,
    // and neither does the declaration itself.
    const after = code.slice(end + 1);
    const callPattern = new RegExp(`\\b${name}\\s*\\(`, "g");
    const calls = [...after.matchAll(callPattern)].length;
    // A helper nested inside another helper's body is called from within it; count occurrences before the
    // closing brace too by scanning the WHOLE file and subtracting the declaration.
    const everywhere = [...code.matchAll(callPattern)].length - 1; // minus its own declaration
    const dead = calls === 0 && everywhere === 0;
    const key = `${file}:${name}`;
    const known = KNOWN_DEAD_HELPERS.has(key) || STILL_UNWIRED_IN_RULES.has(key);
    if (dead && !known) {
      problems.push(`${file}: \`${name}()\` is defined but never called -- it enforces nothing`);
    }
    if (!dead && known) {
      problems.push(
        `${file}: \`${name}()\` is now CALLED, but it is still listed as known-dead in this script. ` +
          `Remove the entry from KNOWN_DEAD_HELPERS: the ratchet only turns one way.`
      );
    }
    if (dead && known) stillDead += 1;
  }
}

if (problems.length > 0) {
  console.error("check_rules_helpers_called: FAILED");
  for (const problem of problems) console.error(`  - ${problem}`);
  console.error(
    "\nA rules helper nobody calls is a control that exists only in the reader's imagination: it compiles,\n" +
      "it is documented, and it changes no outcome. Either wire it into the rule that needs it, or delete it\n" +
      "and say in the note why the behaviour is not needed. Do not leave it looking like enforcement."
  );
  process.exit(1);
}

console.log(
  `check_rules_helpers_called: OK (${checked} rules helper(s) across ${FILES.length} file(s); ` +
    `${stillDead} known-dead and pinned, ${checked - stillDead} called by a rule)`
);
if (stillDead > 0) {
  console.log(
    `  KNOWN DEAD (pinned, see docs/security/SEC_010_RULES_VERIFICATION.md §6): ` +
      [...KNOWN_DEAD_HELPERS.keys(), ...STILL_UNWIRED_IN_RULES.keys()].join(", ")
  );
}
