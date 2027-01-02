/**
 * PAY-002: trusted backend confirmation of a MoMo collection (sandbox only).
 *
 * This is the *pure core* of the confirmation trust boundary. Like `momoCollection.ts`
 * it imports nothing from `firebase-admin` / `firebase-functions` / `axios`, so every
 * security decision here is unit-testable with `node --test` and injected fakes
 * (`functions/test/momoConfirmation.test.mjs`), and no rule can be bypassed by a
 * different caller in `index.ts`.
 *
 * Provider contract this module implements (verified against the official MTN MoMo
 * API documentation, 2026-10-14 — NOT guessed):
 *   - Status of a RequestToPay is obtained by
 *       GET {baseUrl}/collection/v1_0/requesttopay/{referenceId}
 *     authenticated with the platform's own Bearer token + subscription key.
 *     HTTP 200 carries `status` in {PENDING, SUCCESSFUL, FAILED} plus optional
 *     `amount`, `currency`, `externalId` and `financialTransactionId`.
 *     HTTP 404 means the reference is unknown to the provider.
 *   - MTN callbacks (X-Callback-Url on the initiation POST) are delivered as a plain
 *     POST of the transaction result. MTN documents NO callback authentication — no
 *     HMAC, no signature header, no shared secret, no mTLS. A callback body is
 *     therefore ALWAYS UNTRUSTED: this module never reads a status, amount, job or
 *     user value from it. Authenticity is established exclusively by re-querying the
 *     provider status API with the platform's credentials (pull-to-verify). See
 *     DECISIONS.md D-2026-10-14-1.
 *
 * Trust rules enforced here:
 *  1. The stored `momo_transactions` record is authoritative for jobId, clientUid,
 *     amount and currency. Nothing a client or a callback supplies can override it.
 *  2. Only a provider 200 with status SUCCESSFUL — with an amount/currency consistent
 *     with the stored record and an exact externalId/jobId match — may decide that escrow may
 *     be locked. Missing reference evidence is unknown, not permission to waive the binding.
 *  3. Provider timeouts, network errors, 5xx and malformed bodies NEVER become
 *     SUCCESSFUL. A malformed body becomes UNKNOWN (needs attention); an unreachable
 *     provider produces UNKNOWN with the check error.
 *  4. Terminal states (SUCCESSFUL / FAILED / NEEDS_RECONCILIATION) are immutable from
 *     this path: replays and contradicting later reports are recorded as no-ops, so a
 *     webhook replay can never corrupt a final state.
 *  5. Provider success and an eligible escrow lock are committed in one Firestore
 *     transaction, against the stored record's job binding and unchanged revision.
 */

import type { MomoConfig } from "./momoCollection";
import { PAYMENT_LIFECYCLE_STATES, isCanonicalCollectionPayment, type PaymentLifecycleState } from "./paymentContract";
import { hasVerifiedCollectionSuccess, hasRecordedEscrowApplication } from "./collectionEvidence";


/**
 * Confirmation state vocabulary. Explicitly includes UNKNOWN and NEEDS_RECONCILIATION
 * so that "we could not verify" and "provider and backend disagree" are first-class
 * states instead of a fabricated PENDING or SUCCESSFUL.
 */
export type ConfirmationStatus = PaymentLifecycleState;

/** Provider-query terminal states and a reconciliation hold are immutable on this automated path. */
export const TERMINAL_CONFIRMATION_STATUSES: readonly string[] = [
  "SUCCESSFUL",
  "FAILED",
  "EXPIRED",
  "REVERSED",
  "NEEDS_RECONCILIATION",
];

/** Only known collection states may enter automatic confirmation. Never coerce durable state. */
function readStoredConfirmationStatus(value: unknown): ConfirmationStatus | null {
  if (typeof value !== "string") return null;
  const status = value.trim().toUpperCase();
  return PAYMENT_LIFECYCLE_STATES.includes(status as PaymentLifecycleState)
    ? status as ConfirmationStatus : null;
}

