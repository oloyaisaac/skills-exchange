import { createHash } from "node:crypto";
import { FieldValue, type Firestore } from "firebase-admin/firestore";
import { decideAgeEligibility } from "./ageEligibility";

/** Technical payload bound, not a declaration that every required identity document is present. */
export const MAX_KYC_PHOTOS = 12;
/** Fail closed rather than silently drop review history or grow an unbounded identity document. */
export const MAX_KYC_CORRECTIONS = 32;
export class KycSubmissionError extends Error {
  constructor(public readonly code: "invalid-argument" | "failed-precondition" | "not-found", message: string) {
    super(message);
  }
}

function assertKycUid(uid: string): void {
  if (!uid || uid === "." || uid === ".." || uid.length > 128 || /[\s/\x00-\x1f\x7f]/.test(uid)) {
    throw new KycSubmissionError("invalid-argument", "A valid account is required.");
  }
}

/** Caller supplies evidence only, never an owner, status, timestamp or review decision. */
export function validateKycSubmission(uid: string, raw: unknown, now: number): {
  photos: string[]; dateOfBirth: string; adultConfirmed: true; fingerprint: string;
} {
  assertKycUid(uid);
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new KycSubmissionError("invalid-argument", "A valid identity submission is required.");
  }
  const data = raw as Record<string, unknown>;
  if (Object.keys(data).some(key => !["photos", "dateOfBirth", "adultConfirmed"].includes(key))) {
    throw new KycSubmissionError("invalid-argument", "Only identity evidence may be submitted.");
  }
  const prefix = `users/${uid}/guarantors/`;
  if (!Array.isArray(data.photos) || data.photos.length < 1 || data.photos.length > MAX_KYC_PHOTOS ||
      data.photos.some(path => typeof path !== "string" || path.length > 512 || !path.startsWith(prefix) ||
        !/^[A-Za-z0-9_-][A-Za-z0-9_.-]*$/.test(path.slice(prefix.length)) || path.includes("..")) ||
      new Set(data.photos).size !== data.photos.length) {
    throw new KycSubmissionError("invalid-argument", "Use distinct private photo paths owned by your account.");
  }
  const age = decideAgeEligibility({ dateOfBirth: data.dateOfBirth, adultConfirmed: data.adultConfirmed, now });
  if (age.kind !== "ALLOW") throw new KycSubmissionError("invalid-argument", age.message);
  const photos = [...data.photos] as string[];
  const dateOfBirth = data.dateOfBirth as string;
  const fingerprint = createHash("sha256").update(JSON.stringify({ photos, dateOfBirth, adultConfirmed: true })).digest("hex");
  return { photos, dateOfBirth, adultConfirmed: true, fingerprint };
}

/** Initial submission only. Reviewed/legacy/different payloads require a separate recovery/resubmission flow. */
export async function fileKycSubmission(db: Firestore, uid: string, raw: unknown, now: number) {
  const evidence = validateKycSubmission(uid, raw, now);
  const ref = db.collection("worker_kyc").doc(uid);
  return db.runTransaction(async tx => {
    const [user, existing] = await Promise.all([tx.get(db.collection("users").doc(uid)), tx.get(ref)]);
    if (!user.exists) throw new KycSubmissionError("not-found", "Create your account before submitting identity evidence.");
    if (existing.exists) {
      const saved = existing.data() ?? {};
      if (saved.workerId === uid && saved.status === "SUBMITTED" && saved.submissionVersion === 1 && saved.submissionFingerprint === evidence.fingerprint && saved.dateOfBirth === evidence.dateOfBirth &&
          saved.adultConfirmed === true && JSON.stringify(saved.photos) === JSON.stringify(evidence.photos)) {
        return { success: true, status: "SUBMITTED", alreadySubmitted: true };
      }
      throw new KycSubmissionError("failed-precondition", "An application already exists. Check its current review state; nothing was replaced.");
    }
    const at = FieldValue.serverTimestamp();
    tx.create(ref, {
      workerId: uid, status: "SUBMITTED", kycStatus: "SUBMITTED", submittedAt: at,
      submissionTimestamp: now, photos: evidence.photos, dateOfBirth: evidence.dateOfBirth,
      adultConfirmed: true, submissionVersion: 1, submissionFingerprint: evidence.fingerprint,
    });
    return { success: true, status: "SUBMITTED", alreadySubmitted: false };
  });
}

/** Exact server snapshot revision, exposed only to the owner as an optimistic-concurrency token. */
export function kycDocumentRevision(timestamp: { seconds: number; nanoseconds: number } | undefined): string | null {
  return timestamp ? `${timestamp.seconds}:${timestamp.nanoseconds}` : null;
}

