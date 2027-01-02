/**
 * PAY-003: trusted backend payout of an escrow's worker (sandbox only).
 *
 * Pure core of the payout trust boundary. Imports nothing from
 * `firebase-admin`, `firebase-functions` or `axios` so every security decision
 * here is unit-testable with `node --test` and injected fakes
 * (`functions/test/momoDisbursement.test.mjs`). Real axios/Firestore wiring
 * lives in `index.ts` and is passed into `initiatePayout` as `PayoutDeps`.
 *
 * Trust boundary enforced here (the point of PAY-003):
 *  1. The backend is the authority. A client may only ask to release escrow;
 *     it can never declare the worker paid. MTN HTTP 202 means the request was
 *     *delivered to the payer's handset*, NOT that money moved — 202 maps to
 *     PAYOUT_PENDING, never PAYOUT_SUCCESSFUL.
 *  2. Amount, currency, worker phone, job binding and assigned worker are read
 *     from the *trusted job document*; the provider is never assumed to know
 *     them. A client amount that disagrees is rejected, not overridden.
 *  3. Historical duplicate lookups are NOT atomic and do not prevent concurrent transfers.
 *     Real outbound wiring is disabled until durable reservations and reconciliation are verified.
 *  4. Terminal states PAYOUT_SUCCESSFUL and PAYOUT_FAILED are immutable: a
 *     duplicate request or a contradictory provider status is ignored (no-op).
 *  5. Sandbox-only, fail-closed. `loadPayoutConfig` refuses unless env is
 *     "sandbox", the base URL host is the MTN sandbox host, and all three
 *     sandbox credentials are present.
 *  6. No fabricated references: the provider reference is a real server-minted
 *     UUID used as MTN's `X-Reference-Id`.
 */

import type { MomoConfig } from "./momoCollection";

export const PAYOUT_CURRENCY = "UGX";

export const PAYOUT_SANDBOX_HOST = "sandbox.momodeveloper.mtn.com";

export type PayoutStatus =
  /**
   * AUDIT-R39: a claim on the payout id, written BEFORE the provider is asked to move money.
   *
   * Not final and not a payment. It exists so that a concurrent caller is refused (see
   * `reservePayout`) and so that a crash between reserving and paying leaves evidence of an
   * attempted payout rather than silence. A crash may occur after sending but before updating it,
   * so this state does not establish whether money moved.
   */
  | "PAYOUT_RESERVED"
  /** Reserved, then the provider call timed out: money may or may not have moved. Never deleted. */
  | "PAYOUT_UNKNOWN"
  | "PAYOUT_PENDING"
  | "PAYOUT_SUCCESSFUL"
  | "PAYOUT_FAILED"
  | "NEEDS_RECONCILIATION";

export const TERMINAL_PAYOUT_STATUSES: readonly string[] = [
  "PAYOUT_SUCCESSFUL",
  "PAYOUT_FAILED",
  "NEEDS_RECONCILIATION",
];

export type InitiateErrorCode =
  | "unauthenticated"
  | "invalid_argument"
  | "job_not_found"
  | "not_job_owner"
  | "invalid_job_state"
  | "job_not_escrowed"
  | "amount_mismatch"
  | "worker_mismatch"
  | "recipient_restricted"
  | "config_error"
  | "duplicate_request"
  | "already_queued"
  | "already_pending"
  | "provider_error"
  | "provider_timeout";

export type InitiateError =
  | { code: "unauthenticated"; message: string }
  | { code: "invalid_argument"; message: string }
  | { code: "job_not_found"; message: string }
  | { code: "not_job_owner"; message: string }
  | { code: "invalid_job_state"; message: string }
  | { code: "job_not_escrowed"; message: string }
  | { code: "amount_mismatch"; message: string }
  | { code: "worker_mismatch"; message: string }
  | { code: "recipient_restricted"; message: string }
  | { code: "config_error"; message: string }
  | { code: "duplicate_request"; message: string; payoutId: string }
  | { code: "already_queued"; message: string; transactionId: string }
  | { code: "already_pending"; message: string }
  | { code: "provider_error"; message: string }
  | { code: "provider_timeout"; message: string };

export type InitiateResult =
  | { ok: true; transactionId: string; payoutId: string; providerReferenceId: string; status: "PAYOUT_PENDING" }
  | { ok: false; error: InitiateError };

export interface JobRecordPayout {
  postedByUid?: string | null;
  status?: string | null;
  escrowStatus?: string | null;
  releasePayoutRef?: string | null;
  remainingEscrowUgx?: number | null;
  moneyMovementFrozen?: boolean | null;
  escrowAmount?: number | null;
  assignedProviderUid?: string | null;
  customerTotalUgx?: unknown;
  workerNetEarningsUgx?: unknown;
  commissionUgx?: unknown;
  maintenanceUgx?: unknown;
  platformFeeUgx?: unknown;
  pricingSnapshotVersion?: unknown;
  pricingCommissionBps?: unknown;
  pricingMaintenanceBps?: unknown;
  pricingPolicyVersion?: unknown;
  pricingSnapshotSource?: unknown;
  additionalChargesUgx?: unknown;
  materialAdvanceStatus?: unknown;
  materialAdvanceAmount?: unknown;
  laborTotal?: number | null;
  materialsSubtotal?: number | null;
  grandTotal?: number | null;
  budget?: number | null;
  assignedProvider?: string | null;
  assignedProviderId?: string | null;
  assignedWorkerId?: string | null;
  momoPhoneNumber?: string | null;
  currency?: string | null;
}

