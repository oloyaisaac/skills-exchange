/**
 * TEMPORARY diagnostic (do not merge). Isolates the expression that raises the rules EVALUATION
 * ERROR reported at L1276:24 on `jobs` update.
 *
 * The previous version of this file was useless and I am recording why: it performed operations that
 * SHOULD be denied. "permission-denied" is returned both when a rule evaluates to false AND when it
 * throws, so the two cases could not tell a correct denial from a broken rule -- the diagnostic
 * reported "denied" for both and proved nothing.
 *
 * A rule error is only visible when the operation should SUCCEED. So each case below performs an
 * update the rules permit, on a document shaped to exercise one candidate term. If the update is
 * refused, that term is erroring.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { doc, setDoc } from "firebase/firestore";

const here = dirname(fileURLToPath(import.meta.url));
const PROJECT = "demo-skills-exchange";
const OWNER = "owner_uid";
let env;

test.before(async () => {
  env = await initializeTestEnvironment({
    projectId: PROJECT,
    firestore: { host: "127.0.0.1", port: 8080, rules: readFileSync(join(here, "..", "firestore.rules"), "utf8") },
  });
});
test.after(async () => { await env?.cleanup(); });

const seed = (id, data) =>
  env.withSecurityRulesDisabled(async (ctx) => setDoc(doc(ctx.firestore(), "jobs", id), data));

/**
 * A QUOTED job with no `activeCollectionId` and no `escrowLockedByTransactionId`.
 * The owner changing `title` is a benign edit that must be ALLOWED by the final "same status"
 * case... except that case requires a status in the list and specific field sets. So instead this
 * exercises the guarded prefix: postedByUid unchanged, no server-owned field touched, and the
 * `resource.data.get('activeCollectionId','') == ''` branch taken (true) -- which is where the
 * bare `resource.data.activeCollectionId` on the OTHER side of that || would NOT be evaluated.
 */
const quotedBare = { postedByUid: OWNER, status: "QUOTED", budget: 50000,
                     grandTotal: 55000, platformFee: 5000, laborTotal: 50000, materialsSubtotal: 0 };

test("DIAG owner advances QUOTED -> ACCEPTED_FUNDED on a job with no collection fields", async () => {
  await seed("job_diag_a", quotedBare);
  const db = env.authenticatedContext(OWNER).firestore();
  try {
    await setDoc(doc(db, "jobs", "job_diag_a"), { ...quotedBare, status: "ACCEPTED_FUNDED" }, { merge: true });
    console.log("DIAG[a] RESULT: SUCCEEDED");
  } catch (e) {
    console.log("DIAG[a] RESULT: " + e.code);
  }
});

test("DIAG owner advances QUOTED -> ACCEPTED_FUNDED with activeCollectionId absent but escrow set", async () => {
  await seed("job_diag_b", { ...quotedBare, escrowStatus: "QUOTE_PENDING" });
  const db = env.authenticatedContext(OWNER).firestore();
  try {
    await setDoc(doc(db, "jobs", "job_diag_b"), { ...quotedBare, escrowStatus: "QUOTE_PENDING", status: "ACCEPTED_FUNDED" }, { merge: true });
    console.log("DIAG[b] RESULT: SUCCEEDED");
  } catch (e) {
    console.log("DIAG[b] RESULT: " + e.code);
  }
});

test("DIAG publish the log (intentional failure)", () => {
  assert.fail("INTENTIONAL: publish the rules log so the DIAG results can be read");
});