export async function readMyKycSubmissionState(db: Firestore, uid: string) {
  assertKycUid(uid);
  const snapshot = await db.collection("worker_kyc").doc(uid).get();
  return snapshot.exists
    ? { exists: true, status: typeof snapshot.get("status") === "string" ? snapshot.get("status") : null,
      revision: kycDocumentRevision(snapshot.updateTime) }
    : { exists: false, status: null, revision: null };
}

/** Owner correction is permitted only for the exact CHANGES_REQUIRED review they observed. */
export async function correctKycSubmission(db: Firestore, uid: string, raw: unknown, now: number) {
  assertKycUid(uid);
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new KycSubmissionError("invalid-argument", "A versioned identity correction is required.");
  }
  const data = raw as Record<string, unknown>;
  if (Object.keys(data).some(key => !["photos", "dateOfBirth", "adultConfirmed", "expectedRevision"].includes(key)) ||
      typeof data.expectedRevision !== "string" || !/^\d{1,12}:\d{1,9}$/.test(data.expectedRevision)) {
    throw new KycSubmissionError("invalid-argument", "A valid current review revision is required.");
  }
  const expectedRevision = data.expectedRevision;
  const evidence = validateKycSubmission(uid, { photos: data.photos, dateOfBirth: data.dateOfBirth, adultConfirmed: data.adultConfirmed }, now);
  const id = createHash("sha256").update(`${uid}\0${expectedRevision}`).digest("hex");
  const ref = db.collection("worker_kyc").doc(uid);
  // History stays on the existing protected KYC document: parent export/erasure/retention does not
  // orphan new descendants. Receipts preserve review metadata, not extra DOB/photo copies.
  return db.runTransaction(async tx => {
    const [user, current] = await Promise.all([
      tx.get(db.collection("users").doc(uid)), tx.get(ref),
    ]);
    if (!user.exists || !current.exists) throw new KycSubmissionError("not-found", "No account/application to correct.");
    const saved = current.data() ?? {};
    const history: unknown = saved.correctionReceipts ?? {};
    if (!history || typeof history !== "object" || Array.isArray(history)) {
      throw new KycSubmissionError("failed-precondition", "The correction history needs operator review.");
    }
    const receipts = history as Record<string, Record<string, unknown>>;
    if (Object.prototype.hasOwnProperty.call(receipts, id)) {
      const prior = receipts[id];
      if (!prior || typeof prior !== "object" || Array.isArray(prior)) {
        throw new KycSubmissionError("failed-precondition", "The correction receipt needs operator review.");
      }
      if (prior.actorUid === uid && prior.expectedRevision === expectedRevision && prior.submissionFingerprint === evidence.fingerprint &&
          saved.workerId === uid && saved.status === "SUBMITTED" && saved.lastCorrectionId === id &&
          saved.submissionFingerprint === evidence.fingerprint && saved.dateOfBirth === evidence.dateOfBirth &&
          saved.adultConfirmed === true && JSON.stringify(saved.photos) === JSON.stringify(evidence.photos)) {
        return { success: true, status: "SUBMITTED", alreadySubmitted: true };
      }
      throw new KycSubmissionError("failed-precondition", "That correction was already used or its review state changed; nothing was replaced.");
    }
    if (saved.workerId !== uid || saved.status !== "CHANGES_REQUIRED" || kycDocumentRevision(current.updateTime) !== expectedRevision) {
      throw new KycSubmissionError("failed-precondition", "The application is not the current changes-required review; reload its status.");
    }
    if (Object.keys(receipts).length >= MAX_KYC_CORRECTIONS) {
      throw new KycSubmissionError("failed-precondition", "The correction history reached its technical bound; ask the review team for assistance.");
    }
    const at = FieldValue.serverTimestamp();
    const previousReview: Record<string, unknown> = { status: saved.status };
    for (const field of ["reviewedAt", "reviewedBy", "reviewFeedback"]) {
      if (saved[field] !== undefined) previousReview[field] = saved[field];
    }
    const receipt = {
      action: "KYC_CORRECTION_SUBMITTED", actorUid: uid, expectedRevision,
      submissionFingerprint: evidence.fingerprint, previousSubmissionFingerprint: saved.submissionFingerprint ?? null,
      previousReview, createdAt: at,
    };
    tx.update(ref, {
      correctionReceipts: { ...receipts, [id]: receipt },
      status: "SUBMITTED", kycStatus: "SUBMITTED", submittedAt: at, submissionTimestamp: now,
      photos: evidence.photos, dateOfBirth: evidence.dateOfBirth, adultConfirmed: true,
      submissionVersion: 1, submissionFingerprint: evidence.fingerprint, lastCorrectionId: id,
      reviewedAt: FieldValue.delete(), reviewedBy: FieldValue.delete(), reviewFeedback: FieldValue.delete(),
    });
    return { success: true, status: "SUBMITTED", alreadySubmitted: false };
  });
}
