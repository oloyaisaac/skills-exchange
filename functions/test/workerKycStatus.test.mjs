import test from "node:test";
import assert from "node:assert/strict";
import { workerKycIsApproved, workerKycStatus } from "../lib/matching/kycStatus.js";

test("A1: canonical status is the current KYC decision", () => {
  assert.equal(workerKycStatus({ status: "APPROVED", kycStatus: "SUBMITTED" }), "APPROVED");
  assert.equal(workerKycIsApproved({ status: "APPROVED", kycStatus: "SUBMITTED" }), true);
});

test("A1: stale legacy approval cannot override a newer canonical rejection", () => {
  for (const status of ["REJECTED", "CHANGES_REQUIRED", "PENDING_REVIEW", ""]) {
    const record = { status, kycStatus: "APPROVED" };
    assert.equal(workerKycStatus(record), status);
    assert.equal(workerKycIsApproved(record), false);
  }
});

test("A1: legacy KYC spelling is a fallback only when canonical status is absent", () => {
  assert.equal(workerKycStatus({ kycStatus: "APPROVED" }), "APPROVED");
  assert.equal(workerKycIsApproved({ kycStatus: "APPROVED" }), true);
  assert.equal(workerKycIsApproved({ kycStatus: "SUBMITTED" }), false);
});

test("A1: missing or malformed KYC evidence fails closed", () => {
  for (const record of [null, undefined, {}, { status: null, kycStatus: "APPROVED" }, { status: 1 }]) {
    assert.equal(workerKycStatus(record), "");
    assert.equal(workerKycIsApproved(record), false);
  }
});

test("A1: status vocabulary is exact; padding and case folding never create approval", () => {
  for (const record of [
    { status: " APPROVED ", kycStatus: "APPROVED" },
    { status: "approved", kycStatus: "APPROVED" },
    { kycStatus: " APPROVED " },
    { kycStatus: "approved" },
  ]) {
    assert.notEqual(workerKycStatus(record), "APPROVED");
    assert.equal(workerKycIsApproved(record), false);
  }
});