/** Escrow states that mean funds are already (or were) locked — locking again is refused. */
export const FUNDED_ESCROW_STATUSES: readonly string[] = [
  "FUNDS_LOCKED_IN_ESCROW",
  "RELEASED_TO_WORKER",
  "REFUNDED",
];

/** The subset of a `momo_transactions` document the confirmation path trusts. */
export interface StoredCollectionRecord {
  transactionId: string;
  provider?: unknown;
  providerReferenceId: string;
  jobId: string;
  clientUid: string;
  amount: number;
  currency: string;
  status: string;
  /** Versioned identity, purpose and lifecycle fields; absent only on pre-contract legacy rows. */
  paymentContractVersion?: unknown;
  purpose?: unknown;
  idempotencyKey?: unknown;
  initiationState?: unknown;
  reconciliationState?: unknown;
  auditSequence?: unknown;
  createdAt?: unknown;
  /** Set (millis or sentinel) once escrow has been locked for this transaction. */
  escrowLockedAt?: number | null;
  /** Server-written version of monetary-evidence checks; absent on old success records. */
  successEvidenceVersion?: unknown;
  /** Server-written version of the provider externalId == stored jobId check. */
  jobReferenceEvidenceVersion?: unknown;
  /** Exact externalId returned by the authenticated provider status query. */
  providerExternalId?: unknown;
  /** Server-written provider failure evidence; a status spelling alone is not authoritative. */
  failureEvidenceVersion?: unknown;
  providerStatusEvidenceVersion?: unknown;
  expirationEvidenceVersion?: unknown;
  reversalEvidenceVersion?: unknown;
  /** Internal Firestore snapshot revision used for optimistic concurrency, not client input. */
  revision?: string | null;
}

/**
 * Result of the authenticated provider status query. `kind` distinguishes a genuine
 * provider answer from every failure mode so none of them can be mistaken for success.
 */
export type ProviderStatusQueryResult =
  | {
      kind: "ok";
      statusCode: 200;
      status: "PENDING" | "SUCCESSFUL" | "FAILED";
      amount?: string | number | null;
      currency?: string | null;
      externalId?: string | null;
      financialTransactionId?: string | null;
    }
  | { kind: "not_found"; statusCode: 404 }
  | { kind: "malformed"; statusCode: number }
  | { kind: "provider_error"; statusCode?: number; error?: string }
  | { kind: "provider_timeout"; error?: string };

const PROVIDER_STATUS_VALUES = ["PENDING", "SUCCESSFUL", "FAILED"];

/**
 * Purely interpret an HTTP response from the provider status endpoint. Never throws;
 * an uninterpretable body is `malformed`, never a status guess.
 */
export function parseProviderStatusResponse(statusCode: number, body: unknown): ProviderStatusQueryResult {
  if (statusCode === 404) {
    return { kind: "not_found", statusCode: 404 };
  }
  if (statusCode !== 200) {
    return { kind: "provider_error", statusCode };
  }
  if (!body || typeof body !== "object") {
    return { kind: "malformed", statusCode };
  }
  const b = body as Record<string, unknown>;
  const rawStatus = typeof b.status === "string" ? b.status.trim().toUpperCase() : "";
  if (!PROVIDER_STATUS_VALUES.includes(rawStatus)) {
    return { kind: "malformed", statusCode };
  }
  // Optional verification fields: only surface them when well-formed; a present but
  // unparseable amount makes the whole body malformed (we refuse to verify what we
  // cannot read). Check decimal digits BEFORE Number conversion: binary64 can round a nonzero
  // fraction (e.g. 50000.000000000001) to a whole shilling. UGX evidence permits only whole units;
  // zero-only fractional digits preserve the provider's whole-UGX decimal-string format.
  let amount: string | number | null = null;
  if (b.amount !== undefined && b.amount !== null && b.amount !== "") {
    if (typeof b.amount !== "number" &&
        (typeof b.amount !== "string" || !/^\d+(?:\.0+)?$/.test(b.amount))) {
      return { kind: "malformed", statusCode };
    }
    const n = Number(b.amount);
    if (!Number.isSafeInteger(n) || n <= 0) {
      return { kind: "malformed", statusCode };
    }
    amount = n;
  }
  return {
    kind: "ok",
    statusCode: 200,
    status: rawStatus as "PENDING" | "SUCCESSFUL" | "FAILED",
    amount,
    currency: typeof b.currency === "string" && b.currency ? b.currency : null,
    externalId: typeof b.externalId === "string" && b.externalId ? b.externalId : null,
    financialTransactionId:
      typeof b.financialTransactionId === "string" && b.financialTransactionId
        ? b.financialTransactionId
        : null,
  };
}