/** Which stored job statuses may be paid out. The worker is paid from escrow,
 * so a paid-out job must still have *unpaid* escrow.
 */
export const PAYOUT_ALLOWED_JOB_STATUSES: readonly string[] = [
  "COMPLETED",
  "WORK_COMPLETED",
  "IN_PROGRESS",
];

export interface PayoutRecord {
  jobId: string;
  workerId: string;
  workerMomoNumber: string;
  amount: number;
  currency: string;
  provider: string;
  status: PayoutStatus;
  payoutId: string;
  clientUid: string;
  releasedBy: string;
  transactionId: string;
  providerReferenceId: string;
  createdAt?: number;
  lastCheckedAt?: number;
  reason?: string;
  /** R08: set when this payout settles a wallet withdrawal rather than an escrow release. */
  withdrawalId?: string | null;
  /** R08: RELEASE (escrow to worker), ADVANCE (materials) or CASHOUT (wallet withdrawal). */
  payoutKind?: "RELEASE" | "ADVANCE" | "CASHOUT";
  providerFinancialTransactionId?: string | null;
  /** HTTP status the provider returned when the payout request was issued. */
  providerStatusCode?: number;
}

/** Result of the authenticated provider payout status query. */
export interface ProviderPayoutStatusResult {
  kind: "ok" | "networkError" | "providerError" | "providerTimeout";
  status?: string | null;
  /** Provider wire values are untrusted; exact decimal strings are validated without coercion. */
  amount?: number | string | null;
  currency?: string | null;
  financialTransactionId?: string | null;
  /** Provider wire evidence is untrusted; preserve malformed present values for fail-closed validation. */
  referenceId?: unknown;
  statusCode?: number;
  error?: string | null;
}
export interface PayoutDeps {
  /** Explicitly false in the real backend until durable payout reservations are implemented. */
  outboundEnabled: boolean;
  /**
   * Read the stored payout record (lifecycle gate + ledger).
   *
   * R08-P2-04: the gate is scoped by `payoutKind`, because a job has more than one money movement
   * (a materials advance, then the escrow release). Keying only on the job id made the advance block
   * the release it was paid out of.
   */
  findPendingPayout: (jobId: string, clientUid: string, payoutKind?: string | null) => Promise<PayoutRecord | null>;
  /** Read the authoritative job document. */
  getJob: (jobId: string) => Promise<JobRecordPayout | null>;
  /** Acquire an MTN sandbox access token (server-side only). */
  acquireToken: (config: MomoConfig) => Promise<{ ok: true; token: string } | { ok: false; error: string }>;
  /** Issue the payout RequestToPay (the release call). */
  requestPayout: (
    config: MomoConfig,
    token: string,
    referenceId: string,
    payload: Record<string, unknown>
  ) => Promise<
    | { statusCode: number; networkError?: undefined; timeout?: undefined; error?: undefined }
    | { statusCode?: undefined; networkError: true; timeout?: boolean; error?: string }
  >;
  /** Re-query MTN for the current payout status. */
  queryProviderPayoutStatus: (
    config: MomoConfig,
    token: string,
    providerReferenceId: string
  ) => Promise<ProviderPayoutStatusResult>;
  /**
   * Fail-closed preflight for the recipient's `receive_payout` capability. The real adapter reads the
   * canonical per-user aggregate; missing, malformed or unavailable state returns false. The claim
   * transaction rechecks the same capability atomically, and the core checks again immediately before
   * the external provider request because a Firestore reservation cannot atomically include MTN.
   */
  canReceivePayout: (recipientUid: string) => Promise<boolean>;
  /**
   * AUDIT-R39: claim the payout BEFORE the provider is asked to move money.
   *
   * `create`-semantics, not `set`: the first caller to reach this wins and every later caller is
   * refused, which is the whole point. `persistPayout` cannot serve as the reservation because it
   * writes with `set()` -- an overwrite -- so two concurrent claimants would both "succeed" and
   * write one record between them.
   *
   * Returns the outcome rather than throwing, so the provider-free refusal path is ordinary
   * control flow and can be asserted in a test without catching.
   */
  reservePayout: (
    record: PayoutRecord,
    /**
     * AUDIT-R39b: the job document the pre-flight validation read.
     *
     * Validating the job and then claiming the payout in two separate steps leaves a window in
     * which the job can change -- escrow released by a second request, the job cancelled, the
     * worker reassigned -- and the payout would then be sent against a job state that no longer
     * authorised it. The claim is re-validated against the job INSIDE the same transaction that
     * creates the reservation, so the authorisation and the claim commit together. This mirrors
     * `reserveCollectionTransaction`, which already did this correctly on the collection side.
     */
    expectedJob: JobRecordPayout
  ) => Promise<"reserved" | "already_reserved" | "job_changed" | "recipient_restricted">;
  /** Persist a payout to the global `payouts` map. */
  persistPayout: (record: PayoutRecord) => Promise<void>;
  /** Update a stored payout with new fields (used to apply provider-verified
   * status). Caller owns conditional writes.
   */
  updatePayout: (ref: string, patch: Record<string, unknown>) => Promise<void>;
  /** Current epoch millis. */
  now: () => number;
  /** Server-side UUID (v4) for the provider reference. */
  randomUuid: () => string;
}



