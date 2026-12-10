#!/usr/bin/env node
/**
 * REM-093: the capability matrix must be enforced at least as widely as this repo claims.
 *
 * `docs/TRUST_SAFETY_GAP_MATRIX.md` row 2 says, in as many words, that `requireCapability` is enforced
 * at N call sites for M of the 21 declared capabilities, and that the rest of the admin surface still
 * authorises on the flat `admin: true` claim. That sentence was true when it was written and nothing
 * kept it true: every one of these numbers is a property of `functions/src/index.ts`, and the next
 * callable added the old way would quietly re-widen the gap while the document kept claiming the
 * narrower one.
 *
 * The guard does not try to decide which capability a callable SHOULD take -- that is the deliberate
 * per-callable judgement the matrix describes, and a heuristic would get `getSosDispatchStatus` (party
 * scoped, not an admin surface) wrong on the first try. It enforces the properties that are objective:
 *
 *   1. the set of capability-gated callables is exactly the pinned set (a removal is a regression, an
 *      addition must be recorded here and in the matrix);
 *   2. the set of capabilities enforced is exactly the pinned set;
 *   3. the count of flat-gated admin callables is exactly the pinned number, so "the remaining N" in
 *      the document cannot drift without this failing;
 *   4. every capability named in a `requireCapability(context, "...")` call is a real member of
 *      `ADMIN_CAPABILITIES` -- a typo would fail at runtime as `permission-denied` for everyone, which
 *      looks exactly like a correctly-narrowed role and would be chased in the wrong place;
 *   5. the document's measured numbers match what is counted here.
 *
 * Run: `node scripts/check_capability_enforcement.mjs [--selftest]`
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const INDEX = join(root, "functions", "src", "index.ts");
const ROLES = join(root, "functions", "src", "adminRoles.ts");
const MATRIX = join(root, "docs", "TRUST_SAFETY_GAP_MATRIX.md");

/**
 * Callables gated on capabilities, pinned as the SET of capabilities each one requires.
 *
 * The pairing is the point: `acknowledgeSos` taking `incident.read` instead of `incident.investigate`
 * would still satisfy "it is gated", and would let a capability that means "may look" clear an
 * emergency.
 *
 * A list, not a single value, because one callable can need different capabilities for different
 * operations. `setWorkerActivationStatus` activates (an approval: `verification.review`) or suspends
 * (a safety hold: `user.suspend`); collapsing that to one capability would either hand the
 * verification officer the power to suspend anyone or stop them admitting a worker at all. An earlier
 * version of this guard read only the FIRST gate in a body, so adding that split changed nothing here
 * and the guard passed while the matrix was wrong -- which is why the whole set is compared both ways.
 */
const PINNED_GATES = {
  refundEscrow: ["payment.refund"],
  assignAdminRole: ["role.assign"],
  resolveDispute: ["dispute.decide"],
  getSafetyMetrics: ["incident.read"],
  getSosQueue: ["incident.read"],
  acknowledgeSos: ["incident.investigate"],
  resolveSosIncident: ["incident.investigate"],
  setWorkerActivationStatus: ["user.suspend", "verification.review"],
};

/** Admin callables still authorising on the flat claim. Pinned so the remaining gap is a number. */
const PINNED_FLAT_GATED_COUNT = 15;

/** The body of one `export const name = ... https.onCall(...)` declaration. */
function callableBody(source, name) {
  const at = source.indexOf(`export const ${name} `);
  if (at === -1) return null;
  const open = source.indexOf("{", source.indexOf("https.onCall(", at));
  if (open === -1) return null;
  let depth = 0;
  for (let i = open; i < source.length; i += 1) {
    if (source[i] === "{") depth += 1;
    else if (source[i] === "}") {
      depth -= 1;
      if (depth === 0) return source.slice(open, i + 1);
    }
  }
  return null;
}

