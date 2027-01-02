// INT-012: a data subject's right to RECTIFICATION.
//
// The platform shipped export (`exportMyData`) and erasure (`deleteMyAccount`) and nothing in between,
// which is the gap a user actually hits: the record is wrong, and deleting it is not the answer. A
// misspelt legal name on a KYC record, a phone number that was ported, a district that changed -- none
// of those are fixed by exporting the wrong data or destroying an account that has jobs and reviews on
// it, and until now the only routes were an operator's inbox or the support form.
//
// A correction is NOT a direct write. The fields people most need to correct are the ones that must not
// be self-served: a KYC legal name proves who someone is, and a verified phone number is what a payout
// is sent against. A client that could rewrite those could redirect another person's money by editing
// the destination. So a correction is a REQUEST with an audit trail, decided by an operator, and the
// original value is kept in the record -- a correction that overwrites the thing it corrected destroys
// the evidence that it was wrong.

/**
 * Fields that may be corrected by request.
 *
 * An ALLOWLIST. The alternative -- "any field except the ones we thought of" -- grows a hole every time
 * somebody adds a field with a name nothing anticipated. Each entry here is data whose correct value the
 * subject is the authority on, and whose wrong value is a clerical error rather than a claim about the
 * world: a name, a way to reach them, where they are.
 */
export const CORRECTABLE_FIELDS = [
  "fullName",
  "phoneNumber",
  "email",
  "district",
  "neighborhood",
] as const;
export type CorrectableField = (typeof CORRECTABLE_FIELDS)[number];

/**
 * Fields that are deliberately NOT correctable here, and why. Kept as data so the refusal can be
 * explained to the person rather than surfacing as "invalid field".
 */
export const UNCORRECTABLE_FIELDS: Readonly<Record<string, string>> = {
  kycStatus: "verification is re-run, not edited; submit the document again",
  isActivated: "activation is decided by the verification review, not by the account holder",
  isSuspended: "suspensions are lifted by an operator, never by the suspended account",
  role: "roles are assigned by an operator; a correction cannot escalate an account",
  uid: "the account id is immutable; it is what every record is keyed by",
  createdAt: "the account's creation time is a fact about the past, not a value to correct",
};

export const CORRECTION_REQUEST_STATUSES = [
  "OPEN",
  "APPROVED",
  "REJECTED",
  "WITHDRAWN",
] as const;
export type CorrectionRequestStatus = (typeof CORRECTION_REQUEST_STATUSES)[number];

/** The longest a requested value may be. Long enough for a real name, short enough not to be storage. */
export const MAX_CORRECTED_VALUE_LENGTH = 200;

export interface CorrectionRequest {
  /** Deterministic: one OPEN request per (uid, field), so a person cannot queue ten edits to one field. */
  requestId: string;
  uid: string;
  field: CorrectableField;
  /** What was there when the request was made. Preserved so a decision can be reviewed against it. */
  currentValue: string;
  /** What the person says it should be. */
  requestedValue: string;
  /** Why the record is wrong. Required: a correction with no explanation cannot be assessed. */
  explanation: string;
  status: CorrectionRequestStatus;
  createdAt: number;
  /** Epoch ms after which the request is overdue against the DSAR window. */
  dueAt: number;
  decidedAt?: number;
  decidedBy?: string;
  decisionReason?: string;
}

/** One OPEN request per (uid, field): the id is derived, so a duplicate is a no-op rather than a queue. */
export function correctionRequestId(uid: string, field: string): string {
  if (!uid) throw new Error("a correction request needs a uid");
  if (!field) throw new Error("a correction request needs a field");
  // The uid and field are both restricted enough to concatenate, but the separator is spelled out so a
  // future field containing "_" cannot collide two different requests.
  return `${uid}__correct__${field}`;
}

export interface CorrectionInput {
  uid: string;
  field: string;
  currentValue: unknown;
  requestedValue: unknown;
  explanation: unknown;
  now: number;
  /** Days before the request is overdue. Supplied so the caller owns the DSAR policy, not this module. */
  slaDays: number;
}

/**
 * Validate and build a correction request. Refuses the shapes that make the record useless.
 *
 * The refusals are the feature: a request that names a field nothing can correct, that proposes the
 * value already stored, or that offers no explanation would reach an operator as work that cannot be
 * acted on, and each one costs the person another round trip to discover.
 */
