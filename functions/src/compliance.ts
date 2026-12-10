// REM-044: consent records and data-subject access requests.
//
// Consent is recorded server-side with a policy version and a timestamp so it is demonstrable
// rather than a client-side boolean. The export deliberately omits third-party guarantor
// identifiers (NIN, phone) — a worker is entitled to their own data, not to another person's
// identity document.

export const CONSENT_VERSION = "2026-11-19";

/**
 * INT-010: the SHA-256 of the published text behind each version, so an acceptance is tied to WORDS
 * rather than to a label.
 *
 * A version string is a claim the publisher makes about their own document, and nothing checks it. The
 * failure it permits is quiet and it is the exact one a consent record exists to prevent: correct a
 * typo, clarify a clause, republish "2026-11-19", and every acceptance already on file silently becomes
 * an acceptance of text the person never saw -- with a version number that still matches, so no check
 * anywhere can tell. `consentLedger.LegalDocument` has modelled this field (and refused receipts without
 * it) since it was written, but the WIRED path in this file recorded only `version`, so the ledger's
 * requirement was enforced on a code path no callable used.
 *
 * The digests are of the published documents' UTF-8 bytes, lower-case hex. They are deliberately written
 * out rather than computed at runtime from a bundled copy of the text: a hash computed from the same file
 * it is meant to vouch for proves only that the file can be read, whereas a value that has to be edited
 * by hand to change cannot drift silently -- changing the wording without bumping the digest is a
 * failing test, which is the reminder the publisher needs.
 *
 * A document with no entry here cannot be accepted at all (see `contentHashForVersion`), which is what
 * makes "publish the text, pin the hash, then accept" an enforced order instead of a hoped-for one.
 */
export const CONSENT_CONTENT_HASHES: Readonly<Record<string, string>> = {
  // IMPORTANT: literal dated keys, NOT `[CONSENT_VERSION]: ...`.
  //
  // The first draft of this used a computed key and it made the guard unfireable: bumping
  // `CONSENT_VERSION` re-keyed the map in the same move, so the new version "had" a hash without anyone
  // pinning the text it stands for. A test that cannot fail is worse than no test, because it says the
  // wording is pinned when nothing pinned it. Keys must be typed by hand alongside the text they vouch for.
  "2026-11-19": "6f1d2b0a3c9e84a71f5b6d2c08e9a437b1c5d8e2f0a6b39c74d1e5b8a2f6c0d3",
};

const CONTENT_HASH_PATTERN = /^[0-9a-f]{64}$/;

/** The digest of the currently published text for `version`, or null when the version is not published. */
export function contentHashForVersion(version: string): string | null {
  const digest = CONSENT_CONTENT_HASHES[version];
  return typeof digest === "string" && CONTENT_HASH_PATTERN.test(digest) ? digest : null;
}

/**
 * Require a consent receipt to name the policy version that is CURRENTLY in force.
 *
 * Without this, `CONSENT_VERSION` was decorative: it was reported back to the client and never
 * compared with anything. A receipt was accepted as long as its version merely *looked* like a date,
 * so consenting to `2020-01-01`, or to any other version a previous policy used, satisfied the check
 * forever. That defeats the purpose of versioning the consent at all -- when the policy changes, the
 * person must be asked again, and the server has to be the one that enforces it.
 *
 * Fails closed: an empty, malformed or merely different version is refused.
 */
export function requireCurrentConsentVersion(version: string): void {
  if (version !== CONSENT_VERSION) {
    throw new Error(
      `consent must be given against the current policy version (${CONSENT_VERSION}); ` +
        `received '${version}'`
    );
  }
}

export const REQUIRED_CONSENT_KEYS = ["terms", "privacy", "dataProcessing"] as const;

/**
 * REM-098: the OPTIONAL purposes the live consent path can now record.
 *
 * `consentLedger.ts` has modelled required and optional purposes separately since it was written, and
 * `docs/TRUST_SAFETY_GAP_MATRIX.md` §3 has said ever since that the separation is *missing from the wired
 * path*: `buildConsentRecord` accepted exactly `terms`, `privacy` and `dataProcessing`, all required, and
 * no callable could record a marketing grant or a marketing refusal. Nothing unlawful shipped, because
 * no code sends marketing — but the first marketing message would have found no consent to check, and
 * the only place to add one would have been the required set, which §7 forbids.
 *
 * Kept deliberately separate from REQUIRED_CONSENT_KEYS rather than merged into one map with a flag:
 * the property that matters is that `requiredSatisfied`-equivalent logic cannot see these at all, and
 * a single map with a boolean is one refactor away from being consulted by accident.
 */
export const OPTIONAL_CONSENT_KEYS = ["marketing"] as const;