export async function initiatePayout(
  input: {
    jobId: string;
    clientUid: string;
    amountUgx?: number | null;
    workerMomoNumber?: string | null;
    clientPhone?: string | null;
    provider?: string;
    env: Record<string, string | undefined>;
    /** R08: server-computed amount to validate against (defaults to the job's labour total). */
    expectedAmountUgx?: number | null;
    /** Exact job used by the trusted wrapper to decide amount, payee and freeze state. */
    decisionJob?: JobRecordPayout;
    /** R08: the payee was resolved from the worker profile, not from the job's collection number. */
    payeeResolvedServerSide?: boolean;
    /** R08: worker uid resolved server-side from the job document. */
    payeeWorkerId?: string | null;
    /** R08: which money movement this is (defaults to the escrow release). */
    payoutKind?: "RELEASE" | "ADVANCE";
    /** Deterministic payout record id; alone it does not prevent concurrent provider calls. */
    payoutId?: string;
  },
  deps: PayoutDeps
): Promise<InitiateResult> {
  if (!input.clientUid) {
    return { ok: false, error: { code: "unauthenticated", message: "Authentication required to release escrow." } };
  }
  if (!input.jobId) {
    return { ok: false, error: { code: "invalid_argument", message: "jobId is required." } };
  }

  // 1. Fail-closed configuration. Never proceed to a provider call without
  //    verified sandbox creds.
  const config = loadPayoutConfig(input.env);
  if ("error" in config) {
    return { ok: false, error: { code: "config_error", message: config.error } };
  }

  // 2. Idempotency BEFORE touching the provider: a duplicate callable request
  //    for the same key is rejected at the local gate first.
  const payoutKind = input.payoutKind || "RELEASE";
  const localGate = await deps.findPendingPayout(input.jobId, input.clientUid, payoutKind);
  if (localGate) {
    if (TERMINAL_PAYOUT_STATUSES.includes(localGate.status)) {
      return { ok: false, error: { code: "duplicate_request", message: "This payout already reached a terminal state.", payoutId: localGate.payoutId } };
    }
    return { ok: false, error: { code: "already_pending", message: "A payout for this job is already pending. Await its status before retrying." } };
  }

  // 3. Validate against the TRUSTED job document.
  const job = await deps.getJob(input.jobId);
  if (!job) {
    return { ok: false, error: { code: "job_not_found", message: "Job not found." } };
  }
  const validation = validatePayoutInput({
    job,
    callerUid: input.clientUid,
    requestedAmountUgx: input.amountUgx ?? null,
    workerMomoNumber: input.workerMomoNumber ?? null,
    expectedAmountUgx: input.expectedAmountUgx ?? null,
    payeeResolvedServerSide: input.payeeResolvedServerSide === true,
    payeeWorkerId: input.payeeWorkerId ?? null,
  });
  if (!validation.ok) {
    return { ok: false, error: validation.error };
  }

  return submitDisbursement(
    {
      payoutId: input.payoutId || `PAYOUT-${deps.now()}`,
      jobId: input.jobId,
      payoutKind,
      externalId: input.jobId,
      workerId: validation.workerId,
      workerMomoNumber: validation.workerMomoNumber,
      clientUid: input.clientUid,
      amountUgx: validation.amountUgx,
      provider: input.provider,
      env: input.env,
      // Pin the earlier job on which the trusted wrapper computed the payee and amount. The second
      // read above is still validated, but using it alone would miss a change between the wrapper's
      // decision and this function. Offline callers without a wrapper use the validated read instead.
      expectedJob: input.decisionJob ?? job,
    },
    deps
  );
}

/**
 * R08-P2-04: the ONE place that talks to the disbursement provider.
 *
 * Both money paths — releasing escrow to a worker and settling a wallet cashout — go through this
 * function, so the provider contract (fail-closed config, server-minted reference, 202 => PENDING,
 * anything else => FAILED, terminal states immutable) exists exactly once. The callers differ only
 * in how they authorize the payee and in the id of the record the payout lives in.
 */