export interface ConfirmationDecision {
  newStatus: ConfirmationStatus;
  action: "none" | "update_status" | "update_status_and_record_failure" | "update_status_and_lock_escrow";
  reason: string;
}

/**
 * Decide what a provider query result means for a stored transaction.
 *
 * The caller must pass a NON-terminal stored record (terminal records short-circuit in
 * `verifyAndConfirmCollection`), but this function still defends against a terminal
 * record so a direct call can never corrupt a final state either.
 */
export function decideConfirmation(input: {
  stored: StoredCollectionRecord;
  provider: ProviderStatusQueryResult;
}): ConfirmationDecision {
  const storedStatus = readStoredConfirmationStatus(input.stored.status);
  if (!storedStatus) {
    return { newStatus: "NEEDS_RECONCILIATION", action: "none", reason: "invalid_stored_status" };
  }

  if (TERMINAL_CONFIRMATION_STATUSES.includes(storedStatus)) {
    // Immutable final states. A repeated confirmation is a no-op; a contradicting
    // provider answer is NOT applied here — it would require manual reconciliation,
    // which is deliberately outside this automated path.
    return {
      newStatus: storedStatus as ConfirmationStatus,
      action: "none",
      reason: storedStatus === "SUCCESSFUL" ? "already_confirmed" : "terminal_state_preserved",
    };
  }

  if (input.stored.paymentContractVersion !== undefined && input.stored.paymentContractVersion !== null &&
      (input.stored.paymentContractVersion !== 1 || !isCanonicalCollectionPayment(input.stored))) {
    return { newStatus: "NEEDS_RECONCILIATION", action: "none", reason: "invalid_payment_contract" };
  }
  if (input.stored.provider != null && input.stored.provider !== "MTN_MOMO") {
    return { newStatus: "NEEDS_RECONCILIATION", action: "update_status", reason: "invalid_stored_provider" };
  }
  if (typeof input.stored.jobId !== "string" || !input.stored.jobId.trim() || input.stored.jobId.includes("/")) {
    return { newStatus: "NEEDS_RECONCILIATION", action: "update_status", reason: "invalid_stored_job_reference" };
  }
  if (typeof input.stored.clientUid !== "string" || !input.stored.clientUid.trim() || input.stored.clientUid.includes("/")) {
    return { newStatus: "NEEDS_RECONCILIATION", action: "update_status", reason: "invalid_stored_customer_reference" };
  }
  const p = input.provider;
  if (p.kind === "provider_timeout" || p.kind === "provider_error") {
    // Unreachable provider is unknown; no proof a request was delivered or payment failed.
    return { newStatus: "UNKNOWN", action: "update_status", reason: "provider_unreachable" };
  }
  if (p.kind === "malformed") {
    // We received something we cannot interpret: the status is genuinely unknown.
    return { newStatus: "UNKNOWN", action: "update_status", reason: "malformed_provider_response" };
  }
  if (p.kind === "not_found") {
    // The provider does not recognise our reference — never treat as anything but unknown.
    return { newStatus: "UNKNOWN", action: "update_status", reason: "provider_unknown_reference" };
  }

  // Provider gave a definite answer (p.kind === "ok").
  if (p.status === "PENDING") {
    return { newStatus: "PENDING", action: "update_status", reason: "provider_pending" };
  }
  if (p.status === "FAILED") {
    if (!Number.isSafeInteger(input.stored.amount) || input.stored.amount <= 0 || input.stored.currency !== "UGX") {
      return { newStatus: "NEEDS_RECONCILIATION", action: "update_status", reason: "invalid_stored_amount_or_currency" };
    }
    if (p.amount !== null && p.amount !== undefined &&
        ((typeof p.amount !== "number" && (typeof p.amount !== "string" || !/^\d+(?:\.0+)?$/.test(p.amount))) ||
          !Number.isSafeInteger(Number(p.amount)) || Number(p.amount) <= 0)) {
      return { newStatus: "UNKNOWN", action: "update_status", reason: "invalid_provider_amount" };
    }
    if (p.amount !== null && p.amount !== undefined && Number(p.amount) !== input.stored.amount) {
      return { newStatus: "NEEDS_RECONCILIATION", action: "update_status", reason: "amount_mismatch" };
    }
    if (p.currency != null && p.currency !== input.stored.currency) {
      return { newStatus: "NEEDS_RECONCILIATION", action: "update_status", reason: "currency_mismatch" };
    }
    if (p.externalId != null && p.externalId !== input.stored.jobId) {
      return { newStatus: "NEEDS_RECONCILIATION", action: "update_status", reason: "external_id_mismatch" };
    }
    return { newStatus: "FAILED", action: "update_status_and_record_failure", reason: "provider_failed" };
  }

  // A success status without both monetary fields cannot establish the amount collected. Keep
  // it nonterminal for later checking, rather than locking or asserting the provider did not pay.
  if (p.amount == null || !p.currency) {
    return { newStatus: "UNKNOWN", action: "update_status", reason: "incomplete_provider_evidence" };
  }
  // Repeat the lexical check here: injected/alternative adapters must not bypass the HTTP parser.
  // No rounding is allowed to manufacture a match against the stored integer amount.
  if ((typeof p.amount !== "number" &&
       (typeof p.amount !== "string" || !/^\d+(?:\.0+)?$/.test(p.amount))) ||
      !Number.isSafeInteger(Number(p.amount)) || Number(p.amount) <= 0) {
    return { newStatus: "UNKNOWN", action: "update_status", reason: "invalid_provider_amount" };
  }
  if (!Number.isSafeInteger(input.stored.amount) || input.stored.amount <= 0 || input.stored.currency !== "UGX") {
    return { newStatus: "NEEDS_RECONCILIATION", action: "update_status", reason: "invalid_stored_amount_or_currency" };
  }
  // RequestToPay sends this job id as externalId. A query by provider reference alone must not
  // silently waive the echoed job binding. Missing/unusable evidence stays recoverably unknown;
  // a contradictory reference or malformed stored binding requires explicit reconciliation.
  const jobId = input.stored.jobId;
  if (typeof jobId !== "string" || !jobId.trim() || jobId.includes("/")) {
    return { newStatus: "NEEDS_RECONCILIATION", action: "update_status", reason: "invalid_stored_job_reference" };
  }
  if (typeof p.externalId !== "string" || !p.externalId.trim()) {
    return { newStatus: "UNKNOWN", action: "update_status", reason: "incomplete_provider_reference" };
  }
  if (p.externalId !== jobId) {
    return { newStatus: "NEEDS_RECONCILIATION", action: "update_status", reason: "external_id_mismatch" };
  }
  // p.status === "SUCCESSFUL": verify against the STORED record before believing it.
  if (p.currency !== input.stored.currency) {
    return {
      newStatus: "NEEDS_RECONCILIATION",
      action: "update_status",
      reason: "currency_mismatch",
    };
  }
  if (p.amount !== null && p.amount !== undefined && Number(p.amount) !== Number(input.stored.amount)) {
    // A manipulated or divergent amount must never fund escrow; the STORED amount
    // remains the platform's truth and the discrepancy is flagged for manual work.
    return {
      newStatus: "NEEDS_RECONCILIATION",
      action: "update_status",
      reason: "amount_mismatch",
    };
  }
  return {
    newStatus: "SUCCESSFUL",
    action: "update_status_and_lock_escrow",
    reason: "provider_confirmed",
  };
}

