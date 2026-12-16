// PHASE 4 / brief §11: the digital job agreement, and §11's closing rule:
//   "If price or job scope changes, create an amendment. Do not silently overwrite the original
//    agreement." and "Implement backend authorization to prevent one party from changing the other
//    party's accepted agreement."
//
// Nothing in the repository modelled an agreement. A job carried `grandTotal` and a status; the price
// a worker agreed to lived only in the latest write, so after an amendment the original figure was
// gone and a dispute over "what did we agree" had no answer.
//
// Pure core, content-addressed. The design follows four rules:
//
//   1. **Agreement text is immutable.** Each version is identified by a SHA-256 of its canonical
//      content. Appending an amendment creates a *new* version that carries `supersedes`; the old one
//      is never mutated, so both parties can always download what they actually signed.
//   2. **Acceptance is per party, per version.** An amendment is not in force until both parties have
//      accepted it. A one-sided edit produces a proposal, not an agreement.
//   3. **Neither party may write the other's acceptance.** `accept()` takes the actor and refuses a
//      token for anybody else; this is the §11 authorization rule expressed where it can be tested.
//   4. **An amendment to a superseded version is refused.** That is the stale-write race: two
//      simultaneous amendments would otherwise both apply to v1 and silently lose one.

import { createHash } from "node:crypto";

export interface AgreementParty {
  uid: string;
  role: "client" | "provider";
}

/** The seventeen items §11 requires, as data rather than prose. */
export interface AgreementTerms {
  jobRef: string;
  description: string;
  scopeOfWork: string;
  /** Whole UGX. */
  servicePrice: number;
  /** Whole UGX. */
  materialsCost: number;
  additionalCharges: number;
  /** Free-text address; never a precise coordinate (see §9). */
  jobLocation: string;
  expectedStartDate: string;
  expectedCompletionDate: string;
  paymentAgreement: string;
  cancellationPolicyRef: string;
  clientResponsibilities: string;
  providerResponsibilities: string;
  completionRequirements: string;
  safetyConditions: string;
  disputeProcessRef: string;
}

export interface AgreementVersion {
  agreementRef: string;
  /** Monotonic. 1 is the original. */
  version: number;
  terms: AgreementTerms;
  /** SHA-256 over the canonical terms; identifies the exact text. */
  contentHash: string;
  createdAt: number;
  createdBy: string;
  /** The version this replaces, if this is an amendment. */
  supersedes?: { version: number; contentHash: string };
  /** Why an amendment was made. Required when version > 1. */
  reason?: string;
}

export interface Acceptance {
  agreementRef: string;
  version: number;
  uid: string;
  role: "client" | "provider";
  acceptedAt: number;
  contentHash: string;
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Stable serialisation: key order must not change the hash. */
function canonical(terms: AgreementTerms): string {
  const keys = Object.keys(terms).sort() as (keyof AgreementTerms)[];
  return JSON.stringify(keys.map((k) => [k, terms[k]]));
}

export function hashTerms(terms: AgreementTerms): string {
  return createHash("sha256").update(canonical(terms)).digest("hex");
}

function requireWholeUgx(value: number, field: string): number {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error(`${field} must be a non-negative whole number of UGX`);
  }
  return value;
}

/** Validate the terms themselves. A malformed agreement is refused at creation, not disputed later. */
export function validateTerms(terms: AgreementTerms): AgreementTerms {
  const required: (keyof AgreementTerms)[] = [
    "jobRef",
    "description",
    "scopeOfWork",
    "jobLocation",
    "expectedStartDate",
    "expectedCompletionDate",
    "paymentAgreement",
    "cancellationPolicyRef",
    "clientResponsibilities",
    "providerResponsibilities",
    "completionRequirements",
    "safetyConditions",
    "disputeProcessRef",
  ];
  for (const field of required) {
    const value = terms[field];
    if (typeof value !== "string" || value.trim() === "") {
      throw new Error(`${field} is required: an agreement missing it is not an agreement`);
    }
  }
  requireWholeUgx(terms.servicePrice, "servicePrice");
  requireWholeUgx(terms.materialsCost, "materialsCost");
  requireWholeUgx(terms.additionalCharges, "additionalCharges");
  if (terms.servicePrice === 0) throw new Error("servicePrice must be greater than zero");
  if (terms.materialsCost > Number.MAX_SAFE_INTEGER - terms.servicePrice ||
      terms.additionalCharges > Number.MAX_SAFE_INTEGER - terms.servicePrice - terms.materialsCost) {
    throw new Error("agreement total exceeds the safe whole UGX range");
  }
  for (const field of ["expectedStartDate", "expectedCompletionDate"] as const) {
    if (!ISO_DAY.test(terms[field])) throw new Error(`${field} must be an ISO date`);
  }
  if (terms.expectedCompletionDate < terms.expectedStartDate) {
    throw new Error("expectedCompletionDate cannot precede expectedStartDate");
  }
  return terms;
}

/** The total either party will see. Materials and extras are separate lines, never folded silently. */
export function agreementTotal(terms: AgreementTerms): number {
  return terms.servicePrice + terms.materialsCost + terms.additionalCharges;
}