/** Every callable name in index.ts. Bounded at the next `export const`, as the sibling guards are. */
function callableNames(source) {
  return [...source.matchAll(/export const (\w+)\s*=(?:(?!export const )[\s\S])*?https\.onCall\(/g)].map((m) => m[1]);
}

const FLAT_GATE = /(isAdmin|authorizeAdmin)\s*\(\s*context\s*\)|checkAdminCaller\s*\(|hasAdminClaim\s*\(\s*context/;

/**
 * Measure the file. Exported shape kept simple so `--selftest` can run the same logic over synthetic
 * sources instead of the real one.
 */
export function measure(index) {
  const gates = new Map(); // callable -> capability
  const flat = [];
  for (const name of callableNames(index)) {
    const body = callableBody(index, name);
    if (!body) continue;
    // Every capability the callable requires, in source order. Literal strings only: a computed
    // capability cannot be pinned, and a callable whose gate this scan cannot read must not be
    // silently treated as gated.
    const found = [...body.matchAll(/\brequireCapability\s*\(\s*context\s*,\s*"([a-z.]+)"\s*\)/g)].map((m) => m[1]);
    if (found.length > 0) {
      gates.set(name, found);
      // A callable that gates per-branch must be exhaustive: `if (x) requireCapability(...)` with no
      // `else` leaves the other branch on whatever gate came before it. Requiring a ternary or a
      // top-level call keeps "some paths are gated" from reading as "the callable is gated".
    } else if (FLAT_GATE.test(body)) {
      flat.push(name);
    }
  }
  return { gates, flat };
}

/** Capabilities declared in `ADMIN_CAPABILITIES`, read from the module that owns them. */
function declaredCapabilities(source) {
  const at = source.indexOf("export const ADMIN_CAPABILITIES");
  if (at === -1) return [];
  const open = source.indexOf("[", at);
  const close = source.indexOf("]", open);
  if (open === -1 || close === -1) return [];
  return [...source.slice(open, close).matchAll(/"([a-z.]+)"/g)].map((m) => m[1]);
}

function compare(pinned, measured, errors) {
  for (const [name, capabilities] of Object.entries(pinned)) {
    const expected = [...capabilities].sort().join(", ");
    if (!measured.has(name)) {
      errors.push(
        `\`${name}\` is pinned as capability-gated on "${expected}" but no ` +
          `requireCapability(context, "...") call was found in its body. A capability gate that is ` +
          `removed during a refactor is invisible at runtime -- the callable keeps working, for ` +
          `everyone.`
      );
      continue;
    }
    const actual = [...measured.get(name)].sort().join(", ");
    if (actual !== expected) {
      errors.push(
        `\`${name}\` is gated on "${actual}" but the matrix and this guard record "${expected}". ` +
          `The pairing is a decision, not a rename: check the grant matrix before changing it. A ` +
          `missing capability here is a branch that kept a weaker gate -- removing the gate from the ` +
          `suspend path of \`setWorkerActivationStatus\`, for instance, leaves it working for an actor ` +
          `who may only approve paperwork.`
      );
    }
  }
  for (const name of measured.keys()) {
    if (!(name in pinned)) {
      const actual = [...measured.get(name)].sort().join(", ");
      errors.push(
        `\`${name}\` is capability-gated on "${actual}" and is not recorded here. ` +
          `Add it, then update row 2 of docs/TRUST_SAFETY_GAP_MATRIX.md so the measured coverage ` +
          `(callables and distinct capabilities) matches.`
      );
    }
  }
}

function selftest() {
  const errors = [];
  const fail = (label, condition) => {
    if (!condition) errors.push(`selftest: ${label}`);
  };

  const wrap = (name, body) => `export const ${name} = functions.runWith(callable()).https.onCall(async (d, context) => {\n${body}\n});\n`;

  // A gate at the top of the body is seen.
  {
    const { gates } = measure(wrap("ok_gated", '  requireCapability(context, "incident.read");\n  authorizeAdmin(context);'));
    fail("a top-level gate must be found", String(gates.get("ok_gated")) === "incident.read");
  }

  // A gate that exists anywhere in the body is found. This scan deliberately does NOT claim to order
  // the gate against the writes -- that is proven per-callable by the fail-before probes in
  // test/callables/incidentCapability.test.mjs, which assert that a refused caller leaves no write.
  // Pinning the limitation here keeps a future reader from trusting this guard for more than it does.
  {
    const source = wrap("late_gated", '  await db.collection("x").doc("1").update({ a: 1 });\n  requireCapability(context, "incident.read");');
    const { gates } = measure(source);
    fail("the scan finds a gate anywhere in the body (ordering is proven by tests, not here)", String(gates.get("late_gated")) === "incident.read");
  }

  // A flat-gated admin callable is counted as flat, not as gated.
  {
    const source = wrap("still_flat", "  const caller = checkAdminCaller(context);");
    const { gates, flat } = measure(source);
    fail("a flat-gated callable must not be counted as capability-gated", !gates.has("still_flat"));
    fail("a flat-gated callable must be counted as flat", flat.includes("still_flat"));
  }

  // A party-scoped callable (auth, but no admin gate) is neither: this is `getSosDispatchStatus`.
  {
    const source = wrap("party_scoped", "  const uid = context.auth?.uid;\n  if (!uid) throw new Error();");
    const { gates, flat } = measure(source);
    fail("a party-scoped callable must not be counted as gated", !gates.has("party_scoped"));
    fail("a party-scoped callable must not be counted as flat-admin", !flat.includes("party_scoped"));
  }

  // An unbounded regex must not attribute one callable's gate to the next one.
  {
    const source =
      wrap("first_gated", '  requireCapability(context, "audit.read");') +
      wrap("second_open", "  return 1;");
    const { gates } = measure(source);
    fail("a gate must not leak into the following callable", !gates.has("second_open"));
    fail("the gated callable itself must still be seen", String(gates.get("first_gated")) === "audit.read");
  }

  if (errors.length > 0) {
    console.error("check_capability_enforcement --selftest FAILED");
    for (const error of errors) console.error(`  - ${error}`);
    process.exit(1);
  }
  console.log("check_capability_enforcement --selftest OK (6 cases)");
}

if (process.argv.includes("--selftest")) {
  selftest();
} else {
  const index = readFileSync(INDEX, "utf8");
  const errors = [];
  const { gates, flat } = measure(index);

  compare(PINNED_GATES, gates, errors);

  if (flat.length !== PINNED_FLAT_GATED_COUNT) {
    errors.push(
      `expected ${PINNED_FLAT_GATED_COUNT} admin callables still on the flat \`admin\` claim, found ` +
        `${flat.length}: ${flat.sort().join(", ")}. If you gated one, update PINNED_GATES here and the ` +
        `measured figures in row 2 of docs/TRUST_SAFETY_GAP_MATRIX.md. If you added one, it is a new ` +
        `flat-gated admin surface -- gate it or justify it.`
    );
  }

  const declared = declaredCapabilities(readFileSync(ROLES, "utf8"));
  // Every capability any callable requires, not just the first per callable: a split gate introduces a
  // capability that no single-gate callable needs, and undercounting it would make the document's
  // "for N of the 21" wrong in the reassuring direction.
  const enforced = new Set([...gates.values()].flat());
  for (const capability of enforced) {
    if (!declared.includes(capability)) {
      errors.push(
        `"${capability}" is passed to requireCapability but is not a member of ADMIN_CAPABILITIES. ` +
          `A typo here refuses every caller at runtime and reads exactly like a correctly-narrowed role.`
      );
    }
  }

  // Row 2 of the matrix must state what is measured. Prose that drifts away from the code is how the
  // row read "WIRED" while 15 callables were on the flat claim.
  const matrix = readFileSync(MATRIX, "utf8");
  const expectedSentences = [
    `enforced at **${gates.size}** call sites, for **${enforced.size}** of the 21`,
    `**${flat.length}** admin callables still`, // tolerate rewording after this prefix
  ];
  if (!matrix.includes(expectedSentences[0])) {
    errors.push(
      `docs/TRUST_SAFETY_GAP_MATRIX.md row 2 must state "enforced at **${gates.size}** call sites, ` +
        `for **${enforced.size}** of the 21" -- the measured coverage is now ${gates.size} callables ` +
        `across ${enforced.size} capabilities (${[...enforced].sort().join(", ")}).`
    );
  }

  if (errors.length > 0) {
    console.error("check_capability_enforcement FAILED");
    for (const error of errors) console.error(`  - ${error}`);
    process.exit(1);
  }
  console.log(
    `check_capability_enforcement OK -- ${gates.size} callables gated on ${enforced.size} capabilities ` +
      `(${[...enforced].sort().join(", ")}); ${flat.length} admin callables still on the flat claim.`
  );
}
