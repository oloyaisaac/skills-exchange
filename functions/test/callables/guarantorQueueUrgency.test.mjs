/**
 * R15c regression: the admin verification queue must actually return the MOST URGENT submission.
 *
 * The original defect (still described at `src/index.ts:2416`) is that the `guarantor_submissions` read
 * was UNORDERED while the KYC read beside it was ordered:
 *
 *     db.collection("guarantor_submissions")
 *       .where("status", "in", GUARANTOR_REVIEWABLE_STATUSES)
 *       .limit(limit)                      // <- no orderBy
 *
 * `limit` was therefore applied to an arbitrary subset. With more outstanding submissions than `limit`,
 * the rows the page returned were whichever ones Firestore happened to hand back -- so the oldest, most
 * overdue submission could be missing from a queue whose entire purpose is to surface it. `buildQueueRows`
 * sorts afterwards, and sorting cannot recover a row that was never read.
 *
 * These tests drive the REAL compiled callable (`lib/index.js` -> `getPendingVerificationQueue`), so the
 * thing under test is the production query plus the projection and sort that follow it.
 */
import test from "node:test";
import assert from "node:assert/strict";

import { FakeFirestore, loadBackendWithFakeFirestore } from "../support/fakeFirestore.mjs";

const HOUR = 60 * 60 * 1000;
const ADMIN = { auth: { uid: "admin_1", token: { admin: true, firebase: { sign_in_second_factor: "phone" } } } };

function submissionRow(submittedAt, status = "PENDING_REVIEW") {
  return {
    status,
    submittedAt,
    workerId: "worker",
    guarantorIds: ["g1", "g2"],
    guarantorCount: 2,
    consentConfirmed: true,
  };
}

async function queue(fake, data = {}) {
  const { lib } = await loadBackendWithFakeFirestore(fake);
  return lib.getPendingVerificationQueue.run(data, ADMIN);
}

test("the oldest outstanding submission is returned even when newer ones crowd the queue", async () => {
  // 60 outstanding submissions. The most urgent is the OLDEST (submitted 60 hours ago); the rest are
  // newer. With `limit: 10`, an unordered read can return any 10 -- this pins that it returns the
  // ten oldest, and that the oldest is first.
  const now = Date.now();
  const fake = new FakeFirestore();

  const rows = {};
  rows["worker_urgent"] = submissionRow(now - 60 * HOUR);
  for (let index = 0; index < 59; index += 1) {
    rows[`worker_${String(index).padStart(3, "0")}`] = submissionRow(now - index * HOUR);
  }
  fake.seedCollection("guarantor_submissions", rows);
  fake.seedCollection("worker_kyc", {});
  fake.seedCollection("users", {});

  const result = (await queue(fake, { limit: 10 })).applications;
  const ids = result.map((row) => row.userId);

  assert.equal(ids.length, 10, "the requested page size is respected");
  assert.equal(ids[0], "worker_urgent", `the most urgent submission must be first; got ${ids.join(",")}`);
  assert.equal(result[0].guarantorStatus, "PENDING_REVIEW",
    "the urgent row status already identifies the outstanding guarantor review");
  assert.equal(Object.hasOwn(result[0], "guarantorsAwaitingReview"), false,
    "do not duplicate the per-row status as an unused boolean disclosure");

  // And the page is the ten OLDEST, in order. The crowd runs from worker_000 (newest, 0h) down to
  // worker_058 (oldest of the crowd, 58h), so after the urgent row the order counts DOWN from 058.
  const expected = [
    "worker_urgent",
    ...Array.from({ length: 9 }, (_, i) => `worker_${String(58 - i).padStart(3, "0")}`),
  ];
  assert.deepEqual(ids, expected);
});