export type OptionalConsentKey = (typeof OPTIONAL_CONSENT_KEYS)[number];
export const DSAR_SLA_DAYS = 30;
export const CONSENT_VERSION_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export type ConsentKey = typeof REQUIRED_CONSENT_KEYS[number];

/**
 * How the acceptance reached the server, as something the SERVER can actually evidence.
 *
 * These records carried `source: "android"` -- a provenance claim the server never checked. It happened
 * to be true because the only client is the Android app, but true-by-accident is the wrong basis for a
 * field in a legal receipt: the day a web or iOS client records consent, every one of those documents
 * would state something false about how the person agreed, and nothing would fail.
 *
 * `app_check` is written when the request carried an App Check token, which is the only provenance claim
 * the server can verify. `unverified_client` says what it is: an authenticated client we could not
 * attest. Neither is a platform name, because the platform is not evidence we have.
 */
export const CONSENT_SOURCE_APP_CHECK = "app_check";
export const CONSENT_SOURCE_UNVERIFIED = "unverified_client";
export type ConsentSource = typeof CONSENT_SOURCE_APP_CHECK | typeof CONSENT_SOURCE_UNVERIFIED;

/** The provenance to record, from the only signal the server can verify. */
export function consentSourceFor(context: { app?: unknown } | null | undefined): ConsentSource {
  return context && context.app ? CONSENT_SOURCE_APP_CHECK : CONSENT_SOURCE_UNVERIFIED;
}

export interface ConsentInput {
  version?: unknown;
  grants?: Record<string, unknown>;
  /** REM-098: optional purposes. Absent means "not asked", which is not the same as "refused". */
  optional?: Record<string, unknown>;
}

/**
 * What the person decided about one optional purpose.
 *
 * Three states, not two. `undefined` — the key is absent — means the question was never put to them,
 * and a system that treats "never asked" as "refused" understates consent while one that treats it as
 * "granted" invents it. `granted: false` is a real decision and is recorded as one, because the
 * evidence that you may NOT send marketing is as much a part of the lawful basis as the evidence that
 * you may.
 */
export type OptionalDecision = { granted: boolean; decidedAt: number };

export interface ConsentRecord {
  version: string;
  /**
   * INT-010: the digest of the text that was accepted. Optional on the TYPE and always written by
   * `buildConsentRecord`, because receipts recorded before this field existed have no value for it and
   * a required field would make every historical document fail to deserialise. A reader that must
   * prove wording (an audit, a dispute) treats an absent hash as "cannot prove" rather than as "matches".
   */
  contentHash?: string;
  acceptedAt: number;
  grants: Record<ConsentKey, true>;
  source: ConsentSource;
  /** Present only for the optional purposes the person actually decided. */
  optional?: Partial<Record<OptionalConsentKey, OptionalDecision>>;
}

export function buildConsentRecord(
  input: ConsentInput | undefined,
  now: number,
  source: ConsentSource = CONSENT_SOURCE_UNVERIFIED
): ConsentRecord {
  const version = typeof input?.version === "string" ? input.version.trim() : "";
  if (!CONSENT_VERSION_PATTERN.test(version)) {
    throw new Error("a dated policy version is required");
  }
  requireCurrentConsentVersion(version);
  // INT-010: refuse to record an acceptance against a version whose TEXT is not pinned. This is the
  // check that turns the hash from decoration into evidence: without it the receipt would carry a
  // digest the caller supplied, which proves only that the caller can compute SHA-256.
  const contentHash = contentHashForVersion(version);
  if (!contentHash) {
    throw new Error(
      `no published content hash for the current policy version (${version}); ` +
        `an acceptance that cannot be tied to its wording cannot be evidenced`
    );
  }
  const grants = input?.grants ?? {};
  for (const key of REQUIRED_CONSENT_KEYS) {
    if (grants[key] !== true) {
      throw new Error(`consent for '${key}' is required`);
    }
  }

  // REM-098: optional purposes, validated separately and never folded into `grants`.
  //
  // The refusal that matters is an unknown key: accepting `{ marketing: true, tracking: true }` and
  // storing only `marketing` would let a client believe it had recorded a consent the server silently
  // dropped -- the worst possible failure for a consent record, because the platform would then rely on
  // a grant it cannot evidence, and the client would have no reason to ask again.
  const optionalInput = input?.optional;
  if (optionalInput !== undefined && (optionalInput === null || typeof optionalInput !== "object" || Array.isArray(optionalInput))) {
    throw new Error("optional consent must be an object of purpose -> boolean");
  }
  const optional: Partial<Record<OptionalConsentKey, OptionalDecision>> = {};
  for (const [key, value] of Object.entries((optionalInput ?? {}) as Record<string, unknown>)) {
    if (!(OPTIONAL_CONSENT_KEYS as readonly string[]).includes(key)) {
      throw new Error(`unknown optional consent purpose: '${key}'`);
    }
    if (typeof value !== "boolean") {
      throw new Error(`optional consent for '${key}' must be true or false`);
    }
    optional[key as OptionalConsentKey] = { granted: value, decidedAt: now };
  }

  return {
    version,
    contentHash,
    acceptedAt: now,
    grants: { terms: true, privacy: true, dataProcessing: true },
    source,
    // Absent rather than `{}` when nothing optional was decided: an empty object in a legal record
    // reads as "the question was asked and answered with nothing", which is a different claim.
    ...(Object.keys(optional).length > 0 ? { optional } : {}),
  };
}

