/**
 * Verifiable opportunity references for SMS deep links.
 *
 * ## The problem
 *
 * An SMS link has to survive being forwarded, screenshot, and read on a borrowed phone. So the URL can
 * carry nothing that identifies the worker or the client: no uid, no phone number, no address. But the
 * app still has to answer "which job is this, and may *this* caller open it?" after it has authenticated.
 *
 * Those two requirements pull in opposite directions, and the resolution is a reference that is
 * **verifiable without being readable**:
 *
 *     ref = base64url(HMAC-SHA256(secret, jobId:uid:day))[:16]
 *
 * The server can cheaply check that a reference it issued names a real (job, worker) pair, but a
 * reference on its own reveals neither. This module is shared by the sender (which builds the link) and
 * the resolver (which checks it), because two implementations of one HMAC is how a link starts being
 * generated with one and rejected by the other.
 *
 * ## Why the reference is day-scoped, and what that bounds
 *
 * The HMAC input includes the UTC day, so a reference is valid for the day it was issued and the day
 * after — a 48-hour window. That is deliberate:
 *
 *   - A job alert is useful for hours, not months. A link that still worked in a year would be a
 *     permanent bearer credential sitting in an SMS inbox.
 *   - Day-scoping means verification is two HMAC computations (today, yesterday), not a lookup table.
 *   - It cannot be extended by the holder: extending it means producing a new HMAC.
 *
 * Checking *yesterday* as well as today is not sloppiness. A message sent at 23:59 and opened at 00:01
 * must still work, and the alternative — stamping the exact timestamp into the link — would make the
 * reference longer for no security gain, because the day boundary already bounds the window.
 *
 * ## Why the HMAC alone is not enough, and what the index is for
 *
 * A verifiable-but-opaque reference cannot be *resolved*. Checking one requires the `(jobId, uid)` that
 * produced it, and the SMS deliberately carries neither — so a link carrying only the reference was
 * unusable: the resolver had nothing to verify against and the endpoint could only ever answer "not
 * found". That was a real defect, found by trying to open the link rather than by reading the code that
 * built it.
 *
 * The fix keeps the URL opaque and adds a server-side index:
 *
 *     opportunity_refs/{reference} -> { jobId, uid, day, createdAt }
 *
 * written at the moment the link is issued. Resolution becomes one read, then a **second, independent**
 * verification that the stored `(jobId, uid, day)` really does reproduce the reference — so a tampered
 * or hand-written index row cannot mint access. The HMAC stops being the lookup mechanism and becomes
 * what it should have been: proof that *we* issued this reference for this pair.
 *
 * The index is also what makes revocation possible. A reference is honoured only while its row exists,
 * so deleting the row when a job closes ends the link before its 48-hour window would have.
 */

import { createHmac, timingSafeEqual } from "node:crypto";

/** Characters of base64url kept from the digest. 16 chars ≈ 96 bits: far beyond guessing. */
export const REFERENCE_LENGTH = 16;

/**
 * The secret used to sign references.
 *
 * A dedicated value, never the provider's webhook secret. Rotating the webhook secret (which the
 * provider's own registration flow encourages) must not invalidate every link already sitting in a
 * worker's inbox, and vice versa.
 */
export const REFERENCE_SECRET_ENV = "OPPORTUNITY_REF_SECRET";

/** The collection holding issued references. */
export const REFERENCE_INDEX_COLLECTION = "opportunity_refs";

/** A row in the reference index: what a reference was issued for. */
export interface IssuedReference {
  readonly reference: string;
  readonly jobId: string;
  readonly uid: string;
  readonly day: string;
  readonly createdAt: number;
}

/**
 * The index row for a reference that was just issued.
 *
 * `day` is stored rather than recomputed from `createdAt` so verification does not depend on the row's
 * timestamp surviving a migration, and so a row written at 23:59 is checked against the day it was
 * actually issued under.
 */
export function buildIssuedReference(input: {
  readonly reference: string;
  readonly jobId: string;
  readonly uid: string;
  readonly day: string;
  readonly now: number;
}): IssuedReference {
  return {
    reference: input.reference,
    jobId: input.jobId,
    uid: input.uid,
    day: input.day,
    createdAt: input.now,
  };
}