test("the submissions read is ordered by submittedAt ascending on the server", async () => {
  // Pins the mechanism rather than only the outcome, so a future rewrite cannot satisfy the property
  // above by accident (for example by reading everything and sorting in memory, which would reinstate
  // an unbounded read).
  const now = Date.now();
  const fake = new FakeFirestore();
  fake.seedCollection("guarantor_submissions", { worker_a: submissionRow(now - HOUR) });
  fake.seedCollection("worker_kyc", {});
  await queue(fake, { limit: 10 });

  const read = fake.reads.find((entry) => entry.collection === "guarantor_submissions");
  assert.ok(read, "the queue must read guarantor_submissions");

  assert.deepEqual(
    read.order ?? [],
    [{ field: "submittedAt", direction: "asc" }],
    "the submissions read must be ordered oldest-first BY THE SERVER, so the limit keeps the urgent rows"
  );
  assert.equal(read.limit, 10, "the limit must be the page size, applied by the server");
});

test("the most urgent submission is still found when it sits past a full page of newer rows", async () => {
  // The exact production failure: urgency is inverse to recency. 150 newer submissions are written
  // first; the single overdue one is written LAST, i.e. beyond any prefix a truncated read would take.
  const now = Date.now();
  const fake = new FakeFirestore();
  const rows = {};
  for (let index = 0; index < 150; index += 1) {
    rows[`worker_new_${String(index).padStart(3, "0")}`] = submissionRow(now - index * 60_000);
  }
  rows["worker_overdue"] = submissionRow(now - 96 * HOUR, "UNDER_REVIEW");
  fake.seedCollection("guarantor_submissions", rows);
  fake.seedCollection("worker_kyc", {});

  const result = (await queue(fake, { limit: 5 })).applications;
  assert.equal(result.length, 5);
  assert.equal(
    result[0].userId,
    "worker_overdue",
    `a 96-hour-old review is the most urgent and must lead the queue; got ${result.map((r) => r.userId).join(",")}`
  );
});

test("a page larger than the queue returns every outstanding submission", async () => {
  const now = Date.now();
  const fake = new FakeFirestore();
  const rows = {};
  for (let index = 0; index < 3; index += 1) {
    rows[`worker_${index}`] = submissionRow(now - index * HOUR);
  }
  fake.seedCollection("guarantor_submissions", rows);
  fake.seedCollection("worker_kyc", {});

  const result = (await queue(fake, { limit: 100 })).applications;
  assert.equal(result.length, 3, "no submission is dropped when the page is big enough");
});

test("submissions that are no longer reviewable are excluded", async () => {
  const now = Date.now();
  const fake = new FakeFirestore();
  fake.seedCollection("guarantor_submissions", {
    worker_pending: submissionRow(now - 2 * HOUR),
    worker_approved: submissionRow(now - 50 * HOUR, "APPROVED"),
    worker_rejected: submissionRow(now - 40 * HOUR, "REJECTED"),
  });
  fake.seedCollection("worker_kyc", {});

  const result = (await queue(fake, { limit: 100 })).applications;
  assert.deepEqual(
    result.map((row) => row.userId),
    ["worker_pending"],
    "only PENDING_REVIEW and UNDER_REVIEW belong in the queue"
  );
});

test("the limit is clamped and a non-admin is refused", async () => {
  const now = Date.now();
  const fake = new FakeFirestore();
  fake.seedCollection("guarantor_submissions", { worker_a: submissionRow(now - HOUR) });
  fake.seedCollection("worker_kyc", {});

  const { lib } = await loadBackendWithFakeFirestore(fake);

  await assert.rejects(
    () => lib.getPendingVerificationQueue.run({ limit: 10 }, { auth: { uid: "nobody", token: {} } }),
    (error) => {
      assert.equal(error.code, "permission-denied");
      return true;
    }
  );

  // limit: 5000 is clamped to 100 rather than raising or reading the whole collection.
  const clamped = await queue(fake, { limit: 5000 });
  const read = fake.reads.filter((entry) => entry.collection === "guarantor_submissions").pop();
  assert.equal(read.limit, 100);
  assert.equal(clamped.applications.length, 1);
});