export interface DisbursementOrder {
  /** Record id in the `payouts` collection. */
  payoutId: string;
  /** Job this pays for ("" for a wallet cashout). */
  jobId: string;
  /** Value sent to the provider as `externalId` (job id or withdrawal id). */
  externalId: string;
  workerId: string;
  workerMomoNumber: string;
  /** The authenticated user the disbursement is attributed to. */
  clientUid: string;
  amountUgx: number;
  provider?: string;
  env: Record<string, string | undefined>;
  withdrawalId?: string | null;
  payoutKind?: "RELEASE" | "ADVANCE" | "CASHOUT";
  /**
   * AUDIT-R39b: the job snapshot the caller validated the payout against.
   *
   * Required for a RELEASE or ADVANCE, because the claim re-checks it inside the reservation
   * transaction. Re-reading the job here instead would compare the document with itself, which is
   * a check that cannot fail -- the exact shape of defect this file keeps finding.
   *
   * Absent for a CASHOUT: a withdrawal is not authorised by a job document at all, it is authorised
   * by the server ledger entry the cashout transaction already wrote.
   */
  expectedJob?: JobRecordPayout | null;
}

const recipientRestrictedResult = (): InitiateResult => ({
  ok: false,
  error: {
    code: "recipient_restricted",
    message: "The payout recipient is not currently eligible. No provider request was submitted; reconcile any existing reservation before retrying.",
  },
});

async function canRecipientReceivePayout(deps: PayoutDeps, recipientUid: string): Promise<boolean> {
  try {
    return await deps.canReceivePayout(recipientUid) === true;
  } catch {
    // A failed read is not evidence that an account is eligible.
    return false;
  }
}

export async function submitDisbursement(
  order: DisbursementOrder,
  deps: PayoutDeps
): Promise<InitiateResult> {
  // The old implementation calls the provider before durably reserving the payout. It remains
  // available to injected offline tests only; real backend wiring deliberately disables it.
  if (deps.outboundEnabled !== true) {
    return { ok: false, error: { code: "config_error", message: "Outbound payouts are temporarily unavailable pending safety review." } };
  }
  if (!order.clientUid) {
    return { ok: false, error: { code: "unauthenticated", message: "Authentication required to move money." } };
  }
  if (!Number.isSafeInteger(order.amountUgx) || order.amountUgx <= 0) {
    return { ok: false, error: { code: "invalid_argument", message: "The payout amount must be a positive whole number of shillings within the safe integer range." } };
  }
  if (!order.payoutId) {
    return { ok: false, error: { code: "invalid_argument", message: "A payout record id is required." } };
  }
  const msisdn = String(order.workerMomoNumber || "").trim();
  if (!/^\+?[0-9]{9,15}$/.test(msisdn)) {
    return { ok: false, error: { code: "worker_mismatch", message: "The payee's Mobile Money number is missing or malformed." } };
  }
  if (!order.workerId) {
    return { ok: false, error: { code: "worker_mismatch", message: "The payout recipient could not be resolved." } };
  }

  // `receive_payout` is checked before acquiring provider credentials or creating a reservation.
  // A missing, malformed, or unavailable aggregate must not be treated as permission.
  if (!await canRecipientReceivePayout(deps, order.workerId)) return recipientRestrictedResult();

  // 1. Fail-closed configuration. Never proceed to a provider call without
  //    verified sandbox creds.
  const config = loadPayoutConfig(order.env);
  if ("error" in config) {
    return { ok: false, error: { code: "config_error", message: config.error } };
  }

  // 2. Acquire a provider token (server-side only).
  const token = await deps.acquireToken(config);
  if (!token.ok) {
    return { ok: false, error: { code: "config_error", message: token.error } };
  }

  // 3. Build the RequestToPay with a REAL server-minted reference id.
  const providerReferenceId = deps.randomUuid();
  const payload = buildPayoutRequestPayload({
    amount: order.amountUgx,
    workerMomoNumber: msisdn,
    externalId: order.externalId,
  });

  const record = (status: PayoutStatus, extra: Partial<PayoutRecord>): PayoutRecord => ({
    jobId: order.jobId,
    workerId: order.workerId,
    workerMomoNumber: msisdn,
    amount: order.amountUgx,
    currency: PAYOUT_CURRENCY,
    provider: order.provider || "MTN_MOMO",
    status,
    payoutId: order.payoutId,
    clientUid: order.clientUid,
    releasedBy: order.clientUid,
    transactionId: order.payoutId,
    providerReferenceId,
    createdAt: deps.now(),
    withdrawalId: order.withdrawalId ?? null,
    payoutKind: order.payoutKind || "RELEASE",
    ...extra,
  });

  // Reserve before contacting the provider. Once a request is attempted, neither an HTTP error nor
  // a transport error proves that no payment was accepted. Retain the claim for reconciliation.
  const reservation = record("PAYOUT_RESERVED", { reason: "reserved before provider call" });
  // The job snapshot the caller validated, or the live one when this path is not job-authorised.
  const trustedJob = order.expectedJob ?? (await deps.getJob(order.jobId));
  if (!trustedJob) {
    return { ok: false, error: { code: "job_not_found", message: "Job not found." } };
  }
  const claim = await deps.reservePayout(reservation, trustedJob);
  if (claim === "job_changed") {
    // The job moved between validation and the claim. Nothing was reserved and nothing was sent.
    return {
      ok: false,
      error: {
        code: "invalid_job_state",
        message: "The job changed while the payout was being prepared. Nothing was sent — review and retry.",
      },
    };
  }
  if (claim === "already_reserved") {
    return {
      ok: false,
      error: {
        // The same code the pre-provider gate returns for a live payout: from the caller's side a
        // claim made by a concurrent request and a claim found at the gate are the same situation,
        // and inventing a second code for it would make clients handle one and miss the other.
        code: "already_pending",
        message: "A payout or advance already exists or requires reconciliation. Nothing was sent by this attempt.",
      },
    };
  }
  if (claim === "recipient_restricted") return recipientRestrictedResult();

  // The transaction re-read state atomically with the durable reservation. Recheck immediately before
  // the external transfer too: if a restriction arrived after that commit, retain the reservation for
  // reconciliation and do not ask the provider to move money.
  if (!await canRecipientReceivePayout(deps, order.workerId)) {
    try {
      await deps.updatePayout(order.payoutId, {
        status: "NEEDS_RECONCILIATION",
        reason: "recipient restriction detected after reservation but before provider request; no provider request was sent",
        lastCheckedAt: deps.now(),
      });
    } catch {
      // The original reservation still blocks duplicates; a failed status update must not send money.
    }
    return recipientRestrictedResult();
  }

  // 5. Issue the payout request to the MTN Disbursement API. Nothing has been paid before this
  //    line, and no second caller can reach it for the same payout id.
  const rtp = await deps.requestPayout(config, token.token, providerReferenceId, payload);

  if ("networkError" in rtp || rtp.statusCode !== 202) {
    // An Axios exception can occur after the request was sent; even an HTTP error has no verified
    // provider contract proving non-acceptance. Do not delete the claim or invite an automatic retry.
    const network = "networkError" in rtp;
    await deps.persistPayout(record("PAYOUT_UNKNOWN", {
      reason: network ? (rtp.error ?? "provider_network_error") : `provider returned HTTP ${rtp.statusCode}`,
      ...(!network ? { providerStatusCode: rtp.statusCode } : {}),
    }));
    return {
      ok: false,
      error: {
        code: network && rtp.timeout ? "provider_timeout" : "provider_error",
        message: "The payout outcome is unknown and requires reconciliation. Do not assume it succeeded or failed.",
      },
    };
  }

  await deps.persistPayout(record("PAYOUT_PENDING", { providerStatusCode: 202 }));

  return {
    ok: true,
    transactionId: order.payoutId,
    payoutId: order.payoutId,
    providerReferenceId,
    status: "PAYOUT_PENDING",
  };
}

