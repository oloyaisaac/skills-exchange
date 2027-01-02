import { COLLECTION_PURPOSE, COLLECTION_PROVIDER, PAYMENT_CURRENCY, type PaymentLifecycleState } from "./paymentContract";
import { reconcileSnapshotPayout, type ReleaseJobView } from "./escrowRelease";
import { hasExistingSnapshotEvidence } from "./pricingSnapshot";

/**
 * PAY-001 Phase 1: trusted backend MoMo Collection foundation (sandbox only).
 *
 * This is the *pure core* of the payment trust boundary. It deliberately imports
 * NOTHING from `firebase-admin`, `firebase-functions` or `axios` so every security
 * decision here is unit-testable with `node --test` and injected fakes
 * (`functions/test/momoCollection.test.mjs`), and so no rule can be bypassed by a
 * different caller in `index.ts`. Real axios/Firestore wiring lives in `index.ts` and
 * is passed into `initiateCollection` as `CollectionDeps`.
 *
 * Trust boundary enforced here (the point of Phase 1):
 *  1. The backend is the authority. A client may only ask to start a collection; it can
 *     never declare success. MTN HTTP 202 means the request was *delivered to the payer's
 *     handset*, NOT that money moved — 202 maps to PENDING, never SUCCESSFUL.
 *  2. Amount, currency, payer phone and owner are read from the *trusted job document*,
 *     never from client values. A client amount that disagrees is rejected, not overridden.
 *  3. Escrow transitions are intentionally ABSENT. Starting a collection never flips a job
 *     to FUNDS_LOCKED_IN_ESCROW; that stays disabled until a verified confirmation path
 *     (Phase 2) exists. No dependency here can write job escrow, so it is structurally safe.
 *  4. Sandbox-only, fail-closed. `loadMomoConfig` refuses unless env is "sandbox", the base
 *     URL host is the MTN sandbox host, and all three sandbox credentials are present.
 *  5. Idempotency is checked BEFORE any provider call, so a duplicate request never double-charges.
 *  6. No fabricated references: the provider reference is a real server-minted UUID used as
 *     MTN's `X-Reference-Id`; there is no invented `PAYOUT-`/`MOMO-UG-`-style value.
 */

/** Currency used across the platform (Uganda Shilling). */


export const MOMO_CURRENCY = PAYMENT_CURRENCY;

/** The ONLY host this component will ever talk to. Fail-closed guard. */
export const MOMO_SANDBOX_HOST = "sandbox.momodeveloper.mtn.com";

/**
 * N7: the number the Android client used to write into EVERY new job ("momoPhoneNumber" was a
 * hard-coded constant before the client read the resident's own profile instead). Jobs created
 * before that fix still carry it, and it belongs to nobody.
 *
 * It must never be used as a payer. Charging it would debit an uninvolved stranger's wallet for a
 * service they never bought. Legacy jobs are treated as "no number on file", which makes the
 * caller fall back to the number the resident types in the payment sheet.
 */
export const RETIRED_PLACEHOLDER_MOMO_NUMBER = "+256 772 198 420";

/** Canonical persisted payment states; initiation and reconciliation are separately represented. */
export type CollectionStatus = PaymentLifecycleState;

export type ProviderInitiationOutcome =
  | { kind: "ACCEPTED"; statusCode: 202; recordedAt: number }
  | { kind: "UNKNOWN"; statusCode?: number; reason: "network_error" | "unexpected_http_status"; recordedAt: number };

/**
 * Job statuses from which a client may begin funding a collection. Derived from the
 * Firestore create rule (`jobs.status == 'REQUESTED'`) and the quote-accept flow; a job
 * already accepted is still eligible, but anything past funding is not.
 */
export const COLLECTION_ALLOWED_JOB_STATUSES: readonly string[] = [
  "REQUESTED",
  "QUOTE_PENDING",
  "QUOTE_ACCEPTED",
  "ACCEPTED",
];

/** Escrow states that mean funds are already (or were) locked — a second collection is refused. */
export const COLLECTION_FUNDED_ESCROW_STATUSES: readonly string[] = [
  "FUNDS_LOCKED_IN_ESCROW",
  "RELEASED_TO_WORKER",
];