/**
 * Check an index row against the HMAC.
 *
 * This is the second, independent gate. The index says what the reference was issued for; this proves
 * the index itself is ours. Without it, anyone who could write a row — a compromised rule, a bad admin
 * migration, a mis-scoped service account — could mint a working link for any job.
 *
 * Returns the same `ReferenceCheck` shape as `checkReference` so callers have one branch, and
 * deliberately does **not** distinguish "no row" from "row that does not verify": both are `invalid`,
 * because telling them apart would confirm which references exist.
 */
export function checkIssuedReference(input: {
  readonly secret: string | undefined;
  readonly reference: unknown;
  readonly issued: IssuedReference | null | undefined;
}): ReferenceCheck {
  if (!isWellFormedReference(input.reference)) return { ok: false, reason: "malformed" };
  if (!input.issued) return { ok: false, reason: "invalid" };
  if (input.issued.reference !== input.reference) return { ok: false, reason: "invalid" };
  if (!input.secret || input.secret.length === 0) return { ok: false, reason: "invalid" };

  // Recomputed from the STORED pair and the STORED day -- not from today's date. An index row is
  // written once, so checking it against a moving day boundary would expire every link a second time,
  // and a row issued at 23:59 would be unusable at 00:01 even though the index proves we minted it.
  const expected = buildReference(input.secret, input.issued.jobId, input.issued.uid, input.issued.day);
  return equals(expected, input.reference) ? { ok: true } : { ok: false, reason: "invalid" };
}

/** The day bucket a reference belongs to. UTC, so the boundary does not move with the host. */
export function referenceDay(at: number): string {
  return new Date(at).toISOString().slice(0, 10);
}

/**
 * Build a reference for one (job, worker) pair on one day.
 *
 * `day` is a parameter rather than read from a clock so verification can compute today's and
 * yesterday's digest without a second code path.
 */
export function buildReference(secret: string, jobId: string, uid: string, day: string): string {
  return createHmac("sha256", secret)
    .update(`${jobId}:${uid}:${day}`)
    .digest("base64url")
    .slice(0, REFERENCE_LENGTH);
}

/**
 * Shape check before any HMAC work.
 *
 * base64url only, exact length. This runs first so a malformed reference costs one regex rather than
 * two HMACs, and so the resolver can reject junk in a 404 without touching the secret at all.
 */
export function isWellFormedReference(reference: unknown): reference is string {
  return typeof reference === "string" && /^[A-Za-z0-9_-]{16}$/.test(reference);
}

/** Constant-time compare that does not throw on a length mismatch. */
function equals(a: string, b: string): boolean {
  const left = Buffer.from(a, "utf8");
  const right = Buffer.from(b, "utf8");
  if (left.length !== right.length) {
    timingSafeEqual(left, left);
    return false;
  }
  return timingSafeEqual(left, right);
}

export type ReferenceCheck =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: "malformed" | "invalid" | "expired" };

/**
 * Does this reference name this (job, worker) pair, and is it still inside its window?
 *
 * The caller must already know the worker's uid from the verified auth context. This function never
 * infers identity from the reference — that is the whole point. A reference is evidence that *we*
 * issued a link for a pair; it is not a substitute for authentication.
 */
export function checkReference(input: {
  readonly secret: string | undefined;
  readonly reference: unknown;
  readonly jobId: string;
  readonly uid: string;
  readonly now: number;
}): ReferenceCheck {
  if (!isWellFormedReference(input.reference)) return { ok: false, reason: "malformed" };
  if (!input.secret || input.secret.length === 0) {
    // Fails closed. An unconfigured secret must not mean "any reference is fine".
    return { ok: false, reason: "invalid" };
  }

  const today = referenceDay(input.now);
  const yesterday = referenceDay(input.now - 24 * 60 * 60 * 1000);

  for (const day of [today, yesterday]) {
    const expected = buildReference(input.secret, input.jobId, input.uid, day);
    if (equals(expected, input.reference)) return { ok: true };
  }

  // Distinguishing "never valid" from "expired" needs a digest for a day we did not compute. Rather
  // than scan backwards indefinitely (which would be a cheap CPU amplification for an attacker), the
  // caller is told `invalid`; the UI wording for both is the same.
  return { ok: false, reason: "invalid" };
}