/**
 * R08-P2-02/P2-04: settle a wallet cashout through the same disbursement core.
 *
 * The money has already been reserved in the server ledger by the cashout transaction, so this
 * function only has to prove the request is well formed and hand it to `submitDisbursement`. The
 * payout record id is the withdrawal id, which makes the provider reference idempotent per request.
 */
export async function initiateWithdrawalPayout(
  input: {
    withdrawalId: string;
    uid: string;
    amountUgx: number;
    msisdn: string;
    provider?: string;
    env: Record<string, string | undefined>;
  },
  deps: PayoutDeps
): Promise<InitiateResult> {
  if (!input.withdrawalId) {
    return { ok: false, error: { code: "invalid_argument", message: "withdrawalId is required." } };
  }
  if (!input.uid) {
    return { ok: false, error: { code: "unauthenticated", message: "Authentication required to cash out." } };
  }
  if (!Number.isInteger(input.amountUgx) || input.amountUgx <= 0) {
    return { ok: false, error: { code: "invalid_argument", message: "The cashout amount must be a positive whole number of shillings." } };
  }
  const existing = await deps.findPendingPayout(input.withdrawalId, input.uid, "CASHOUT");
  if (existing) {
    if (TERMINAL_PAYOUT_STATUSES.includes(existing.status)) {
      return { ok: false, error: { code: "duplicate_request", message: "This cashout already reached a terminal state.", payoutId: existing.payoutId } };
    }
    return { ok: false, error: { code: "already_pending", message: "A payout for this cashout is already pending. Await its status before retrying." } };
  }
  return submitDisbursement(
    {
      payoutId: input.withdrawalId,
      jobId: input.withdrawalId,
      payoutKind: "CASHOUT",
      externalId: input.withdrawalId,
      workerId: input.uid,
      workerMomoNumber: input.msisdn,
      clientUid: input.uid,
      amountUgx: input.amountUgx,
      provider: input.provider,
      env: input.env,
      withdrawalId: input.withdrawalId,
    },
    deps
  );
}