export type StatusQueryAuthz =
  | { ok: true }
  | { ok: false; code: "unauthenticated" | "not_found" | "permission_denied"; message: string };

/**
 * Authorize a user-facing status query against the STORED transaction binding.
 * A caller may only ever see/query a transaction whose stored `clientUid` is their own
 * authenticated uid; a caller can never successfully name another user's transaction.
 */
export function authorizeStatusQuery(input: {
  callerUid: string | null;
  stored: StoredCollectionRecord | null;
}): StatusQueryAuthz {
  if (!input.callerUid) {
    return { ok: false, code: "unauthenticated", message: "Authentication required to query a payment status." };
  }
  if (!input.stored) {
    return { ok: false, code: "not_found", message: "Transaction not found." };
  }
  if (input.stored.clientUid !== input.callerUid) {
    return {
      ok: false,
      code: "permission_denied",
      message: "You may only query the status of your own payment.",
    };
  }
  return { ok: true };
}

/**
 * Extract the ONLY value this backend will read from an untrusted callback body: a
 * reference hint used to locate an already-stored transaction. Every other field
 * (status, amount, jobId, userId, ...) is deliberately ignored — MTN callbacks carry
 * no authentication, so nothing in the body is evidence of anything.
 */
export function extractCallbackReferenceHint(body: unknown): string | null {
  if (!body || typeof body !== "object") return null;
  const b = body as Record<string, unknown>;
  // MTN's documented callback payload carries the `referenceId` that was sent as
  // X-Reference-Id (our providerReferenceId). `transactionRef` is accepted as a
  // legacy alias so a previously-registered integration keeps working.
  const ref =
    typeof b.referenceId === "string" && b.referenceId.trim()
      ? b.referenceId.trim()
      : typeof b.transactionRef === "string" && b.transactionRef.trim()
        ? b.transactionRef.trim()
        : null;
  return ref;
}