export function createCorrectionRequest(input: CorrectionInput): CorrectionRequest {
  const uid = typeof input.uid === "string" ? input.uid.trim() : "";
  if (!uid) throw new Error("a correction request needs a uid");

  const field = typeof input.field === "string" ? input.field.trim() : "";
  if (!field) throw new Error("a correction request needs a field");
  if (Object.prototype.hasOwnProperty.call(UNCORRECTABLE_FIELDS, field)) {
    throw new Error(`${field} cannot be corrected: ${UNCORRECTABLE_FIELDS[field]}`);
  }
  if (!(CORRECTABLE_FIELDS as readonly string[]).includes(field)) {
    throw new Error(`unknown field: ${String(input.field)}`);
  }

  // A number is a legitimate stored value (a district id), so it is rendered rather than rejected;
  // an object or an array is not a value anybody typed and is refused.
  const render = (value: unknown, what: string): string => {
    if (value === null || value === undefined) return "";
    if (typeof value === "object") throw new Error(`${what} must be a single value, not a structure`);
    return String(value).trim();
  };
  const currentValue = render(input.currentValue, "the current value");
  const requestedValue = render(input.requestedValue, "the requested value");

  if (!requestedValue) throw new Error("a correction request needs the value it should be");
  if (requestedValue.length > MAX_CORRECTED_VALUE_LENGTH) {
    throw new Error(`a corrected value may not exceed ${MAX_CORRECTED_VALUE_LENGTH} characters`);
  }
  // A "correction" to the value already stored is not a correction. Accepting it would fill the queue
  // with requests whose only possible resolution is "no change", and the person would wait for it.
  if (requestedValue === currentValue) {
    throw new Error("the requested value is already stored; there is nothing to correct");
  }

  const explanation = typeof input.explanation === "string" ? input.explanation.trim() : "";
  if (!explanation) {
    throw new Error("a correction request needs an explanation of what is wrong");
  }

  if (!Number.isFinite(input.now)) throw new Error("a correction request needs a timestamp");
  if (!Number.isFinite(input.slaDays) || input.slaDays <= 0) {
    throw new Error("a correction request needs a positive SLA in days");
  }

  return {
    requestId: correctionRequestId(uid, field),
    uid,
    field: field as CorrectableField,
    currentValue,
    requestedValue,
    explanation,
    status: "OPEN",
    createdAt: input.now,
    dueAt: input.now + input.slaDays * 24 * 60 * 60 * 1000,
  };
}

/**
 * Whether a request may be decided by this person at this moment.
 *
 * Two rules, and the second is the one worth writing down. An OPEN request can only be decided once --
 * deciding a decided request would let an operator reverse an audit trail without a trace. And the
 * person who asked cannot decide their own request: a correction is reviewed because the field is one
 * the account holder is not trusted to change unilaterally, so letting them approve it is the same
 * self-service write this module exists to prevent.
 */
export function canDecideCorrection(
  request: CorrectionRequest,
  input: { decidedBy: string; now: number },
): { ok: true } | { ok: false; reason: string } {
  if (request.status !== "OPEN") {
    return { ok: false, reason: `this request is already ${request.status.toLowerCase()}` };
  }
  if (!input.decidedBy || input.decidedBy.trim() === "") {
    return { ok: false, reason: "a decision must record who made it" };
  }
  if (input.decidedBy === request.uid) {
    return { ok: false, reason: "the person who asked for a correction cannot decide it" };
  }
  if (!Number.isFinite(input.now)) {
    return { ok: false, reason: "a decision needs a timestamp" };
  }
  return { ok: true };
}

/** Whether the DSAR window has been missed. Reported, never used to auto-close: silence is not a decision. */
export function isOverdue(request: CorrectionRequest, now: number): boolean {
  if (request.status !== "OPEN") return false;
  return Number.isFinite(now) && now > request.dueAt;
}

/**
 * Apply an APPROVED correction to a document, returning the patch to write.
 *
 * Returns a patch rather than writing, so the caller owns Firestore and this stays testable. Refuses to
 * produce a patch for anything that is not an approved request -- the guard belongs next to the
 * transformation, because a caller that forgets it would apply an undecided request.
 */
export function correctionPatch(
  request: CorrectionRequest,
  doc: Record<string, unknown>,
): Record<string, unknown> {
  if (request.status !== "APPROVED") {
    throw new Error(`cannot apply a correction that is ${request.status.toLowerCase()}`);
  }
  const present = Object.prototype.hasOwnProperty.call(doc, request.field)
    ? String(doc[request.field] ?? "").trim()
    : "";
  // The value must be what the request was made against. If it changed while the request was open --
  // the person edited it themselves, or another operator did -- approving would silently overwrite a
  // value nobody reviewed.
  if (present !== request.currentValue) {
    throw new Error(
      `the stored ${request.field} changed while this request was open ` +
        `(requested against "${request.currentValue}", now "${present}"); re-review it`
    );
  }
  return { [request.field]: request.requestedValue, correctedAt: request.decidedAt ?? request.createdAt };
}