/**
 * Decide what a payout's status should be given the provider's report. Pure
 * function: the stored record is authoritative for jobId, clientUid, amount,
 * currency and worker binding; nothing a caller supplies can override it.
 *
 * - `SUCCESSFUL` requires an explicit positive whole-UGX amount and currency matching a valid
 *   stored payout; a returned reference id must also match the reserved provider reference;
 * - a provider 200 with status FAILED records the provider's reported failure; historical
 *   or conflicting observations still require reconciliation before reversing a reservation;
 * - a provider 404 means the reference is unknown (no record, no transition);
 * - network errors/timeouts/malformed bodies never become SUCCESSFUL;
 * - the stored terminal state re-entry is a no-op (caller guards before calling).
 */
/** The server-minted reference is required to bind any nonterminal provider observation. */
function hasValidProviderReferenceId(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.trim() === value;
}

/** Read exact positive whole-UGX provider evidence without rounding or coercing other types. */
function exactProviderPayoutAmount(value: unknown): number | null {
  if (typeof value !== "number" &&
      (typeof value !== "string" || !/^[0-9]+(?:\.0+)?$/.test(value))) {
    return null;
  }
  const amount = Number(value);
  return Number.isSafeInteger(amount) && amount > 0 ? amount : null;
}

export function decidePayoutStatus({
  stored,
  provider,
}: {
  stored: PayoutRecord;
  provider: ProviderPayoutStatusResult;
}): { newStatus: PayoutStatus; reason: string } {
  const storedStatus = (stored.status || "").trim().toUpperCase();

  // Terminal re-entry is a no-op: the provider or a replay contradicted a final
  // state, and this path never mutates a final state.
  if (TERMINAL_PAYOUT_STATUSES.includes(storedStatus)) {
    return { newStatus: storedStatus as PayoutStatus, reason: "terminal_noop" };
  }

  if (provider.kind !== "ok") {
    return { newStatus: "NEEDS_RECONCILIATION", reason: `provider_status_unavailable_${provider.kind}` };
  }
  // Firestore rows are untrusted at runtime despite the TypeScript interface. A legacy or malformed
  // payout without its server-minted reservation reference cannot be associated with any response.
  if (!hasValidProviderReferenceId(stored.providerReferenceId)) {
    return { newStatus: "NEEDS_RECONCILIATION", reason: "invalid_stored_provider_reference" };
  }
  // A returned reference binds every status observation, not only SUCCESSFUL. A FAILED or PENDING
  // response for a different transfer must not change this reservation's state either.
  if (provider.referenceId !== undefined && provider.referenceId !== stored.providerReferenceId) {
    return { newStatus: "NEEDS_RECONCILIATION", reason: "reference_mismatch_provider_vs_stored" };
  }

  const providerStatus = (provider.status || "").trim().toUpperCase();
  if (providerStatus === "SUCCESSFUL") {
    // A status label alone is not financial evidence. Bind the provider's exact positive whole-UGX
    // amount and explicit currency to a well-formed stored payout before emitting a terminal success.
    if (typeof stored.amount !== "number" || !Number.isSafeInteger(stored.amount) || stored.amount <= 0 ||
        stored.currency !== PAYOUT_CURRENCY) {
      return { newStatus: "NEEDS_RECONCILIATION", reason: "invalid_stored_amount_or_currency" };
    }
    if (provider.amount === undefined || provider.amount === null ||
        provider.currency === undefined || provider.currency === null || provider.currency === "") {
      return { newStatus: "NEEDS_RECONCILIATION", reason: "incomplete_provider_success_evidence" };
    }
    const providerAmount = exactProviderPayoutAmount(provider.amount);
    if (providerAmount === null) {
      return { newStatus: "NEEDS_RECONCILIATION", reason: "invalid_provider_amount" };
    }
    if (providerAmount !== stored.amount) {
      return { newStatus: "NEEDS_RECONCILIATION", reason: "amount_mismatch_provider_vs_stored" };
    }
    if (provider.currency !== stored.currency) {
      return { newStatus: "NEEDS_RECONCILIATION", reason: "currency_mismatch_provider_vs_stored" };
    }
    return {
      newStatus: "PAYOUT_SUCCESSFUL",
      reason: "provider_confirmed_success",
    };
  }
  if (providerStatus === "FAILED") {
    return { newStatus: "PAYOUT_FAILED", reason: "provider_confirmed_failed" };
  }
  if (providerStatus === "PENDING") {
    // Provider still working; the client polls again.
    return { newStatus: "PAYOUT_PENDING", reason: "provider_pending" };
  }
  // Unknown provider status is not evidence that funds did not move.
  return { newStatus: "NEEDS_RECONCILIATION", reason: `provider_unknown_status_${providerStatus}` };
}

/**
 * Build the MTN Disbursement API RequestToPay-style payload for a worker
 * payout. `externalId` ties the payout back to the job (so a provider or a
 * human can trace which job a payout belongs to), and `workerMomoNumber` is
 * the payee.
 */