export type InitiateErrorCode =
  | "unauthenticated"
  | "invalid_argument"
  | "job_not_found"
  | "not_job_owner"
  | "invalid_job_state"
  | "already_funded"
  | "amount_mismatch"
  | "config_error"
  | "duplicate_request"
  | "provider_error"
  | "provider_timeout";

export type InitiateError =
  | { code: "unauthenticated"; message: string }
  | { code: "invalid_argument"; message: string }
  | { code: "job_not_found"; message: string }
  | { code: "not_job_owner"; message: string }
  | { code: "invalid_job_state"; message: string }
  | { code: "already_funded"; message: string }
  | { code: "amount_mismatch"; message: string }
  | { code: "config_error"; message: string }
  | { code: "duplicate_request"; message: string; transactionId: string }
  | { code: "provider_error"; message: string; transactionId: string }
  | { code: "provider_timeout"; message: string; transactionId: string };

export type InitiateResult =
  | { ok: true; transactionId: string; providerReferenceId: string; status: CollectionStatus }
  | { ok: false; error: InitiateError };

export interface MomoConfig {
  environment: "sandbox";
  baseUrl: string;
  subscriptionKey: string;
  apiUser: string;
  apiKey: string;
  callbackUrl: string | null;
}


/**
 * Fail-closed sandbox configuration loader.
 *
 * Refuses (returns `{ error }`) unless ALL of the following hold, so this component can
 * never accidentally use production or run uncredentialed:
 *   - `MOMO_ENVIRONMENT` is exactly "sandbox"
 *   - `MOMO_BASE_URL` parses and its host is exactly the MTN sandbox host
 *   - `MTN_SUBSCRIPTION_KEY`, `MTN_API_USER`, `MTN_API_KEY` are all non-empty
 */
