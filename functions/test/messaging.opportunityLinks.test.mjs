import assert from "node:assert/strict";
import test from "node:test";

import {
  REFERENCE_LENGTH,
  buildIssuedReference,
  buildReference,
  checkIssuedReference,
  checkReference,
  isWellFormedReference,
  referenceDay,
} from "../lib/messaging/opportunityLinks.js";

/**
 * The defect these tests exist for: a link that could be *verified* but never *resolved*.
 *
 * A reference is `base64url(HMAC(secret, jobId:uid:day))[:16]` — one-way by construction. The SMS
 * carries the reference and nothing else, because putting a job id in the URL leaks the posting. So the
 * original resolver, which took `(reference, jobId)` from the caller, could only ever have worked for a
 * caller that already knew the job id — and the only real caller is a worker tapping a link.
 *
 * Found by opening the link rather than by reading the code that built it, which is why there is now a
 * test that walks the whole path: issue, store, look up, verify.
 */

const SECRET = "s".repeat(32);
const DAY = "2026-11-24";

// ---------------------------------------------------------------------------------------------
// The primitive
// ---------------------------------------------------------------------------------------------

test("a reference is reproducible from the pair and the day", () => {
  const a = buildReference(SECRET, "job_1", "uid_1", DAY);
  const b = buildReference(SECRET, "job_1", "uid_1", DAY);
  assert.equal(a, b);
  assert.equal(a.length, REFERENCE_LENGTH);
});

test("different pairs and different days give different references", () => {
  const base = buildReference(SECRET, "job_1", "uid_1", DAY);
  assert.notEqual(base, buildReference(SECRET, "job_2", "uid_1", DAY));
  assert.notEqual(base, buildReference(SECRET, "job_1", "uid_2", DAY));
  assert.notEqual(base, buildReference(SECRET, "job_1", "uid_1", "2026-11-25"));
  assert.notEqual(base, buildReference("t".repeat(32), "job_1", "uid_1", DAY), "the secret must matter");
});

test("the reference reveals neither party", () => {
  const ref = buildReference(SECRET, "job_secret_42", "uid_private_7", DAY);
  assert.ok(!ref.includes("job"));
  assert.ok(!ref.includes("uid"));
  assert.match(ref, /^[A-Za-z0-9_-]+$/);
});

// ---------------------------------------------------------------------------------------------
// Resolution through the index — the path a real link takes
// ---------------------------------------------------------------------------------------------

test("an issued link resolves without the caller knowing the job id", () => {
  // This is the whole path: the sender indexes what it issued, and the resolver starts from the
  // reference alone. The old resolver began from a job id it was handed, which the link never carried.
  const now = Date.parse("2026-11-24T10:00:00Z");
  const reference = buildReference(SECRET, "job_42", "uid_7", referenceDay(now));
  const issued = buildIssuedReference({
    reference,
    jobId: "job_42",
    uid: "uid_7",
    day: referenceDay(now),
    now,
  });

  const check = checkIssuedReference({ secret: SECRET, reference, issued });
  assert.equal(check.ok, true, "a reference the platform issued must resolve");
  assert.equal(issued.jobId, "job_42");
  assert.equal(issued.uid, "uid_7");
});

test("a reference with no index row is refused", () => {
  const reference = buildReference(SECRET, "job_42", "uid_7", DAY);
  assert.equal(checkIssuedReference({ secret: SECRET, reference, issued: null }).ok, false);
  assert.equal(checkIssuedReference({ secret: SECRET, reference, issued: undefined }).ok, false);
});

test("a hand-written index row cannot mint access", () => {
  // THE SECOND GATE. The index says what a reference was issued for; the HMAC proves the index is ours.
  // Without this check, anything that could write a row -- a compromised rule, a bad migration -- could
  // create a working link for any job.
  const forged = buildIssuedReference({
    reference: "AAAAAAAAAAAAAAAA",
    jobId: "someone_elses_job",
    uid: "attacker_uid",
    day: DAY,
    now: Date.parse("2026-11-24T10:00:00Z"),
  });
  const check = checkIssuedReference({ secret: SECRET, reference: "AAAAAAAAAAAAAAAA", issued: forged });
  assert.equal(check.ok, false, "a row whose HMAC does not reproduce must be refused");
});