export function buildPayoutRequestPayload(input: {
  amount: number;
  workerMomoNumber: string;
  externalId: string;
}): Record<string, unknown> {
  return {
    amount: input.amount,
    currency: PAYOUT_CURRENCY,
    externalId: input.externalId,
    payerMsisdn: "",
    payeeMsisdn: input.workerMomoNumber,
    reason: "worker_payout",
  };
}

/**
 * Validate a payout request against the TRUSTED job document.
 *
 * Fail-closed: the caller's amount must match the escrow amount exactly, the
 * worker's number must match the job's assigned worker, and the worker must be
 * the one the job is bound to. A client-supplied amount that disagrees is
 * rejected, never overridden.
 */
export function validatePayoutInput(input: {
  job: JobRecordPayout | null;
  callerUid: string;
  requestedAmountUgx?: number | null;
  workerMomoNumber?: string | null;
  /**
   * R08: the amount the server already computed for this payout (release of the labour total, or
   * half the materials budget for an advance). When supplied it replaces the job's labour total as
   * the expected amount, so an advance is validated against its own arithmetic instead of failing
   * every time.
   */
  expectedAmountUgx?: number | null;
  /**
   * R08: `job.momoPhoneNumber` is the *resident's* collection number. A worker payout is validated
   * against the worker's stored wallet instead, so this check is skipped only for payouts whose
   * payee was already resolved server-side from the worker profile.
   */
  payeeResolvedServerSide?: boolean;
  /**
   * R08: the worker uid resolved server-side (the client writes `assignedProviderId`, not
   * `assignedWorkerId`). When supplied it must still be one of the job's assigned workers.
   */
  payeeWorkerId?: string | null;
}): { ok: true; amountUgx: number; workerId: string; workerMomoNumber: string } |
  { ok: false; error: InitiateError } {
  if (!input.job) {
    return { ok: false, error: { code: "job_not_found", message: "Job not found." } };
  }

  // The core re-reads the job after the wrapper's ownership check. Revalidate against that
  // current document, including for aliases and advance payouts.
  if (!input.callerUid || input.job.postedByUid !== input.callerUid) {
    return { ok: false, error: { code: "not_job_owner", message: "Only the job owner may initiate this payout." } };
  }
  if (input.job.moneyMovementFrozen === true) {
    return { ok: false, error: { code: "invalid_job_state", message: "Payment is paused on this job pending review." } };
  }
  const status = (input.job.status || "").trim().toUpperCase();
  const escrowStatus = (input.job.escrowStatus || "").trim().toUpperCase();
  if (!PAYOUT_ALLOWED_JOB_STATUSES.includes(status)) {
    return { ok: false, error: { code: "invalid_job_state", message: `Job is not eligible for payout (status: ${(input.job.status ?? "").trim()}).` } };
  }
  if (escrowStatus !== "FUNDS_LOCKED_IN_ESCROW" ||
      (typeof input.job.releasePayoutRef === "string" && input.job.releasePayoutRef.trim() !== "")) {
    return { ok: false, error: { code: "job_not_escrowed", message: `Job escrow is already paid out (escrowStatus: ${(input.job.escrowStatus ?? "").trim()}).` } };
  }

  const amountUgx = input.requestedAmountUgx;
  if (typeof amountUgx !== "number" || !Number.isSafeInteger(amountUgx) || amountUgx <= 0) {
    return { ok: false, error: { code: "amount_mismatch", message: "Amount must be a positive whole number of UGX within the safe integer range." } };
  }
  if (input.job.remainingEscrowUgx !== undefined) {
    const remaining = input.job.remainingEscrowUgx;
    if (typeof remaining !== "number" || !Number.isSafeInteger(remaining) || remaining < amountUgx) {
      return { ok: false, error: { code: "amount_mismatch", message: "Remaining escrow cannot fund this payout; settlement review is required." } };
    }
  }
  const expectedAmount = typeof input.expectedAmountUgx === "number"
    ? input.expectedAmountUgx
    : input.job.laborTotal;
  if (typeof expectedAmount === "number" && amountUgx !== expectedAmount) {
    // The amount is server-derived; a client cannot override it.
    return { ok: false, error: { code: "amount_mismatch", message: `Amount mismatch: expected UGX ${expectedAmount}, requested UGX ${amountUgx}.` } };
  }

  // Worker must be the assigned worker of the job; the client may not pick
  // an arbitrary worker phone. Only absent/null/empty-string means a legacy row without a mirrored
  // UID. A malformed present value (including false/0 or whitespace) is not permission to consult
  // older aliases.
  const canonicalUidValue: unknown = input.job.assignedProviderUid;
  const canonicalUidMissing = canonicalUidValue === undefined || canonicalUidValue === null || canonicalUidValue === "";
  if (!canonicalUidMissing &&
      (typeof canonicalUidValue !== "string" || canonicalUidValue.trim() !== canonicalUidValue)) {
    return { ok: false, error: { code: "worker_mismatch", message: "The job's canonical assigned worker is malformed." } };
  }
  const canonicalUid = canonicalUidMissing ? "" : canonicalUidValue as string;
  const assignedWorkers = canonicalUidMissing ? [
    input.job.assignedWorkerId,
    input.job.assignedProviderId,
    input.job.assignedProvider,
  ].filter((value): value is string => typeof value === "string" && value.trim().length > 0) : [canonicalUid];
  const workerId = (input.payeeWorkerId && String(input.payeeWorkerId).trim()) || canonicalUid || input.job.assignedWorkerId;
  if (!workerId) {
    return { ok: false, error: { code: "worker_mismatch", message: "Job has no assigned worker." } };
  }
  if (input.workerMomoNumber === null || input.workerMomoNumber === undefined) {
    return { ok: false, error: { code: "worker_mismatch", message: "Worker Mobile Money number is required." } };
  }
  if (!assignedWorkers.includes(workerId)) {
    return { ok: false, error: { code: "worker_mismatch", message: "The requested payee is not the worker assigned to this job." } };
  }
  if (
    !input.payeeResolvedServerSide &&
    typeof input.job.momoPhoneNumber === "string" &&
    input.workerMomoNumber !== input.job.momoPhoneNumber
  ) {
    return { ok: false, error: { code: "worker_mismatch", message: "Worker Mobile Money number does not match the job's assigned worker." } };
  }

  const workerMomoNumber = input.workerMomoNumber as string;
  return { ok: true, amountUgx, workerId, workerMomoNumber };
}