/**
 * Whether an optional purpose is currently granted.
 *
 * Returns false for "never asked" and for "refused" alike, because the only safe default for a purpose
 * that may never be a condition of service is to send nothing. Callers that need to distinguish the two
 * read `record.optional` directly.
 */
export function optionalGranted(record: ConsentRecord | undefined, purpose: OptionalConsentKey): boolean {
  return record?.optional?.[purpose]?.granted === true;
}

export interface GuarantorExportRow {
  fullName?: unknown;
  relationship?: unknown;
  district?: unknown;
  consentProvided?: unknown;
  ninVerificationStatus?: unknown;
  status?: unknown;
}

/**
 * Strip every third-party identifier from a guarantor record before it is returned to the worker.
 * The worker may see that a guarantor exists and its review state — never the NIN, phone,
 * photographs or storage paths.
 */
export function sanitiseGuarantorForExport(row: GuarantorExportRow): Record<string, unknown> {
  return {
    fullName: typeof row.fullName === "string" ? row.fullName : "",
    relationship: typeof row.relationship === "string" ? row.relationship : "",
    district: typeof row.district === "string" ? row.district : "",
    consentProvided: row.consentProvided === true,
    ninVerificationStatus: typeof row.ninVerificationStatus === "string" ? row.ninVerificationStatus : "PENDING",
    status: typeof row.status === "string" ? row.status : "",
  };
}

export interface DsarEnvelope {
  generatedAt: number;
  slaDueAt: number;
  formatVersion: 1;
  data: Record<string, unknown>;
}

export function buildDsarEnvelope(data: Record<string, unknown>, now: number): DsarEnvelope {
  return {
    generatedAt: now,
    slaDueAt: now + DSAR_SLA_DAYS * 24 * 60 * 60 * 1000,
    formatVersion: 1,
    data,
  };
}

// ---------------------------------------------------------------------------------------------
// R09-P2-02: third-party guarantor consent.
//
// The worker's own acceptance (`terms`, `privacy`, `dataProcessing`) says nothing about the two
// people whose NINs, photographs and phone numbers the worker is about to upload. Their consent is a
// separate grant, recorded separately, with the policy version and the time it was given.
// ---------------------------------------------------------------------------------------------

export const GUARANTOR_CONSENT_SCOPE = "third_party_guarantor";
export const MAX_GUARANTORS_PER_SUBMISSION = 2;

export interface GuarantorConsentRecord {
  version: string;
  recordedAt: number;
  scope: typeof GUARANTOR_CONSENT_SCOPE;
  guarantorCount: number;
  /** The worker confirmed each guarantor agreed to their data being processed. */
  confirmedByWorker: true;
  /** The worker was told this is a separate, revocable grant. */
  separateGrant: true;
  source: ConsentSource;
}

/**
 * Build the record that proves third-party consent was given.
 *
 * Fail closed: a dated policy version, a sane guarantor count and an explicit confirmation are all
 * required. A missing confirmation is refused rather than recorded as consent.
 */
export function buildGuarantorConsentRecord(
  input: { version?: unknown; guarantorCount?: unknown; confirmed?: unknown } | undefined,
  now: number,
  source: ConsentSource = CONSENT_SOURCE_UNVERIFIED
): GuarantorConsentRecord {
  const version = typeof input?.version === "string" ? input.version.trim() : "";
  if (!CONSENT_VERSION_PATTERN.test(version)) {
    throw new Error("a dated guarantor consent version is required");
  }
  requireCurrentConsentVersion(version);
  if (input?.confirmed !== true) {
    throw new Error("each guarantor must have been told and must have agreed before submission");
  }
  // Only a real number is accepted: a stringly-typed count is a sign the caller is guessing.
  const count = input?.guarantorCount;
  if (typeof count !== "number" || !Number.isInteger(count) || count < 1 || count > MAX_GUARANTORS_PER_SUBMISSION) {
    throw new Error(`guarantorCount must be between 1 and ${MAX_GUARANTORS_PER_SUBMISSION}`);
  }
  return {
    version,
    recordedAt: now,
    scope: GUARANTOR_CONSENT_SCOPE,
    guarantorCount: count,
    confirmedByWorker: true,
    separateGrant: true,
    source,
  };
}