test("a row pointing at the wrong job does not verify", () => {
  const reference = buildReference(SECRET, "job_real", "uid_7", DAY);
  const tampered = buildIssuedReference({
    reference,
    jobId: "job_someone_else",
    uid: "uid_7",
    day: DAY,
    now: 1,
  });
  assert.equal(checkIssuedReference({ secret: SECRET, reference, issued: tampered }).ok, false);
});

test("a row for the wrong worker does not verify", () => {
  const reference = buildReference(SECRET, "job_42", "uid_owner", DAY);
  const tampered = buildIssuedReference({
    reference,
    jobId: "job_42",
    uid: "uid_someone_else",
    day: DAY,
    now: 1,
  });
  assert.equal(checkIssuedReference({ secret: SECRET, reference, issued: tampered }).ok, false);
});

test("the row's own reference field must match what was asked for", () => {
  const reference = buildReference(SECRET, "job_42", "uid_7", DAY);
  const other = buildReference(SECRET, "job_99", "uid_7", DAY);
  const issued = buildIssuedReference({ reference: other, jobId: "job_99", uid: "uid_7", day: DAY, now: 1 });
  assert.equal(
    checkIssuedReference({ secret: SECRET, reference, issued }).ok,
    false,
    "a mismatched row must not resolve a different reference"
  );
});

test("a malformed reference is rejected before any lookup", () => {
  for (const bad of ["", "short", "x".repeat(32), "has space here!!", "../../etc/passwd", null, 42]) {
    assert.equal(checkIssuedReference({ secret: SECRET, reference: bad, issued: null }).ok, false, String(bad));
    assert.equal(isWellFormedReference(bad), false, String(bad));
  }
});

test("an empty secret fails closed even with a valid row", () => {
  const reference = buildReference(SECRET, "job_42", "uid_7", DAY);
  const issued = buildIssuedReference({ reference, jobId: "job_42", uid: "uid_7", day: DAY, now: 1 });
  for (const secret of ["", undefined]) {
    assert.equal(
      checkIssuedReference({ secret, reference, issued }).ok,
      false,
      "an unconfigured secret must not mean any reference is fine"
    );
  }
});

test("the index row keeps working a day later, unlike the day-scanned check", () => {
  // A row is written once. Verifying it against today's date would expire every link a second time and
  // would make a 23:59 message unusable at 00:01 -- so the row's stored `day` is what is checked.
  const issuedDay = "2026-11-24";
  const reference = buildReference(SECRET, "job_42", "uid_7", issuedDay);
  const issued = buildIssuedReference({ reference, jobId: "job_42", uid: "uid_7", day: issuedDay, now: 1 });
  assert.equal(checkIssuedReference({ secret: SECRET, reference, issued }).ok, true);
});

// ---------------------------------------------------------------------------------------------
// The legacy pair-check, still used where the pair is known
// ---------------------------------------------------------------------------------------------

test("the pair check still requires the right job and worker", () => {
  const now = Date.parse("2026-11-24T10:00:00Z");
  const reference = buildReference(SECRET, "job_42", "uid_7", referenceDay(now));
  assert.equal(checkReference({ secret: SECRET, reference, jobId: "job_42", uid: "uid_7", now }).ok, true);
  assert.equal(checkReference({ secret: SECRET, reference, jobId: "job_43", uid: "uid_7", now }).ok, false);
  assert.equal(checkReference({ secret: SECRET, reference, jobId: "job_42", uid: "uid_8", now }).ok, false);
});

test("the pair check accepts yesterday so a late-night message still opens", () => {
  const issuedAt = Date.parse("2026-11-24T23:59:00Z");
  const openedAt = Date.parse("2026-11-25T00:01:00Z");
  const reference = buildReference(SECRET, "job_42", "uid_7", referenceDay(issuedAt));
  assert.equal(checkReference({ secret: SECRET, reference, jobId: "job_42", uid: "uid_7", now: openedAt }).ok, true);
});

test("the pair check stops accepting after two days", () => {
  const issuedAt = Date.parse("2026-11-24T10:00:00Z");
  const reference = buildReference(SECRET, "job_42", "uid_7", referenceDay(issuedAt));
  const later = Date.parse("2026-11-26T10:00:00Z");
  assert.equal(checkReference({ secret: SECRET, reference, jobId: "job_42", uid: "uid_7", now: later }).ok, false);
});
