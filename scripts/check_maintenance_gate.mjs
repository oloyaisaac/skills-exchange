#!/usr/bin/env node
// T46/T47: a write gate that no callable calls protects nothing.
//
// `featureFlags.ts` can be perfect and still change no behaviour: a capability is closed only if the
// callable that performs the write asks whether it is open. That is the failure the whole module was
// written to avoid, and it is invisible to the unit tests -- they exercise the decision function, not
// the wiring.
//
// So this guard names the callables that MUST consult the gate and reads `functions/src/index.ts` to
// confirm each one does. It is deliberately a list rather than a heuristic: "every callable that writes"
// cannot be determined statically without a TypeScript parse, and a guard that guesses would either miss
// callables or refuse innocent ones -- both of which get it switched off.
//
// The list is the argument. Adding a callable here means saying "an operator must be able to close this
// during an incident". Removing one means saying the opposite, which is a decision and not a cleanup.
//
// Run: node scripts/check_maintenance_gate.mjs

import { readFileSync } from "node:fs";

const INDEX = "functions/src/index.ts";
const GATE = "requireOperationalCapability";

/**
 * Callables that must consult the operational gate, and the capability each one asks about.
 *
 * Keyed by the exported callable name. The capability is asserted too, because gating a booking write
 * behind `payments.momo_collection` would look like coverage and protect nothing.
 */
export const REQUIRED_GATED_CALLABLES = {
  createMoMoCollection: "payments.momo_collection",
};

/** The source span of one exported callable, from its `export const NAME` to the next top-level export. */
function callableBody(source, name) {
  const start = source.indexOf(`export const ${name} =`);
  if (start === -1) return null;
  const next = source.indexOf("\nexport const ", start + 10);
  return source.slice(start, next === -1 ? source.length : next);
}

export function checkMaintenanceGate(source) {
  const problems = [];

  if (!source.includes("from \"./featureFlags\"")) {
    problems.push("index.ts does not import the feature-flag module, so nothing can be gated");
  }

  for (const [name, capability] of Object.entries(REQUIRED_GATED_CALLABLES)) {
    const body = callableBody(source, name);
    if (body === null) {
      problems.push(`index.ts has no exported callable named ${name}`);
      continue;
    }
    if (!body.includes(`${GATE}(`)) {
      problems.push(
        `${name} never calls ${GATE}(), so an operator cannot close it during an incident. ` +
          `The feature-flag module would decide correctly and nothing would ask it.`
      );
      continue;
    }
    if (!body.includes(`"${capability}"`)) {
      problems.push(
        `${name} calls the gate but does not ask about "${capability}". Gating a booking write behind ` +
          `a payment capability looks like coverage and protects nothing.`
      );
    }
  }

  // The gate must refuse, not merely observe. A gate whose failure path logs and continues is how a
  // "closed" capability stays open -- this pins that the refusal throws.
  const gateStart = source.indexOf(`async function ${GATE}(`);
  if (gateStart === -1) {
    problems.push(`index.ts has no ${GATE}() function to check`);
  } else {
    const gateBody = source.slice(gateStart, source.indexOf("\n}", gateStart));
    if (!gateBody.includes('throw new functions.https.HttpsError("unavailable"')) {
      problems.push(`${GATE}() does not throw on refusal, so a closed capability would proceed anyway`);
    }
  }

  return problems;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const failures = [];
  const check = (ok, message) => { if (!ok) failures.push(message); };

  const source = readFileSync(INDEX, "utf8");
  for (const problem of checkMaintenanceGate(source)) failures.push(`the live tree fails this check: ${problem}`);

  // Selftest 1: the exact defect -- the gate call removed from a required callable.
  check(
    checkMaintenanceGate(source.replace(`await ${GATE}("payments.momo_collection", callerUid);`, "")).length > 0,
    "the guard did not notice a required callable that stopped consulting the gate"
  );

  // Selftest 2: the gate is called but asks the wrong question.
  check(
    checkMaintenanceGate(
      source.replace(`await ${GATE}("payments.momo_collection", callerUid);`, `await ${GATE}("bookings.create", callerUid);`)
    ).length > 0,
    "the guard did not notice a callable gated on the wrong capability"
  );

  // Selftest 3: the module imported but never consulted.
  const unused = source.replace(/await requireOperationalCapability\(/g, "void (");
  check(checkMaintenanceGate(unused).length > 0, "the guard did not notice an imported-but-unused gate");

  // Selftest 4: a gate that observes instead of refusing.
  const soft = source.replace(
    'throw new functions.https.HttpsError("unavailable", refusal, { capability });',
    "console.warn(refusal); return;"
  );
  check(checkMaintenanceGate(soft).length > 0, "the guard did not notice a gate that logs instead of refusing");

  // Selftest 5: a faithful tree passes, so the guard cannot be satisfied only by failing.
  check(checkMaintenanceGate(source).length === 0, "a faithful tree was refused");

  if (failures.length > 0) {
    for (const failure of failures) console.error(`check_maintenance_gate: ${failure}`);
    process.exit(1);
  }
  console.log(
    `check_maintenance_gate: OK (${Object.keys(REQUIRED_GATED_CALLABLES).length} callable(s) consult the ` +
      "operational gate for the capability they actually write; the gate throws rather than logging)"
  );
}