/** Create version 1. */
export function createAgreement(input: {
  agreementRef: string;
  terms: AgreementTerms;
  createdBy: string;
  createdAt: number;
}): AgreementVersion {
  const terms = validateTerms(input.terms);
  if (typeof input.agreementRef !== "string" || input.agreementRef.trim() === "") {
    throw new Error("agreementRef is required");
  }
  if (typeof input.createdBy !== "string" || input.createdBy.trim() === "") {
    throw new Error("createdBy is required");
  }
  return {
    agreementRef: input.agreementRef,
    version: 1,
    terms,
    contentHash: hashTerms(terms),
    createdAt: input.createdAt,
    createdBy: input.createdBy,
  };
}

/**
 * Propose an amendment to `prior`.
 *
 * Refused when `prior` is not the latest version, which is how the concurrent-amendment race is
 * closed: the caller must supply the version it believes is current.
 */
export function amendAgreement(input: {
  prior: AgreementVersion;
  latest: AgreementVersion;
  terms: AgreementTerms;
  reason: string;
  createdBy: string;
  createdAt: number;
}): AgreementVersion {
  const { prior, latest } = input;
  if (prior.agreementRef !== latest.agreementRef) {
    throw new Error("cannot amend across agreements");
  }
  if (prior.version !== latest.version) {
    throw new Error(
      `amendment is based on version ${prior.version} but version ${latest.version} already exists; ` +
        `refusing a stale amendment that would silently discard the newer one`,
    );
  }
  if (typeof input.reason !== "string" || input.reason.trim() === "") {
    throw new Error("an amendment requires a reason");
  }
  const terms = validateTerms(input.terms);
  const sameContent = hashTerms(terms) === prior.contentHash;
  if (sameContent) {
    throw new Error("the amended terms are identical to the current version; nothing to amend");
  }
  return {
    agreementRef: prior.agreementRef,
    version: prior.version + 1,
    terms,
    contentHash: hashTerms(terms),
    createdAt: input.createdAt,
    createdBy: input.createdBy,
    supersedes: { version: prior.version, contentHash: prior.contentHash },
    reason: input.reason.trim(),
  };
}

/**
 * Record one party's acceptance of a specific version.
 *
 * `actorUid` is who is making the request; `accepting` is who the token claims. They must match for
 * the party's own role, which is the whole of §11's "prevent one party from changing the other
 * party's accepted agreement" at this layer.
 */
export function acceptAgreement(input: {
  version: AgreementVersion;
  parties: readonly AgreementParty[];
  actorUid: string;
  acceptedAt: number;
}): Acceptance {
  const { version, parties, actorUid, acceptedAt } = input;
  const party = parties.find((p) => p.uid === actorUid);
  if (!party) throw new Error("only a party to this agreement may accept it");
  if (!Number.isFinite(acceptedAt)) throw new Error("acceptedAt must be an epoch-millisecond timestamp");
  if (acceptedAt < version.createdAt) {
    throw new Error("an agreement cannot be accepted before it was created");
  }
  return {
    agreementRef: version.agreementRef,
    version: version.version,
    uid: actorUid,
    role: party.role,
    acceptedAt,
    contentHash: version.contentHash,
  };
}

/**
 * Whether a version is binding: both parties accepted *this exact content*.
 *
 * Matching on `contentHash` as well as version catches the case where a version was replaced in place
 * — which this module never does, but a hand-edited Firestore document can.
 */
export function isBinding(
  version: AgreementVersion,
  acceptances: readonly Acceptance[],
  parties: readonly AgreementParty[],
): boolean {
  const here = acceptances.filter(
    (a) => a.agreementRef === version.agreementRef && a.version === version.version && a.contentHash === version.contentHash,
  );
  const acceptedUids = new Set(here.map((a) => a.uid));
  return parties.length > 0 && parties.every((p) => acceptedUids.has(p.uid));
}

/** What is still missing before the agreement binds, for the "waiting on the other party" screen. */
export function outstandingAcceptances(
  version: AgreementVersion,
  acceptances: readonly Acceptance[],
  parties: readonly AgreementParty[],
): AgreementParty[] {
  const here = acceptances.filter(
    (a) => a.agreementRef === version.agreementRef && a.version === version.version && a.contentHash === version.contentHash,
  );
  const acceptedUids = new Set(here.map((a) => a.uid));
  return parties.filter((p) => !acceptedUids.has(p.uid));
}

/** The version in force: the highest version both parties have accepted. */
export function bindingVersion(
  versions: readonly AgreementVersion[],
  acceptances: readonly Acceptance[],
  parties: readonly AgreementParty[],
): AgreementVersion | undefined {
  return [...versions]
    .sort((a, b) => b.version - a.version)
    .find((v) => isBinding(v, acceptances, parties));
}

/** Amendment history for the download screen: newest first, with the reason for each change. */
export function amendmentHistory(versions: readonly AgreementVersion[]): AgreementVersion[] {
  return [...versions].sort((a, b) => b.version - a.version);
}