/** Human/UI-facing message for each confirmation state. */
export function confirmationMessageFor(status: ConfirmationStatus): string {
  switch (status) {
    case "INITIATED":
      return "The payment request was reserved but provider acceptance is not recorded yet. Funds are NOT in escrow; do not retry.";
    case "PENDING":
      return "The provider has not confirmed the payment yet. Approve the prompt on the payer's handset; funds are NOT in escrow.";
    case "SUCCESSFUL":
      return "Payment confirmed by the provider. Funds are locked in escrow.";
    case "FAILED":
      return "The provider reported this attempt as failed. Review the payment history before retrying.";
    case "EXPIRED":
      return "The provider reported this payment as expired. Verify the record before starting another attempt.";
    case "REVERSED":
      return "A provider reversal was recorded. Reconcile the resulting balance before any further money movement.";
    case "UNKNOWN":
      return "The provider status could not be verified. Do NOT treat this payment as received; it needs attention.";
    case "NEEDS_RECONCILIATION":
      return "This payment needs manual reconciliation. Do not retry until its history is reviewed.";
  }
}

/** The fail-closed sandbox configuration shape produced by `loadMomoConfig`. */
export type MomoConfigLike = MomoConfig;


/** Dependencies injected by `index.ts` (real Admin SDK + axios). All fake-able in tests. */
export interface ConfirmationDeps {
  /** Wall-clock millis for recorded check timestamps. */
  now(): number;
  /**
   * The fail-closed sandbox configuration loader (`loadMomoConfig` in `index.ts` and
   * in the tests). Injected — not imported — so this module keeps zero runtime
   * imports and every path here stays unit-testable.
   */
  loadConfig(env: Record<string, string | undefined>): MomoConfigLike | { error: string };
  /** Load the durable transaction record by platform reference (doc id or providerReferenceId). */
  loadStoredTransaction(ref: string): Promise<StoredCollectionRecord | null>;
  /**
   * Explicit server-composition gate. Must be true before this pure core may request provider status;
   * omission or false keeps collection verification unavailable.
   */
  providerStatusQueryEnabled: boolean;
  /** Exchange API user credentials for a short-lived bearer token (server-side only). */
  acquireToken(config: MomoConfigLike): Promise<{ ok: true; token: string } | { ok: false; error: string }>;
  /** Authenticated provider status query for the stored provider reference id. */
  queryProviderStatus(
    config: MomoConfigLike,
    token: string,
    providerReferenceId: string
  ): Promise<ProviderStatusQueryResult>;
  /** Apply only if the record is still the exact non-terminal snapshot used for the query. */
  updateTransaction(stored: StoredCollectionRecord, patch: Record<string, unknown>): Promise<boolean>;
  /** Atomically persist provider success and, when eligible, lock escrow. */
  commitSuccess(stored: StoredCollectionRecord, patch: Record<string, unknown>): Promise<
    { applied: false } | { applied: true; locked: boolean; reason: string }
  >;
  /** Atomically persist independently verified provider failure; it never mutates escrow. */
  commitFailure(stored: StoredCollectionRecord, patch: Record<string, unknown>): Promise<
    { applied: false } | { applied: true }
  >;
}