export function loadMomoConfig(env: Record<string, string | undefined>): LoadConfigResult {
  const environment = (env.MOMO_ENVIRONMENT || "").trim().toLowerCase();
  if (environment !== "sandbox") {
    return {
      error:
        "MOMO_ENVIRONMENT must be exactly 'sandbox'. Production collection is not permitted by this component (fail-closed).",
    };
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
  if (host !== MOMO_SANDBOX_HOST) {
    return {
      error: `Refusing non-sandbox MoMo host '${host}'. Only '${MOMO_SANDBOX_HOST}' is permitted (fail-closed).`,
    };
  }

  const subscriptionKey = (env.MTN_SUBSCRIPTION_KEY || "").trim();
  const apiUser = (env.MTN_API_USER || "").trim();
  const apiKey = (env.MTN_API_KEY || "").trim();
  if (!subscriptionKey || !apiUser || !apiKey) {
    return {
      error:
        "MTN sandbox credentials are incomplete: MTN_SUBSCRIPTION_KEY, MTN_API_USER and MTN_API_KEY are all required.",
    };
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

/** The subset of a `jobs/{id}` document the collection path trusts. */
export interface JobRecord {
  postedByUid?: string | null;
  assignedProviderId?: string | null;
  assignedProviderUid?: string | null;
  assignedProvider?: string | null;
  assignedWorkerId?: string | null;
  escrowAmount?: number | null;
  status?: string | null;
  escrowStatus?: string | null;
  moneyMovementFrozen?: boolean | null;
  grandTotal?: number | null;
  budget?: number | null;
  momoPhoneNumber?: string | null;
  currency?: string | null;
  /** REM-029 quote fields; validated against the server calculation when present. */
  laborTotal?: number | null;
  materialsSubtotal?: number | null;
  /**
   * Separately identified non-labour charges the parties agreed (transport, call-outs).
   *
   * D-2026-11-24-48: the customer pays these IN FULL and they are never in the fee base. Absent means
   * zero, so every job written before the snapshot carried them is unchanged. Part of the collection
   * total because the committed snapshot's `customerTotalUgx` includes it -- without it the guard
   * below refused every job that had one as "expected labour + materials".
   */
  additionalChargesUgx?: number | null;
  platformFee?: number | null;
  /**
   * GAP-026: the COMMITTED pricing snapshot, written only by the server (`onJobPricedByQuote`,
   * `acceptJobAgreement`) and never by a client -- `firestore.rules` forbids it. Read here because the
   * amount this path collects must be the same figure `escrowRelease` will reconcile the payout
   * against; see `validateCollectionInput`.
   */
  customerTotalUgx?: unknown;
  workerNetEarningsUgx?: unknown;
  commissionUgx?: unknown;
  maintenanceUgx?: unknown;
  platformFeeUgx?: unknown;
  pricingPolicyVersion?: unknown;
  pricingCommissionBps?: unknown;
  pricingMaintenanceBps?: unknown;
  pricingSnapshotVersion?: unknown;
  pricingSnapshotSource?: unknown;
  agreementBindingVersion?: unknown;
  agreementContentHash?: unknown;
}

export interface ValidateCollectionInput {
  job: JobRecord | null;
  callerUid: string | null;
  /** Amount the client claims to pay. Optional; when present it must equal the trusted amount. */
  requestedAmountUgx?: number | null;
  /** Client-supplied phone, used only as a last resort if the job has none. */
  clientPhone?: string | null;
}

export type ValidateCollectionResult =
  | { ok: true; amountUgx: number; payerMsisdn: string }
  | { ok: false; error: InitiateError };

/**
 * Validate a collection request against trusted data. Enforces:
 *  - authenticated caller
 *  - job exists
 *  - caller is the job's immutable owner (`postedByUid`)
 *  - job escrow is not already funded (double-fund guard)
 *  - job status is in the pre-funding allowlist
 *  - trusted amount is a positive whole number of UGX
 *  - a client-supplied amount, if any, matches the trusted amount exactly
 *  - a payer MSISDN is derivable (from the job's phone, else the client phone)
 */
export function validateCollectionInput(input: ValidateCollectionInput): ValidateCollectionResult {
  const { job, callerUid } = input;

  if (!callerUid) {
    return { ok: false, error: { code: "unauthenticated", message: "Authentication required to start a collection." } };
  }
  if (!job) {
    return { ok: false, error: { code: "job_not_found", message: "Job not found." } };
  }
  if (!job.postedByUid || job.postedByUid !== callerUid) {
    return { ok: false, error: { code: "not_job_owner", message: "Only the job owner may fund this job." } };
  }

  const escrow = typeof job.escrowStatus === "string" ? job.escrowStatus.trim() : "";
  if (escrow && COLLECTION_FUNDED_ESCROW_STATUSES.includes(escrow)) {
    return {
      ok: false,
      error: { code: "already_funded", message: `Funds are already locked for this job (escrow '${escrow}').` },
    };
  }

  // Confirmation can lock only QUOTE_PENDING. Collecting against any other or malformed escrow
  // state risks taking money that cannot be locked safely, including after refund or during review.
  if (job.escrowStatus !== "QUOTE_PENDING") {
    return { ok: false, error: { code: "invalid_job_state", message: "Escrow is not in a collectable state; review before collecting." } };
  }
  // An incapacity report freezes money movement. Refuse malformed freeze flags as well as true;
  // a missing/null legacy flag is treated like false, consistently with existing job documents.
  if (job.moneyMovementFrozen != null && job.moneyMovementFrozen !== false) {
    return { ok: false, error: { code: "invalid_job_state", message: "Money movement is frozen or requires review." } };
  }

  const status = (job.status || "").trim();
  if (!COLLECTION_ALLOWED_JOB_STATUSES.includes(status)) {
    return {
      ok: false,
      error: { code: "invalid_job_state", message: `Cannot collect payment for a job in status '${status}'.` },
    };
  }

  // Additional charges are part of the bill only when a complete committed snapshot can also carry
  // them through payout and the fee ledger. Validate the durable value even on legacy jobs without a
  // labour line; do not silently ignore malformed/nonzero charges on that fallback path.
  const additionalRaw = job.additionalChargesUgx;
  const additional = additionalRaw == null ? 0 : additionalRaw;
  if (typeof additional !== "number" || !Number.isSafeInteger(additional) || additional < 0) {
    return {
      ok: false,
      error: { code: "amount_mismatch", message: "This job records additional charges that are not a safe whole UGX amount." },
    };
  }

  // REM-029: the fee/total on the job must be the server's calculation (see `pricing.ts`).
  // The arithmetic is repeated here rather than imported so this module stays dependency-free
  // for `node --test`; `pricing.test.mjs` is the reference implementation.
  if (job.laborTotal != null) {
    const labor = job.laborTotal;
    const materials = job.materialsSubtotal ?? 0;
    // Legacy Firestore REAL/double values still arrive as JavaScript numbers. Numeric strings are not
    // legacy money evidence: never coerce a malformed stored value into an authorized price.
    if (typeof labor !== "number" || typeof materials !== "number" ||
        !Number.isSafeInteger(labor) || labor <= 0 || !Number.isSafeInteger(materials) || materials < 0) {
      return {
        ok: false,
        error: { code: "amount_mismatch", message: "Quote components must be numeric safe whole UGX amounts." },
      };
    }
    // D-2026-11-24-48: THE CUSTOMER PAYS NO PLATFORM FEE.
    //
    // Until this change the expected collection was `labour + materials + fee` -- the customer was
    // asked for 110,000 on a 100,000 labour job. The owner has now made the final decision that the
    // WORKER bears the 10% (5% commission + 5% maintenance) and the customer pays the agreed amount
    // only. Collecting the old total now would over-collect from the customer by the full fee AND
    // deduct it again from the worker, charging the platform twice for one job.
    //
    // The expected total is therefore `labour + materials + agreed additional charges`, with no fee
    // term at all. The additional charges were missing from this sum: a job with 7,500 of agreed
    // transport had a committed price of 107,500 and was refused here as "expected 100,000", so such a
    // job could not be collected at all -- and the snapshot guard below compares the committed price
    // against this same number, so adding them here is what makes the two agree.
    const expectedTotal = labor + materials + additional;
    if (!Number.isSafeInteger(expectedTotal)) {
      return {
        ok: false,
        error: { code: "amount_mismatch", message: "Quote total exceeds the safe integer range." },
      };
    }
    // A stored `platformFee` on a job is now the worker's deduction, not part of the customer's bill,
    // and the server derives it -- so a client may not state a different one. Zero and absent are both
    // accepted for legacy documents written before the policy changed, because those jobs genuinely
    // recorded nothing; what is refused is a non-zero figure that the policy did not produce.
    if (job.platformFee != null &&
        (typeof job.platformFee !== "number" || !Number.isSafeInteger(job.platformFee) || job.platformFee !== 0)) {
      return {
        ok: false,
        error: {
          code: "amount_mismatch",
          message: "This job records a malformed or non-zero customer platform fee. Under the approved policy the customer pays labour and materials only; re-quote the job before collecting.",
        },
      };
    }
    if (typeof job.grandTotal !== "number" || !Number.isSafeInteger(job.grandTotal) || job.grandTotal !== expectedTotal) {
      return {
        ok: false,
        error: { code: "amount_mismatch", message: `Grand total mismatch: expected ${expectedTotal}.` },
      };
    }
  }

  const trustedAmountRaw = job.grandTotal ?? job.budget ?? null;
  if (trustedAmountRaw == null || !Number.isFinite(trustedAmountRaw) || trustedAmountRaw <= 0) {
    return {
      ok: false,
      error: { code: "invalid_argument", message: "Job has no valid positive amount to collect." },
    };
  }
  if (!Number.isSafeInteger(trustedAmountRaw)) {
    return {
      ok: false,
      error: { code: "invalid_argument", message: "Job amount must be a safe whole number of UGX." },
    };
  }
  const trustedAmount = trustedAmountRaw;

  // ===========================================================================================
  // GAP-026: THE PRICE PREPARED HERE MUST BE THE PRICE THE PAYOUT WILL RECONCILE AGAINST.
  // ===========================================================================================
  //
  // This path used to trust `grandTotal` and nothing else. `escrowRelease` does not: it pays
  // `workerNetEarningsUgx` from the committed snapshot and bounds that payout by `customerTotalUgx`
  // -- see the comment there, where a snapshot-bearing job was rejected because the ceiling was read
  // from the wrong field. So the two ends of one job's money were reading DIFFERENT fields: the
  // collection asked for `grandTotal`, and the release checked against `customerTotalUgx`. A job whose
  // snapshot said one number and whose `grandTotal` said another would collect the second and then
  // refuse to pay out against the first -- money held with no payout path.
  //
  // Nothing here recomputes the price. The snapshot is the authority; this only refuses to collect a
  // figure that disagrees with it. The snapshot is written by the server after acceptance, and
  // `firestore.rules` stops a client writing it, so this cannot be steered from a device.
  //
  const hasSnapshot = hasExistingSnapshotEvidence(job as unknown as Record<string, unknown>);
  // Legacy rows with no snapshot retain their documented payout fallback. A positive extra charge is
  // different: the fallback cannot carry it into the payout, so collecting it without a complete
  // committed snapshot could hold a customer payment that cannot be reconciled later.
  if (!hasSnapshot && additional > 0) {
    return {
      ok: false,
      error: {
        code: "amount_mismatch",
        message: "Additional charges require a complete committed pricing snapshot before collection. Nothing has been charged.",
      },
    };
  }
  if (hasSnapshot) {
    const snapshotTotal = job.customerTotalUgx;
    if (snapshotTotal == null) {
      return {
        ok: false,
        error: {
          code: "amount_mismatch",
          message:
            "This job carries pricing snapshot evidence with no customer total; the amount to collect cannot be verified. Nothing has been charged.",
        },
      };
    }
    if (typeof snapshotTotal !== "number" || !Number.isSafeInteger(snapshotTotal) || snapshotTotal <= 0) {
      return {
        ok: false,
        error: {
          code: "amount_mismatch",
          message: "This job's pricing snapshot records an amount that is not a positive whole UGX figure; refusing to collect it.",
        },
      };
    }
    if (snapshotTotal !== trustedAmount) {
      return {
        ok: false,
        error: {
          code: "amount_mismatch",
          message: `This job's committed price is ${snapshotTotal} but the collection would ask for ${trustedAmount}. The two must agree before money moves; nothing has been charged.`,
        },
      };
    }

    // Use the same complete arithmetic and schema/source validation as the payout decision. Refuse
    // malformed or partial snapshot evidence before collection, not after customer funds may be held.
    const snapshotNet = job.workerNetEarningsUgx;
    if (typeof snapshotNet !== "number" || !Number.isSafeInteger(snapshotNet) || snapshotNet < 0) {
      return {
        ok: false,
        error: { code: "amount_mismatch", message: "This job's pricing snapshot is missing a valid worker net; refusing to collect." },
      };
    }
    const snapshotMismatch = reconcileSnapshotPayout(job as ReleaseJobView, snapshotNet);
    if (snapshotMismatch) {
      return {
        ok: false,
        error: {
          code: "amount_mismatch",
          message: `This job's committed pricing snapshot requires review: ${snapshotMismatch} Nothing has been charged.`,
        },
      };
    }
  }

  // The release policy selects labour, then escrowAmount, then budget. For legacy jobs
  // without labour, validate that exact fallback before asking the provider for money.
  if (job.laborTotal == null) {
    const payable = job.escrowAmount ?? job.budget;
    if (typeof payable !== "number" || !Number.isSafeInteger(payable) || payable <= 0 || payable > trustedAmount) {
      return { ok: false, error: { code: "amount_mismatch", message: "Legacy payable amount must be a positive whole amount no greater than the collection." } };
    }
  }

  if (input.requestedAmountUgx != null && input.requestedAmountUgx !== trustedAmount) {
    return {
      ok: false,
      error: {
        code: "amount_mismatch",
        message: `Requested amount ${input.requestedAmountUgx} does not match the job amount ${trustedAmount}. The backend amount is authoritative.`,
      },
    };
  }

  // N7: a legacy job's stored number may be the retired placeholder. Ignore it exactly like a
  // missing number so the resident's own input is used instead.
  const storedMsisdn = normalizeMsisdn(job.momoPhoneNumber);
  const placeholderMsisdn = normalizeMsisdn(RETIRED_PLACEHOLDER_MOMO_NUMBER);
  const payerMsisdn =
    (storedMsisdn && storedMsisdn !== placeholderMsisdn ? storedMsisdn : null) ||
    normalizeMsisdn(input.clientPhone);
  if (!payerMsisdn) {
    return { ok: false, error: { code: "invalid_argument", message: "No valid payer mobile money number is available." } };
  }

  return { ok: true, amountUgx: trustedAmount, payerMsisdn };
}

/** MTN RequestToPay request body (matches the Collection API contract). */
export interface RequestToPayPayload {
  amount: string;
  currency: string;
  externalId: string;
  payer: { partyIdType: "MSISDN"; partyId: string };
  payerMessage: string;
  payeeNote: string;
}

/**
 * REM-004: the server-side RequestToPay payload, and the only implementation of it.
 *
 * The client used to carry its own `MoMoRequestToPayRequest`/`Response`/`MoMoPayer`/`MoMoAmount` data
 * classes, in a file named for this gateway. Nothing constructed them: all collection traffic went
 * through the `createMoMoCollection` callable, which builds the payload here with the backend as the
 * authority. They were deleted in REM-004 rather than kept "for reference", because a second copy of a
 * money payload shape is a copy that will silently disagree with this one the first time MTN changes a
 * field. Git history has them; the code does not.
 */
export function buildRequestToPayPayload(input: {
  amountUgx: number;
  externalId: string;
  payerMsisdn: string;
  payerMessage?: string;
  payeeNote?: string;
}): RequestToPayPayload {
  return {
    amount: String(input.amountUgx),
    currency: PAYMENT_CURRENCY,
    externalId: input.externalId,
    payer: { partyIdType: "MSISDN", partyId: input.payerMsisdn },
    payerMessage: input.payerMessage || "Skills Exchange payment. Please approve on your handset.",
    payeeNote: input.payeeNote || `Skills Exchange job ${input.externalId}`,
  };
}

/**
 * HTTP 202 from RequestToPay means the provider accepted the request and pushed a prompt
 * to the payer's handset. It is explicitly NOT proof of payment. Only 202 is treated as
 * an accepted *initiation*; every other code is a failure. Success is never derived here.
 */
export function isProviderAccepted(statusCode: number): boolean {
  return statusCode === 202;
}

/** Map a provider-reported transaction status to the platform vocabulary. */
export function mapProviderTransactionStatus(providerStatus: string): CollectionStatus {
  const s = (providerStatus || "").trim().toUpperCase();
  if (s === "SUCCESSFUL") return "SUCCESSFUL";
  if (s === "FAILED") return "FAILED";
  if (s === "PENDING") return "PENDING";
  // The current MTN status adapter recognizes only PENDING/SUCCESSFUL/FAILED. In particular,
  // unknown labels must not be collapsed to PENDING, and EXPIRED/REVERSED need provider evidence
  // plus an approved adapter before the contract can persist those outcomes.
  return "UNKNOWN";
}

/**
 * Normalise an MSISDN to digits-only Uganda form: leading trunk `0` -> country code `256`,
 * a bare 9-digit national number -> prefixed with `256`. Returns null if not usable.
 * The payer phone is normally taken from the trusted job document, not the client.
 */
export function normalizeMsisdn(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let digits = raw.replace(/[^\d]/g, "");
  if (!digits) return null;
  if (digits.startsWith("256")) {
    // already country-coded
  } else if (digits.startsWith("0")) {
    digits = "256" + digits.slice(1);
  } else if (digits.length === 9) {
    digits = "256" + digits;
  }
  // Uganda mobile MSISDN is 256 + 9 digits = 12 digits.
  if (!/^256\d{9}$/.test(digits)) return null;
  return digits;
}

export type LoadConfigResult = MomoConfig | { error: string };

async function persistInitiationOutcome(
  deps: CollectionDeps,
  transactionId: string,
  providerReferenceId: string,
  outcome: ProviderInitiationOutcome,
): Promise<boolean> {
  try {
    return await deps.recordInitiationOutcome(transactionId, providerReferenceId, outcome);
  } catch {
    // The durable INITIATED reservation remains and blocks retry; never turn a write failure into
    // an assertion that the provider request failed or that no money moved.
    return false;
  }
}

/** A durable transaction record persisted to `momo_transactions`. */
export interface CollectionTransactionRecord {
  paymentContractVersion: 1;
  transactionId: string;
  provider: typeof COLLECTION_PROVIDER;
  providerReferenceId: string;
  jobId: string;
  /** Authenticated customer/payer UID. */
  clientUid: string;
  amount: number;
  currency: typeof PAYMENT_CURRENCY;
  purpose: typeof COLLECTION_PURPOSE;
  idempotencyKey: string;
  status: CollectionStatus;
  initiationState: "INITIATED" | "ACCEPTED" | "UNKNOWN";
  reconciliationState: "NOT_REQUIRED" | "OPEN" | "RECONCILED";
  auditSequence: number;
  createdAt: number;
  providerStatusCode?: number;
  error?: string;
}

/** Dependencies injected by `index.ts` (real axios + Admin SDK). All fake-able in tests. */
export interface CollectionDeps {
  /** Mint a fresh provider reference id (server UUID). Injected for deterministic tests. */
  randomUuid(): string;
  /** Wall-clock millis for record timestamps. */
  now(): number;
  /** Read the trusted job document (Admin SDK, bypasses client-controlled values). */
  getJob(jobId: string): Promise<JobRecord | null>;
  /** Idempotency lookup: any earlier collection attempt for this job+authenticated customer. */
  findPendingCollection(jobId: string, clientUid: string): Promise<{ transactionId: string } | null>;
  /** Exchange API user credentials for a short-lived bearer token. */
  acquireToken(config: MomoConfig): Promise<{ ok: true; token: string } | { ok: false; error: string }>;
  /** Issue the RequestToPay. Returns the HTTP status on response, or a network error. */
  requestToPay(
    config: MomoConfig,
    args: { token: string; referenceId: string; payload: RequestToPayPayload }
  ): Promise<{ statusCode: number } | { networkError: true; timeout: boolean; error: string }>;
  /** Atomically revalidate job, reserve it, and create the INITIATED record before provider contact. */
  reserveCollection(input: InitiateInput, transactionId: string, providerReferenceId: string, now: number, expectedJob: JobRecord): Promise<ValidateCollectionResult>;
  /** Persist HTTP acceptance/ambiguity without ever treating it as provider-confirmed collection. */
  recordInitiationOutcome(
    transactionId: string,
    providerReferenceId: string,
    outcome: ProviderInitiationOutcome,
  ): Promise<boolean>;
}

export interface InitiateInput {
  jobId: string;
  callerUid: string | null;
  env: Record<string, string | undefined>;
  requestedAmountUgx?: number | null;
  clientPhone?: string | null;
  payerMessage?: string;
  payeeNote?: string;
}

/**
 * Orchestrate a sandbox collection initiation end to end using injected dependencies.
 *
 * Ordering is deliberate: fail-closed config first, then idempotency (before any provider
 * call), then trusted-job validation and token. The reservation revalidates the current job and
 * atomically creates an INITIATED record before RequestToPay. HTTP 202 is recorded as initiation
 * acceptance and then PENDING, never collection success. A non-202 or network error remains UNKNOWN;
 * the reservation blocks retries until provider verification or an authorized reconciliation.
 */
export async function initiateCollection(input: InitiateInput, deps: CollectionDeps): Promise<InitiateResult> {
  if (!input.callerUid) {
    return { ok: false, error: { code: "unauthenticated", message: "Authentication required to start a collection." } };
  }
  if (input.callerUid.trim() !== input.callerUid || input.callerUid.includes("/")) {
    return { ok: false, error: { code: "invalid_argument", message: "Authenticated customer identity is malformed." } };
  }
  if (!input.jobId || input.jobId.trim() !== input.jobId || input.jobId.includes("/")) {
    return { ok: false, error: { code: "invalid_argument", message: "A valid jobId is required." } };
  }

  // 1. Fail-closed configuration. Never proceed to a provider call without verified sandbox creds.
  const config = loadMomoConfig(input.env);
  if ("error" in config) {
    return { ok: false, error: { code: "config_error", message: config.error } };
  }

  // 2. Idempotency BEFORE touching the provider: a duplicate request short-circuits.
  const existing = await deps.findPendingCollection(input.jobId, input.callerUid);
  if (existing) {
    return {
      ok: false,
      error: {
        code: "duplicate_request",
        message: "A prior collection attempt exists for this job. Resolve its current status before trying again.",
        transactionId: existing.transactionId,
      },
    };
  }

  // 3. Validate against the TRUSTED job document.
  const job = await deps.getJob(input.jobId);
  const validation = validateCollectionInput({
    job,
    callerUid: input.callerUid,
    requestedAmountUgx: input.requestedAmountUgx ?? null,
    clientPhone: input.clientPhone ?? null,
  });
  if (!validation.ok) {
    return { ok: false, error: validation.error };
  }

  const expectedJob = { ...job! };

  // 4. Acquire a provider token (server-side only).
  const token = await deps.acquireToken(config);
  if (!token.ok) {
    return { ok: false, error: { code: "config_error", message: token.error } };
  }

  // 5. Build the RequestToPay with a REAL server-minted reference id (no fabricated ref).
  const providerReferenceId = deps.randomUuid();
  const transactionId = `MOMO-${providerReferenceId}`;
  // The storage implementation must serialize competing requests and revalidate against the
  // current job in the same transaction that creates the durable record and freezes the job.
  // Initial validation implies a non-null job; bind reservation to this exact pricing snapshot.
  const reserved = await deps.reserveCollection(input, transactionId, providerReferenceId, deps.now(), expectedJob);
  if (!reserved.ok) return { ok: false, error: reserved.error };
  const payload = buildRequestToPayPayload({
    amountUgx: reserved.amountUgx,
    externalId: input.jobId,
    payerMsisdn: reserved.payerMsisdn,
    payerMessage: input.payerMessage,
    payeeNote: input.payeeNote,
  });

  const rtp = await deps.requestToPay(config, { token: token.token, referenceId: providerReferenceId, payload });
  let initiation: ProviderInitiationOutcome;
  if ("networkError" in rtp) {
    initiation = {
      kind: "UNKNOWN",
      reason: "network_error",
      recordedAt: deps.now(),
    };
    const recorded = await persistInitiationOutcome(deps, transactionId, providerReferenceId, initiation);
    return { ok: false, error: {
      code: rtp.timeout ? "provider_timeout" : "provider_error",
      message: recorded
        ? "Payment status is unknown. Do not retry until the provider status is checked."
        : "The provider request may have reached the payer, but its outcome could not be durably recorded. Do not retry; reconcile this reference.",
      transactionId,
    } };
  }
  if (!isProviderAccepted(rtp.statusCode)) {
    initiation = {
      kind: "UNKNOWN",
      statusCode: rtp.statusCode,
      reason: "unexpected_http_status",
      recordedAt: deps.now(),
    };
    const recorded = await persistInitiationOutcome(deps, transactionId, providerReferenceId, initiation);
    return { ok: false, error: {
      code: "provider_error",
      message: recorded
        ? "Payment status is unknown. Do not retry until the provider status is checked."
        : "The provider response could not be durably recorded. Do not retry; reconcile this reference.",
      transactionId,
    } };
  }

  initiation = { kind: "ACCEPTED", statusCode: 202, recordedAt: deps.now() };
  if (!await persistInitiationOutcome(deps, transactionId, providerReferenceId, initiation)) {
    return { ok: false, error: {
      code: "provider_error",
      message: "The provider accepted the request, but its result could not be durably recorded. Do not retry; reconcile this reference.",
      transactionId,
    } };
  }

  // HTTP 202 records initiation acceptance only. Provider confirmation and escrow application
  // are separate state transitions and are never derived from this response.
  return { ok: true, transactionId, providerReferenceId, status: "PENDING" };
}

