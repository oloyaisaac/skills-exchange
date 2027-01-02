/**
 * The refund status callables are PARTY-SCOPED, and that distinction has to be tested, not just
 * recorded in a guard.
 *
 * `getRefundStatus` and `readRefundStatus` admit an administrator OR the resident who requested the
 * refund OR the job's owner. They are deliberately NOT capability-gated: gating them would be the
 * obvious response to seeing "an admin callable on the flat claim" in a report, and it would lock a
 * resident out of checking whether their money came back.
 *
 * The emulator suite (`test/handlers.emulator.mjs`) proves the job-owner path. These tests run in the
 * fast callable suite and exist for the two things a shape-based guard cannot see:
 *
 *   - a resident can read the status of a refund they requested, and a stranger cannot;
 *   - a caller who is not signed in is told so, rather than getting a permission refusal that reads
 *     as "you are the wrong person" when the real answer is "you are nobody yet".
 */
import test from "node:test";
import assert from "node:assert/strict";

import { FakeFirestore, loadBackendWithFakeFirestore, errorCodeAndDetails } from "../support/fakeFirestore.mjs";

const REQUESTER = { auth: { uid: "resident_1", token: { uid: "resident_1" } } };
const STRANGER = { auth: { uid: "resident_2", token: { uid: "resident_2" } } };
const OWNER = { auth: { uid: "owner_1", token: { uid: "owner_1" } } };
const MFA = { firebase: { sign_in_second_factor: "phone" } };
const ADMIN = { auth: { uid: "admin_1", token: { admin: true, uid: "admin_1", ...MFA } } };
const ADMIN_NO_MFA = { auth: { uid: "admin_no_mfa", token: { admin: true, uid: "admin_no_mfa" } } };

function seeded(requestedBy = "resident_1") {
  return {
    refunds: {
      refund_1: {
        requestedBy,
        jobId: "job_1",
        status: "PENDING",
        amount: 25000,
        currency: "UGX",
      },
    },
    jobs: { job_1: { postedByUid: "owner_1", status: "COMPLETED" } },
  };
}

function withBackend(requestedBy) {
  const fake = new FakeFirestore(seeded(requestedBy));
  return { fake, load: () => loadBackendWithFakeFirestore(fake) };
}

test("the resident who requested a refund can read its status", async () => {
  // The path a naive "gate every admin-capable callable" change would break.
  const { load } = withBackend();
  const { lib } = await load();
  for (const name of ["getRefundStatus", "readRefundStatus"]) {
    const result = await lib[name].run({ refundRef: "refund_1" }, REQUESTER);
    assert.equal(result.refundRef, "refund_1", `${name} must answer the requester`);
    assert.equal(result.amount, 25000);
  }
});

test("the job's owner can read the status of a refund on their own job", async () => {
  const { load } = withBackend();
  const { lib } = await load();
  for (const name of ["getRefundStatus", "readRefundStatus"]) {
    const result = await lib[name].run({ refundRef: "refund_1" }, OWNER);
    assert.equal(result.refundRef, "refund_1", `${name} must answer the job owner`);
  }
});

test("an MFA-verified administrator can read any refund, while other callers cannot", async () => {
  const { load } = withBackend();
  const { lib } = await load();
  for (const name of ["getRefundStatus", "readRefundStatus"]) {
    const asAdmin = await lib[name].run({ refundRef: "refund_1" }, ADMIN);
    assert.equal(asAdmin.refundRef, "refund_1", `${name} must answer an MFA-verified administrator`);

    for (const [caller, label] of [[ADMIN_NO_MFA, "an administrator without MFA"], [STRANGER, "a stranger"]]) {
      try {
        await lib[name].run({ refundRef: "refund_1" }, caller);
        assert.fail(`${name} answered ${label}`);
      } catch (error) {
        assert.equal(errorCodeAndDetails(error).code, "permission-denied", `${name} must refuse ${label}`);
      }
    }
  }
});

test("nobody signed in is refused as unauthenticated, not as the wrong person", async () => {
  // `permission-denied` here would tell an unauthenticated caller they are not the requester, which is
  // a worse answer than "sign in".
  const { load } = withBackend();
  const { lib } = await load();
  for (const name of ["getRefundStatus", "readRefundStatus"]) {
    try {
      await lib[name].run({ refundRef: "refund_1" }, {});
      assert.fail(`${name} answered an unauthenticated caller`);
    } catch (error) {
      assert.equal(errorCodeAndDetails(error).code, "unauthenticated", `${name} must ask for sign-in`);
    }
  }
});