export interface ConfirmInput {
  transactionRef: string;
  env: Record<string, string | undefined>;
}

export type ConfirmationOutcome =
  | {
      ok: true;
      transactionRef: string;
      status: ConfirmationStatus;
      escrowLocked: boolean;
      escrowLockReason: string;
      message: string;
    }
  | {
      ok: false;
      error: { code: "unknown_reference" | "config_error" | "token_error" | "internal_error" | "provider_verification_disabled"; message: string };
    };

/**
 * Verify and, only if the provider itself confirms success, advance a stored
 * collection. Idempotent: a terminal stored record short-circuits with its final
 * state and no provider call, no update and no escrow write. Fails closed: missing
 * sandbox config, token failures, provider errors, timeouts and malformed responses
 * all leave the record non-successful.
 */
export async function verifyAndConfirmCollection(
  input: ConfirmInput,
  deps: ConfirmationDeps
): Promise<ConfirmationOutcome> {
  const stored = await deps.loadStoredTransaction(input.transactionRef);
  if (!stored) {
    return {
      ok: false,
      error: { code: "unknown_reference", message: "Transaction not found." },
    };
  }

  const storedStatus = readStoredConfirmationStatus(stored.status);
  if (!storedStatus) {
    // FULL-060: no automatic transition is defined from an unknown or malformed state. Preserve
    // the original evidence rather than manufacture a terminal success or rewrite it as pending.
    // This is a read-only reconciliation response, not a persisted hold or history migration.
    return { ok: true, transactionRef: stored.transactionId, status: "NEEDS_RECONCILIATION",
      escrowLocked: false, escrowLockReason: "invalid_stored_status",
      message: "The recorded collection state needs reconciliation. Do not retry payment." };
  }
  if (stored.paymentContractVersion !== undefined && stored.paymentContractVersion !== null &&
      (stored.paymentContractVersion !== 1 || !isCanonicalCollectionPayment(stored))) {
    return { ok: true, transactionRef: stored.transactionId, status: "NEEDS_RECONCILIATION",
      escrowLocked: false, escrowLockReason: "invalid_payment_contract",
      message: "The stored payment contract is incomplete or unsupported. Do not retry; reconcile this record." };
  }
  const terminalEvidence = stored as StoredCollectionRecord;
  if (TERMINAL_CONFIRMATION_STATUSES.includes(storedStatus)) {
    // A FAILED spelling alone does not prove non-payment. Only the dedicated provider-query writer
    // sets both evidence markers; historical/unversioned failures remain reconciliation cases.
    if (storedStatus === "FAILED" &&
        (terminalEvidence.failureEvidenceVersion !== 1 || terminalEvidence.providerStatusEvidenceVersion !== 1)) {
      return { ok: true, transactionRef: stored.transactionId, status: "NEEDS_RECONCILIATION",
        escrowLocked: false, escrowLockReason: "historical_failure_unverified",
        message: "The recorded failure needs reconciliation. Do not assume nothing was collected or retry payment." };
    }
    if (storedStatus === "EXPIRED" && terminalEvidence.expirationEvidenceVersion !== 1) {
      return { ok: true, transactionRef: stored.transactionId, status: "NEEDS_RECONCILIATION",
        escrowLocked: false, escrowLockReason: "historical_expiry_unverified",
        message: "The recorded expiry needs independent verification. Do not retry payment." };
    }
    if (storedStatus === "REVERSED" && terminalEvidence.reversalEvidenceVersion !== 1) {
      return { ok: true, transactionRef: stored.transactionId, status: "NEEDS_RECONCILIATION",
        escrowLocked: false, escrowLockReason: "historical_reversal_unverified",
        message: "The recorded reversal needs independent verification. Do not treat funds as available." };
    }
    // Older code could accept success without provider amount/currency. Do not retroactively
    // certify it or rewrite evidence just because the record says SUCCESSFUL or has a lock.
    if (storedStatus === "SUCCESSFUL" && !hasVerifiedCollectionSuccess(stored)) {
      return { ok: true, transactionRef: stored.transactionId, status: "NEEDS_RECONCILIATION",
        escrowLocked: false, escrowLockReason: "historical_success_unverified",
        message: "This recorded payment success needs reconciliation. Do not assume its outcome or retry payment." };
    }
    // Idempotent fast-path: duplicate webhooks / repeated polls change nothing.
    return {
      ok: true,
      transactionRef: stored.transactionId,
      status: storedStatus as ConfirmationStatus,
      escrowLocked: hasRecordedEscrowApplication(stored),
      escrowLockReason: "already_terminal",
      message: storedStatus === "SUCCESSFUL"
        ? hasRecordedEscrowApplication(stored)
          ? "Payment confirmed; escrow was previously locked for this transaction."
          : "Payment confirmed by the provider, but escrow locking is not recorded. This payment needs attention. Do not retry."
        : confirmationMessageFor(storedStatus as ConfirmationStatus),
    };
  }

  // A provider status lookup can create success/failure evidence and commit an escrow effect. Keep the
  // entire unresolved path read-only unless the server composition explicitly authorizes verification:
  // even local reconciliation writes must not bypass the D-86 production gate. Tests of this pure core
  // inject `true` with a synthetic provider and do not enable any deployed capability. Authenticated
  // terminal reads above remain available and read-only when the gate is off.
  if (deps.providerStatusQueryEnabled !== true) {
    return { ok: false, error: {
      code: "provider_verification_disabled",
      message: "Automated collection status verification is unavailable; do not retry payment.",
    } };
  }

  // FULL-058: malformed durable identity is not a provider outcome. Hold the exact snapshot
  // before credentials or provider contact; only explicit reconciliation may repair this binding.
  // Keep the terminal fast-path above unchanged: historical evidence is not silently upgraded.
  const reference = stored.providerReferenceId;
  if (typeof reference !== "string" || !reference.trim() || reference !== reference.trim()) {
    const applied = await deps.updateTransaction(stored, {
      status: "NEEDS_RECONCILIATION", lastStatusCheckAt: deps.now(),
      lastStatusCheckReason: "invalid_stored_provider_reference",
    });
    if (!applied) return { ok: false, error: { code: "internal_error",
      message: "Payment changed during verification; check its status again. Do not retry payment." } };
    return { ok: true, transactionRef: stored.transactionId, status: "NEEDS_RECONCILIATION",
      escrowLocked: false, escrowLockReason: "invalid_stored_provider_reference",
      message: "The stored collection reference needs reconciliation. Do not retry payment." };
  }

  // Fail-closed sandbox configuration, exactly like the initiation path.
  const config = deps.loadConfig(input.env);
  if ("error" in config) {
    return { ok: false, error: { code: "config_error", message: config.error } };
  }

  const token = await deps.acquireToken(config);
  if (!token.ok) {
    return { ok: false, error: { code: "token_error", message: token.error } };
  }

  const provider = await deps.queryProviderStatus(config, token.token, stored.providerReferenceId);
  const decision = decideConfirmation({ stored, provider });

  let escrow = { locked: false, reason: "not_attempted" };
  if (decision.action !== "none") {
    const patch: Record<string, unknown> = {
      status: decision.newStatus,
      lastStatusCheckAt: deps.now(),
      lastStatusCheckReason: decision.reason,
      ...(decision.newStatus === "UNKNOWN" || decision.newStatus === "NEEDS_RECONCILIATION"
        ? { reconciliationState: "OPEN" }
        : decision.newStatus === "PENDING" ? { reconciliationState: "NOT_REQUIRED" } : {}),
    };
    // Persist this version only with the successful decision, in the same Firestore transaction
    // as the success and any lock; it identifies checks performed, not proof of settlement.
    if (decision.action === "update_status_and_lock_escrow") {
      patch.successEvidenceVersion = 1;
      // Additive provenance for this stronger writer; version1 monetary evidence on old records
      // is not retroactively a job-reference check. Persist in the same success/escrow transaction.
      patch.jobReferenceEvidenceVersion = 1;
    }
    if (decision.action === "update_status_and_record_failure") {
      patch.failureEvidenceVersion = 1;
      patch.providerStatusEvidenceVersion = 1;
    }
    if (provider.kind === "ok" && provider.externalId &&
        (decision.action === "update_status_and_lock_escrow" || decision.action === "update_status_and_record_failure")) {
      patch.providerExternalId = provider.externalId;
    }
    if (provider.kind === "ok" && provider.financialTransactionId) {
      patch.providerFinancialTransactionId = provider.financialTransactionId;
    }
    if (provider.kind !== "ok") {
      patch.lastStatusCheckError = provider.kind;
    }
    const result = decision.action === "update_status_and_lock_escrow"
      ? await deps.commitSuccess(stored, patch)
      : decision.action === "update_status_and_record_failure"
        ? await deps.commitFailure(stored, patch)
        : { applied: await deps.updateTransaction(stored, patch) };
    if (!result.applied) {
      // Never report or lock based on a stale provider decision. A later check can reload.
      return { ok: false, error: { code: "internal_error", message: "Payment changed during verification; check its status again. Do not retry payment." } };
    }
    if ("locked" in result) escrow = { locked: result.locked, reason: result.reason };
  }

  return {
    ok: true,
    transactionRef: stored.transactionId,
    status: decision.newStatus,
    escrowLocked: escrow.locked || escrow.reason === "already_locked",
    escrowLockReason: escrow.reason,
    message: decision.newStatus === "SUCCESSFUL" && !escrow.locked && escrow.reason !== "already_locked"
      ? "Payment confirmed by the provider, but escrow could not be locked. This payment needs attention. Do not retry."
      : decision.newStatus === "SUCCESSFUL" && escrow.reason === "already_locked"
        ? "Payment confirmed; escrow was previously locked for this transaction."
        : confirmationMessageFor(decision.newStatus),
  };
}




