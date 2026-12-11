/**
 * TEMPORARY diagnostic (do not merge). Which subexpression of the `jobs` update rule raises a RULE
 * EVALUATION ERROR rather than returning false, on a job document that lacks optional fields?
 *
 * Why this matters: an erroring rule denies, so every "assertFails" assertion guarding the deny
 * still passes -- the defect is invisible to the suite but shows in the emulator log as
 * "evaluation error at L1276". An operator hitting it cannot distinguish "you may not" from
 * "this rule is broken", and a future edit that moves the erroring term could turn a deny into a
 * permanent lockout.
 */
import test from "node:test";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { doc, setDoc } from "firebase/firestore";

const here = dirname(fileURLToPath(import.meta.url));
const PROJECT = "demo-skills-exchange";
let env;

test.before(async () => {
  env = await initializeTestEnvironment({
    projectId: PROJECT,
    firestore: { host: "127.0.0.1", port: 8080, rules: readFileSync(join(here, "..", "firestore.rules"), "utf8") },
  });
});
test.after(async () => { await env?.cleanup(); });

// The shape that matters: a REQUESTED job with NO escrowStatus, NO activeCollectionId, NO
// assignedProviderUid. `jobMoneyPinned()` reads resource.data.escrowStatus and
// `escrowTransitionAllowed()` reads resource.data.assignedProviderUid as bare property accesses.
const minimal = { postedByUid: "owner_uid", status: "REQUESTED", budget: 50000 };

import assert from "node:assert/strict";

test("DIAG minimal REQUESTED job: owner edits an unrelated field", async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), "jobs", "job_diag_min"), minimal);
  });
  const db = env.authenticatedContext("owner_uid").firestore();
  try {
    await setDoc(doc(db, "jobs", "job_diag_min"), { ...minimal, title: "edited" }, { merge: true });
    console.log("DIAG[minimal] RESULT: SUCCEEDED");
  } catch (e) {
    console.log("DIAG[minimal] RESULT: " + e.code);
  }
});

test("DIAG fully-populated job: owner edits an unrelated field", async () => {
  const full = { ...minimal, escrowStatus: "QUOTE_PENDING", activeCollectionId: "col_1",
                 assignedProviderUid: "worker_uid", assignedProviderId: "worker_uid",
                 grandTotal: 55000, platformFee: 5000, laborTotal: 50000, materialsSubtotal: 0 };
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), "jobs", "job_diag_full"), full);
  });
  const db = env.authenticatedContext("owner_uid").firestore();
  try {
    await setDoc(doc(db, "jobs", "job_diag_full"), { ...full, title: "edited" }, { merge: true });
    console.log("DIAG[full] RESULT: SUCCEEDED");
  } catch (e) {
    console.log("DIAG[full] RESULT: " + e.code);
  }
});

// Fail on purpose so the workflow's "Publish the rules log on failure" step runs and the
// DIAG lines above land in the ci-logs-rules branch, which is readable from the sandbox.
test("DIAG publish the log (intentional failure)", () => {
  assert.fail("INTENTIONAL: publish the rules log so the DIAG results can be read");
});
