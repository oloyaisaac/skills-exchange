// PHASE 1 / brief §7: registration and consent management.
//
// The repository already has `ConsentVersions.kt` on the client and a `check_consent_version.mjs`
// guard, so a consent *version* exists. What does not exist is a server-side record of *who accepted
// which version, when, by what method, for which purpose* — the six fields §7 requires — nor any way
// to separate optional consent from required consent, nor any way to withdraw.
//
// Pure core. The caller supplies the clock and the document catalogue.
//
// The failure modes this is built to prevent, each of which is common in real consent systems:
//
//   1. **One checkbox for everything.** §7 forbids it, and the reason is legal: bundling marketing into
//      an all-or-nothing acceptance makes the marketing consent invalid under GDPR-style and Ugandan
//      Data Protection and Privacy Act analysis alike. So required and optional purposes are distinct
//      types here, and `requiredSatisfied` never looks at optional ones.
//   2. **Silent re-acceptance.** Publishing v2 of the terms must not quietly count an old v1 acceptance
//      as current. `outstandingDocuments` reports what is *not* accepted at its current version.
//   3. **Withdrawal that does not take effect.** Withdrawal must be recorded and must invert the state,
//      and it must not be possible to withdraw a *required* consent while continuing to use the
//      service — that would leave the platform processing without a basis.
//   4. **Marketing as a condition of service.** `requiredSatisfied` cannot see marketing consent, so a
//      user who declines marketing is still admitted.

export const DOCUMENT_TYPES = ["terms", "privacy_notice", "job_agreement"] as const;
export type DocumentType = (typeof DOCUMENT_TYPES)[number];

/** Purposes that may be required to use the marketplace. */
export const REQUIRED_PURPOSES = ["service_delivery", "safety_and_fraud"] as const;
/** Purposes that may never be made a condition of service (§7). */
export const OPTIONAL_PURPOSES = ["marketing", "promotional", "research"] as const;

export type ConsentPurpose = (typeof REQUIRED_PURPOSES)[number] | (typeof OPTIONAL_PURPOSES)[number];

export function isOptionalPurpose(purpose: string): purpose is (typeof OPTIONAL_PURPOSES)[number] {
  return (OPTIONAL_PURPOSES as readonly string[]).includes(purpose);
}
export function isRequiredPurpose(purpose: string): purpose is (typeof REQUIRED_PURPOSES)[number] {
  return (REQUIRED_PURPOSES as readonly string[]).includes(purpose);
}

/** A published legal document. Content is referenced, never inlined: the hash is the immutable ref. */
export interface LegalDocument {
  documentType: DocumentType;
  version: string;
  effectiveFrom: string;
  /** SHA-256 of the published text, so an acceptance can be tied to exact wording. */
  contentHash: string;
  /** ISO day the document was superseded, or undefined while current. */
  supersededOn?: string;
}

export const ACCEPTANCE_METHODS = ["explicit_checkbox", "signed_agreement", "renewed_acceptance"] as const;
export type AcceptanceMethod = (typeof ACCEPTANCE_METHODS)[number];

export interface ConsentRecord {
  uid: string;
  documentType: DocumentType;
  documentVersion: string;
  contentHash: string;
  purpose: ConsentPurpose;
  accepted: boolean;
  method: AcceptanceMethod;
  /** Epoch ms. */
  recordedAt: number;
  /** When withdrawn, and why. Withdrawal is an event, not a deletion: the history is the evidence. */
  withdrawnAt?: number;
  withdrawalReason?: string;
}

const HASH = /^[0-9a-f]{64}$/;
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Build an acceptance. Refuses the shapes that make a consent record legally useless. */
export function recordAcceptance(input: {
  uid: string;
  document: LegalDocument;
  purpose: ConsentPurpose;
  method: AcceptanceMethod;
  recordedAt: number;
}): ConsentRecord {
  const { uid, document, purpose, method, recordedAt } = input;
  if (typeof uid !== "string" || uid.trim() === "") throw new Error("uid is required");
  if (!DOCUMENT_TYPES.includes(document.documentType)) {
    throw new Error(`unknown document type: ${String(document.documentType)}`);
  }
  if (typeof document.version !== "string" || document.version.trim() === "") {
    throw new Error("document version is required: an unversioned acceptance cannot be re-verified");
  }
  if (!HASH.test(document.contentHash)) {
    throw new Error("contentHash must be a lowercase SHA-256 hex digest");
  }
  if (!ISO_DAY.test(document.effectiveFrom)) throw new Error("effectiveFrom must be an ISO date");
  if (!ACCEPTANCE_METHODS.includes(method)) throw new Error(`unknown acceptance method: ${String(method)}`);
  if (!isRequiredPurpose(purpose) && !isOptionalPurpose(purpose)) {
    throw new Error(`unknown consent purpose: ${String(purpose)}`);
  }
  if (!Number.isFinite(recordedAt)) throw new Error("recordedAt must be an epoch-millisecond timestamp");

  // A document cannot be accepted before it is in force.
  const acceptedDay = new Date(recordedAt).toISOString().slice(0, 10);
  if (acceptedDay < document.effectiveFrom) {
    throw new Error(
      `cannot accept ${document.documentType} v${document.version} before its effective date ` +
        `${document.effectiveFrom}`,
    );
  }

  return {
    uid,
    documentType: document.documentType,
    documentVersion: document.version,
    contentHash: document.contentHash,
    purpose,
    accepted: true,
    method,
    recordedAt,
  };
}

