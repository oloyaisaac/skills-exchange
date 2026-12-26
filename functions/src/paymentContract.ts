import { createHash } from "node:crypto";

/** Version of the server-owned collection ledger contract. */
export const PAYMENT_CONTRACT_VERSION = 1 as const;
export const PAYMENT_CURRENCY = "UGX" as const;
export const COLLECTION_PROVIDER = "MTN_MOMO" as const;
export const COLLECTION_PURPOSE = "ESCROW_COLLECTION" as const;

/**
 * Persisted collection lifecycle. `RECONCILED` is deliberately not a provider outcome: it belongs
 * to `reconciliationState`, so a human review can never rewrite what the provider reported.
 */
export const PAYMENT_LIFECYCLE_STATES = [
  "INITIATED",
  "PENDING",
  "SUCCESSFUL",
  "FAILED",
  "EXPIRED",
  "REVERSED",
  "UNKNOWN",
  "NEEDS_RECONCILIATION",
] as const;
export type PaymentLifecycleState = (typeof PAYMENT_LIFECYCLE_STATES)[number];

export const PAYMENT_INITIATION_STATES = ["INITIATED", "ACCEPTED", "UNKNOWN"] as const;
export type PaymentInitiationState = (typeof PAYMENT_INITIATION_STATES)[number];

export const PAYMENT_RECONCILIATION_STATES = ["NOT_REQUIRED", "OPEN", "RECONCILED"] as const;
export type PaymentReconciliationState = (typeof PAYMENT_RECONCILIATION_STATES)[number];

export interface CanonicalCollectionPayment {
  paymentContractVersion: typeof PAYMENT_CONTRACT_VERSION;
  transactionId: string;
  jobId: string;
  /** Authenticated customer/payer UID; retained as `clientUid` for deployed reader compatibility. */
  clientUid: string;
  provider: typeof COLLECTION_PROVIDER;
  providerReferenceId: string;
  amount: number;
  currency: typeof PAYMENT_CURRENCY;
  purpose: typeof COLLECTION_PURPOSE;
  /** Stable for the same job, customer, provider and purpose; client input never selects it. */
  idempotencyKey: string;
  status: PaymentLifecycleState;
  initiationState: PaymentInitiationState;
  reconciliationState: PaymentReconciliationState;
  /** Monotonic append-only event sequence for this record. */
  auditSequence: number;
  createdAt: number;
}

export const PAYMENT_AUDIT_EVENT_KINDS = [
  "COLLECTION_RESERVED",
  "INITIATION_ACCEPTED",
  "INITIATION_UNKNOWN",
  "PROVIDER_STATUS_OBSERVED",
  "PROVIDER_SUCCESS_VERIFIED",
  "PROVIDER_FAILURE_VERIFIED",
] as const;
export type PaymentAuditEventKind = (typeof PAYMENT_AUDIT_EVENT_KINDS)[number];

export interface PaymentAuditEvent {
  paymentContractVersion: typeof PAYMENT_CONTRACT_VERSION;
  sequence: number;
  transactionId: string;
  jobId: string;
  clientUid: string;
  provider: typeof COLLECTION_PROVIDER;
  providerReferenceId: string;
  amount: number;
  currency: typeof PAYMENT_CURRENCY;
  purpose: typeof COLLECTION_PURPOSE;
  idempotencyKey: string;
  kind: PaymentAuditEventKind;
  fromStatus: PaymentLifecycleState | null;
  toStatus: PaymentLifecycleState;
  initiationState: PaymentInitiationState;
  reconciliationState: PaymentReconciliationState;
  reason: string;
  providerStatusCode?: number;
  recordedAt: number;
}

export function isSafeIdentifier(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= 1500 &&
    value !== "." && value !== ".." && value.trim() === value && !/[\/\u0000-\u001f\u007f]/.test(value);
}

export function isPaymentLifecycleState(value: unknown): value is PaymentLifecycleState {
  return typeof value === "string" && PAYMENT_LIFECYCLE_STATES.includes(value as PaymentLifecycleState);
}

export function isPaymentInitiationState(value: unknown): value is PaymentInitiationState {
  return typeof value === "string" && PAYMENT_INITIATION_STATES.includes(value as PaymentInitiationState);
}

export function isPaymentReconciliationState(value: unknown): value is PaymentReconciliationState {
  return typeof value === "string" && PAYMENT_RECONCILIATION_STATES.includes(value as PaymentReconciliationState);
}

export function isPaymentAuditEventKind(value: unknown): value is PaymentAuditEventKind {
  return typeof value === "string" && PAYMENT_AUDIT_EVENT_KINDS.includes(value as PaymentAuditEventKind);
}

/**
 * A deterministic, non-PII key prevents retries from minting a second logical collection attempt.
 * There is intentionally no automatic key expiry: clearing a payment reservation is an audited
 * reconciliation decision, not a timeout policy.
 */
export function collectionIdempotencyKey(jobId: string, clientUid: string): string {
  if (!isSafeIdentifier(jobId) || !isSafeIdentifier(clientUid)) {
    throw new TypeError("A safe job and authenticated customer identity are required for payment idempotency.");
  }
  const digest = createHash("sha256")
    .update([PAYMENT_CONTRACT_VERSION, COLLECTION_PROVIDER, COLLECTION_PURPOSE, jobId, clientUid].join("\0"))
    .digest("hex");
  return `collection_v${PAYMENT_CONTRACT_VERSION}_${digest}`;
}