/**
 * Fail-closed sandbox configuration loader, mirroring `loadMomoConfig`.
 *
 * Refuses unless ALL hold:
 *   - `MOMO_ENVIRONMENT` is exactly "sandbox"
 *   - `MOMO_BASE_URL` parses and its host is exactly the MTN sandbox host
 *   - `MTN_SUBSCRIPTION_KEY`, `MTN_API_USER`, `MTN_API_KEY` are all non-empty
 */
export function loadPayoutConfig(env: Record<string, string | undefined>): MomoConfig | { error: string } {
  const environment = (env.MOMO_ENVIRONMENT || "").trim().toLowerCase();
  if (environment !== "sandbox") {
    return { error: "MOMO_ENVIRONMENT must be exactly 'sandbox'. Production payout is not permitted by this component (fail-closed)." };
  }

  const baseUrl = (env.MOMO_BASE_URL || "").trim();
  if (!baseUrl) {
    return { error: "MOMO_BASE_URL is required (e.g. https://sandbox.momodeveloper.mtn.com)." };
  }
  let host: string;
  try {
    host = new URL(baseUrl).host;
  } catch {
    return { error: "MOMO_BASE_URL is not a valid absolute URL." };
  }
  if (host !== PAYOUT_SANDBOX_HOST) {
    return { error: `Refusing non-sandbox payout host '${host}'. Only '${PAYOUT_SANDBOX_HOST}' is permitted (fail-closed).` };
  }

  const subscriptionKey = (env.MTN_SUBSCRIPTION_KEY || "").trim();
  const apiUser = (env.MTN_API_USER || "").trim();
  const apiKey = (env.MTN_API_KEY || "").trim();
  if (!subscriptionKey || !apiUser || !apiKey) {
    return { error: "MTN sandbox credentials are incomplete: MTN_SUBSCRIPTION_KEY, MTN_API_USER and MTN_API_KEY are all required." };
  }

  return {
    environment: "sandbox",
    baseUrl,
    subscriptionKey,
    apiUser,
    apiKey,
    callbackUrl: (env.MTN_CALLBACK_URL || "").trim() || null,
  };
}

/** Escrow states that mean funds are already (or were) locked — a second
 * payout is refused. Also includes REFUNDED, because a refunded job cannot
 * have its worker paid again.
 */
export const COLLECTION_FUNDED_ESCROW_STATUSES: readonly string[] = [
  "FUNDS_LOCKED_IN_ESCROW",
  "RELEASED_TO_WORKER",
  "REFUNDED",
];

/**
 * Generate a human-readable message from a payout status. Kept in the pure
 * core so the Android/UI vocabulary is testable without Firestore.
 */
export function payoutMessageFor(status: PayoutStatus): string {
  switch (status) {
    case "PAYOUT_PENDING":
      return "The payout is pending. The worker will receive payment shortly.";
    case "PAYOUT_SUCCESSFUL":
      return "The payout was successful. The worker has been paid.";
    case "PAYOUT_FAILED":
      return "The payout is recorded as failed. Its history needs review before retrying.";
    case "NEEDS_RECONCILIATION":
      return "There is a discrepancy between the provider and the backend. Contact support.";
    case "PAYOUT_RESERVED":
      // A crash after sending but before the update leaves this same state behind.
      return "This payout is reserved; whether it was sent is not known. Do not retry — contact support.";
    case "PAYOUT_UNKNOWN":
      return "The payout outcome is not known. Do not retry — contact support.";
    default:
      return "Unknown payout status.";
  }
}