/**
 * Withdraw a consent. Required consents may be withdrawn, but the caller must then stop providing the
 * service; this function refuses to pretend otherwise by returning a record that still satisfies the
 * gate. Optional consents simply flip to withdrawn and nothing else changes.
 */
export function withdrawConsent(
  record: ConsentRecord,
  input: { withdrawnAt: number; reason: string },
): ConsentRecord {
  if (!record.accepted) throw new Error("this consent is already withdrawn");
  if (!Number.isFinite(input.withdrawnAt)) throw new Error("withdrawnAt must be an epoch-millisecond timestamp");
  if (input.withdrawnAt < record.recordedAt) {
    throw new Error("a consent cannot be withdrawn before it was given");
  }
  if (typeof input.reason !== "string" || input.reason.trim() === "") {
    throw new Error("a withdrawal reason is required so the record explains itself");
  }
  return {
    ...record,
    accepted: false,
    withdrawnAt: input.withdrawnAt,
    withdrawalReason: input.reason.trim(),
  };
}

/** The current (non-superseded) version of each document type. */
export function currentDocuments(catalogue: readonly LegalDocument[]): LegalDocument[] {
  return catalogue.filter((d) => d.supersededOn === undefined);
}

/**
 * Documents whose *current* version the user has not accepted.
 *
 * This is what makes silent re-acceptance impossible: publishing v2 makes v1 acceptance stale, and
 * this returns the document again. An acceptance of a superseded version does not satisfy it.
 */
export function outstandingDocuments(
  catalogue: readonly LegalDocument[],
  records: readonly ConsentRecord[],
  uid: string,
  documentType?: DocumentType,
): LegalDocument[] {
  const accepted = new Set(
    records
      .filter((r) => r.uid === uid && r.accepted && !isOptionalPurpose(r.purpose))
      .map((r) => `${r.documentType}@${r.documentVersion}`),
  );
  return currentDocuments(catalogue).filter(
    (d) =>
      (documentType === undefined || d.documentType === documentType) &&
      !accepted.has(`${d.documentType}@${d.version}`),
  );
}

/**
 * Whether the user may use the marketplace.
 *
 * Deliberately blind to optional purposes: declining marketing can never block admission. This is the
 * single most important property in §7 and it is asserted directly by the tests.
 */
export function requiredSatisfied(
  catalogue: readonly LegalDocument[],
  records: readonly ConsentRecord[],
  uid: string,
): boolean {
  const required = currentDocuments(catalogue).filter((d) => d.documentType !== "job_agreement");
  return outstandingDocuments(required, records, uid).length === 0;
}

/** Optional purposes the user currently holds, and those it has declined, for the consent screen. */
export function optionalConsentState(
  records: readonly ConsentRecord[],
  uid: string,
): { granted: ConsentPurpose[]; withdrawn: ConsentPurpose[]; neverAsked: ConsentPurpose[] } {
  const granted: ConsentPurpose[] = [];
  const withdrawn: ConsentPurpose[] = [];
  const remaining = new Set<string>(OPTIONAL_PURPOSES);

  // Latest event per purpose wins.
  const latest = new Map<string, ConsentRecord>();
  for (const r of records) {
    if (r.uid !== uid || !isOptionalPurpose(r.purpose)) continue;
    const prior = latest.get(r.purpose);
    if (!prior || r.recordedAt >= prior.recordedAt) latest.set(r.purpose, r);
  }
  for (const [purpose, record] of latest) {
    remaining.delete(purpose);
    (record.accepted ? granted : withdrawn).push(purpose as ConsentPurpose);
  }
  return { granted, withdrawn, neverAsked: [...remaining] as ConsentPurpose[] };
}

/** The consent history screen (§7): every event, newest first, immutable by construction. */
export function consentHistory(records: readonly ConsentRecord[], uid: string): ConsentRecord[] {
  return records.filter((r) => r.uid === uid).sort((a, b) => b.recordedAt - a.recordedAt);
}