export function createCollectionPayment(input: {
  transactionId: string;
  providerReferenceId: string;
  jobId: string;
  clientUid: string;
  amount: number;
  createdAt: number;
}): CanonicalCollectionPayment {
  const record: CanonicalCollectionPayment = {
    paymentContractVersion: PAYMENT_CONTRACT_VERSION,
    transactionId: input.transactionId,
    jobId: input.jobId,
    clientUid: input.clientUid,
    provider: COLLECTION_PROVIDER,
    providerReferenceId: input.providerReferenceId,
    amount: input.amount,
    currency: PAYMENT_CURRENCY,
    purpose: COLLECTION_PURPOSE,
    idempotencyKey: collectionIdempotencyKey(input.jobId, input.clientUid),
    status: "INITIATED",
    initiationState: "INITIATED",
    reconciliationState: "NOT_REQUIRED",
    auditSequence: 1,
    createdAt: input.createdAt,
  };
  if (!isCanonicalCollectionPayment(record)) {
    throw new TypeError("Collection does not satisfy the versioned UGX payment contract.");
  }
  return record;
}

/** Strict reader for new-contract rows; no coercion of identity, amounts, currency or state. */
export function isCanonicalCollectionPayment(value: unknown): value is CanonicalCollectionPayment {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const row = value as Record<string, unknown>;
  if (row.paymentContractVersion !== PAYMENT_CONTRACT_VERSION ||
      !isSafeIdentifier(row.transactionId) ||
      !isSafeIdentifier(row.jobId) ||
      !isSafeIdentifier(row.clientUid) ||
      row.provider !== COLLECTION_PROVIDER ||
      !isSafeIdentifier(row.providerReferenceId)) return false;
  return typeof row.amount === "number" && Number.isSafeInteger(row.amount) && row.amount > 0 &&
    row.currency === PAYMENT_CURRENCY &&
    row.purpose === COLLECTION_PURPOSE &&
    row.idempotencyKey === collectionIdempotencyKey(row.jobId, row.clientUid) &&
    isPaymentLifecycleState(row.status) &&
    isPaymentInitiationState(row.initiationState) &&
    isPaymentReconciliationState(row.reconciliationState) &&
    typeof row.auditSequence === "number" && Number.isSafeInteger(row.auditSequence) && row.auditSequence >= 1 &&
    typeof row.createdAt === "number" && Number.isSafeInteger(row.createdAt) && row.createdAt > 0;
}

/** Automated provider checks may advance only unresolved states; terminal outcomes are immutable. */
export function mayApplyProviderStateTransition(
  from: PaymentLifecycleState,
  to: PaymentLifecycleState,
): boolean {
  if (from === to) return true;
  const unresolved = from === "INITIATED" || from === "PENDING" || from === "UNKNOWN";
  if (!unresolved) return false;
  return to === "PENDING" || to === "SUCCESSFUL" || to === "FAILED" ||
    to === "UNKNOWN" || to === "NEEDS_RECONCILIATION";
}

export function paymentAuditEventId(sequence: number): string {
  if (!Number.isSafeInteger(sequence) || sequence < 1) {
    throw new TypeError("Payment audit sequence must be a positive safe integer.");
  }
  return `event_${String(sequence).padStart(10, "0")}`;
}

export function buildPaymentAuditEvent(
  payment: CanonicalCollectionPayment,
  input: {
    sequence: number;
    kind: PaymentAuditEventKind;
    fromStatus: PaymentLifecycleState | null;
    toStatus: PaymentLifecycleState;
    initiationState: PaymentInitiationState;
    reconciliationState: PaymentReconciliationState;
    reason: string;
    recordedAt: number;
    providerStatusCode?: number;
  },
): PaymentAuditEvent {
  if (!isCanonicalCollectionPayment(payment) || !Number.isSafeInteger(input.sequence) ||
      input.sequence < 1 || input.sequence !== payment.auditSequence || !isPaymentAuditEventKind(input.kind) ||
      !isPaymentLifecycleState(input.toStatus) ||
      (input.fromStatus !== null && !isPaymentLifecycleState(input.fromStatus)) ||
      !isPaymentInitiationState(input.initiationState) ||
      !isPaymentReconciliationState(input.reconciliationState) ||
      typeof input.reason !== "string" || input.reason.length < 1 || input.reason.length > 120 ||
      !Number.isSafeInteger(input.recordedAt) || input.recordedAt <= 0 ||
      (input.providerStatusCode !== undefined &&
        (!Number.isInteger(input.providerStatusCode) || input.providerStatusCode < 100 || input.providerStatusCode > 599))) {
    throw new TypeError("Payment audit event is invalid.");
  }
  return {
    paymentContractVersion: PAYMENT_CONTRACT_VERSION,
    sequence: input.sequence,
    transactionId: payment.transactionId,
    jobId: payment.jobId,
    clientUid: payment.clientUid,
    provider: payment.provider,
    providerReferenceId: payment.providerReferenceId,
    amount: payment.amount,
    currency: payment.currency,
    purpose: payment.purpose,
    idempotencyKey: payment.idempotencyKey,
    kind: input.kind,
    fromStatus: input.fromStatus,
    toStatus: input.toStatus,
    initiationState: input.initiationState,
    reconciliationState: input.reconciliationState,
    reason: input.reason,
    ...(input.providerStatusCode === undefined ? {} : { providerStatusCode: input.providerStatusCode }),
    recordedAt: input.recordedAt,
  };
}