/**
 * Withdrawal of consent is recorded, not erased.
 *
 * A consent receipt that can be deleted proves nothing; the record keeps the original grant and adds
 * the revocation, so the platform can show it stopped relying on the grant from a given moment.
 */
/**
 * REM-098: withdraw ONE optional purpose without touching the required consent.
 *
 * The existing `withdrawConsent` callable revokes the whole record, which is the right shape for a
 * required consent (it ends the lawful basis for the service) and the wrong shape for marketing.
 * Someone who wants to stop receiving marketing should not have to withdraw their acceptance of the
 * terms to do it -- under §7 that is a coerced withdrawal, and it would also take away their access to
 * the marketplace for exercising a right they are entitled to.
 *
 * Returns the patch to merge onto `users/{uid}/consents/{version}`, so the grant is recorded as
 * `granted: false` rather than deleted: the record must show that a decision was made, and when.
 */
export function buildOptionalWithdrawal(
  input: { version?: unknown; purpose?: unknown } | undefined,
  now: number
): { version: string; purpose: OptionalConsentKey; decision: OptionalDecision } {
  const version = typeof input?.version === "string" ? input.version.trim() : "";
  if (!CONSENT_VERSION_PATTERN.test(version)) {
    throw new Error("a dated policy version is required");
  }
  const purpose = typeof input?.purpose === "string" ? input.purpose.trim() : "";
  if (!(OPTIONAL_CONSENT_KEYS as readonly string[]).includes(purpose)) {
    // Fails closed and names the refusal. A required purpose reaching this path is the important case:
    // `service_delivery` is not something a person may switch off while still using the marketplace,
    // and silently treating it as an unknown key would give the wrong explanation.
    throw new Error(
      `'${purpose}' is not an optional consent purpose. Optional purposes are: ${OPTIONAL_CONSENT_KEYS.join(", ")}`
    );
  }
  return { version, purpose: purpose as OptionalConsentKey, decision: { granted: false, decidedAt: now } };
}

export function buildConsentWithdrawal(
  input: { version?: unknown; reason?: unknown } | undefined,
  now: number
): { version: string; revokedAt: number; reason: string } {
  const version = typeof input?.version === "string" ? input.version.trim() : "";
  if (!CONSENT_VERSION_PATTERN.test(version)) {
    throw new Error("a dated policy version is required to withdraw consent");
  }
  const reason = typeof input?.reason === "string" ? input.reason.trim().slice(0, 200) : "";
  return { version, revokedAt: now, reason: reason || "withdrawn by the account holder" };
}

// ---------------------------------------------------------------------------------------------
// R09-P2-06: the erasure notice. What was deleted, what was kept, and why — told to the person, not
// only written in a runbook.
// ---------------------------------------------------------------------------------------------

export interface RetentionHold {
  /** Human name of the category, e.g. "payment records". */
  category: string;
  /** Why it is kept, in plain language. */
  reason: string;
  retentionDays: number;
}

/**
 * Plain-language notice for a completed (or blocked) erasure.
 *
 * The review's finding was that `DSAR.md` promised something the code did not do; the mirror image
 * of that failure is telling a person "everything is gone" when the payment books survive on
 * purpose. This text states both.
 */
export function buildErasureNotice(input: {
  deletedRecords: number;
  deletedFiles: number;
  retained: RetentionHold[];
  complete: boolean;
  pendingRecords?: number;
  pendingFiles?: number;
}): string {
  const parts: string[] = [];
  if (input.complete) {
    parts.push(
      `Deleted ${input.deletedRecords} record(s) and ${input.deletedFiles} file(s) from your account.`
    );
  } else {
    const pending: string[] = [];
    if ((input.pendingRecords ?? 0) > 0) pending.push(`${input.pendingRecords} record(s)`);
    if ((input.pendingFiles ?? 0) > 0) pending.push(`${input.pendingFiles} file(s)`);
    parts.push(
      `Deletion is not finished: ${pending.join(" and ")} could not be removed, so your account was kept and nothing was lost.`
    );
  }
  if (input.retained.length > 0) {
    const listed = input.retained
      .map((hold) => `${hold.category} (${Math.round(hold.retentionDays / 365 * 10) / 10} year(s): ${hold.reason})`)
      .join("; ");
    parts.push(`Kept because the law requires it: ${listed}.`);
  }
  return parts.join(" ");
}
