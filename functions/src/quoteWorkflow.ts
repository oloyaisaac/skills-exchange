import { createHash } from "node:crypto";
import { FieldPath, type Firestore, type Transaction } from "firebase-admin/firestore";
import { HttpsError } from "firebase-functions/v1/https";
import { buildPricingSnapshot, pricingSnapshotJobFields, hasExistingSnapshotEvidence } from "./pricingSnapshot";
import { hasNoJobLevelMoneyMovementEvidence } from "./pricingSafety";
import { blockIdFor } from "./blocking";
import { decideRegistrationAge } from "./ageEligibility";
import { requiresLicence } from "./tradeLicensing";
import { OPEN_TO_WORKERS } from "./matching/jobStatusVocabulary";
import { workerKycIsApproved } from "./matching/kycStatus";
import { toEpochMs } from "./matching/persistence";
import { enforcementStateDocumentPath, hasLegacyEnforcementHold, isRestrictedAt } from "./enforcement.js";

export const QUOTE_WORKFLOW_VERSION = "server-quote-v1";
type Row = Record<string, any>;
const fail = (message: string): never => { throw new HttpsError("failed-precondition", message); };
function id(value: unknown): string {
  if (typeof value !== "string" || !value || value.length > 128 || /[\s/\x00-\x1f\x7f]/.test(value) || value === "." || value === "..") {
    throw new HttpsError("invalid-argument", "A valid job or quote reference is required.");
  }
  return value;
}
function object(raw: unknown, keys: string[]): Row {
  if (!raw || typeof raw !== "object" || Array.isArray(raw) || Object.keys(raw).some(k => !keys.includes(k))) {
    throw new HttpsError("invalid-argument", "Send only the quote proposal or decision fields.");
  }
  return raw as Row;
}
/** Exact decimal multiplication of the JSON number representations; never float-authorised money. */
function decimal(value: unknown): [bigint, bigint] {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0 || value > Number.MAX_SAFE_INTEGER) {
    throw new HttpsError("invalid-argument", "Rate and hours must be positive finite numbers.");
  }
  const [mantissa, exponent = "0"] = String(value).toLowerCase().split("e");
  const scale = (mantissa.split(".")[1]?.length ?? 0) - Number(exponent);
  const digits = BigInt(mantissa.replace(".", ""));
  return scale >= 0 ? [digits, 10n ** BigInt(scale)] : [digits * 10n ** BigInt(-scale), 1n];
}
export function validateQuoteProposal(raw: unknown) {
  const data = object(raw, ["jobId", "proposedRate", "proposedHours", "notes"]);
  const jobId = id(data.jobId);
  if (typeof data.notes !== "string" || data.notes.length > 500) {
    throw new HttpsError("invalid-argument", "Quote notes must be at most 500 characters.");
  }
  const [rn, rd] = decimal(data.proposedRate), [hn, hd] = decimal(data.proposedHours);
  const rateMinorNumerator = rn * 100n;
  const maxSafeMinor = BigInt(Number.MAX_SAFE_INTEGER);
  if (rateMinorNumerator % rd !== 0n || rateMinorNumerator / rd < 1n || rateMinorNumerator / rd > maxSafeMinor) {
    throw new HttpsError("invalid-argument", "The proposed hourly rate must be exactly representable in minor units within the supported range.");
  }
  const numerator = rn * hn, denominator = rd * hd;
  // Current collection/fee policy takes whole UGX. Do not silently round the worker's agreed total.
  if (numerator % denominator !== 0n || numerator / denominator < 1n ||
      (numerator / denominator) * 100n > maxSafeMinor) {
    throw new HttpsError("invalid-argument", "Rate times hours must be a positive whole-UGX total within the supported range. Adjust the proposal; it was not submitted.");
  }
  const laborTotal = Number(numerator / denominator);
  return { jobId, proposedRate: data.proposedRate as number, proposedHours: data.proposedHours as number,
    notes: data.notes, laborTotal, totalQuoteMinor: laborTotal * 100 };
}
const TERMS = ["id", "jobId", "workerId", "workerName", "proposedRate", "proposedHours", "totalQuoteMinor", "notes", "submittedAt"];
function quoteView(row: Row): Row {
  return Object.fromEntries([...TERMS, "status", "respondedAt", "workflowVersion"].filter(k => row[k] !== undefined).map(k => [k, row[k]]));
}
const JOB_FIELDS = ["title", "category", "description", "district", "postedByUid", "postedByResident", "urgency",
  "budget", "status", "assignedProviderUid", "assignedProviderName", "createdTimestamp", "estimatedHours", "materialsCost",
  "safetyFee", "laborHours", "laborRate", "laborTotal", "materialsSubtotal", "platformFee", "grandTotal", "escrowStatus",
  "customerTotalUgx", "workerNetEarningsUgx", "pricingSnapshotVersion", "acceptedQuoteId", "quoteWorkflowVersion"];
function bounded<T>(value: T): T {
  if (Buffer.byteLength(JSON.stringify(value), "utf8") > 2 * 1024 * 1024) {
    throw new HttpsError("resource-exhausted", "Quote state exceeds this view's size limit; no partial state was returned.");
  }
  return value;
}
function jobView(uid: string, jobId: string, row: Row): Row {
  // Arrival verification is participant-only. Never project the PIN, phone or precise location.
  const participant = row.postedByUid === uid || row.assignedProviderUid === uid;
  return { id: jobId, ...Object.fromEntries(JOB_FIELDS.filter(k => row[k] !== undefined).map(k => [k, row[k]])),
    ...(participant && row.isDoorstepVerified !== undefined ? { isDoorstepVerified: row.isDoorstepVerified } : {}) };
}
/** A losing bidder may read their own quote, not the selected worker's price or identity. */
function canReadSharedJob(uid: string, job: Row): boolean {
  return job.postedByUid === uid || job.assignedProviderUid === uid ||
    (OPEN_TO_WORKERS.has(job.status) && !job.assignedProviderUid && !job.assignedProviderId && !hasExistingSnapshotEvidence(job));
}
function submissionJobView(uid: string, jobId: string, job: Row): Row {
  return canReadSharedJob(uid, job) ? jobView(uid, jobId, job) : { id: jobId, status: job.status };
}
function open(job: Row, now: number): void {
  if (!OPEN_TO_WORKERS.has(job.status) || typeof job.postedByUid !== "string" || !job.postedByUid ||
      ["moneyMovementFrozen", "timersSuspended"].some(k => job[k] !== undefined && job[k] !== false) ||
      (job.isVisible !== undefined && job.isVisible !== true) || job.moderationStatus === "REFUSED" ||
      typeof job.category !== "string" || !job.category.trim() ||
      ["assignedProviderUid", "assignedProviderId", "assignedWorkerId", "assignedProvider", "acceptedQuoteId"].some(k => job[k] != null && job[k] !== "") ||
      (!hasNoJobLevelMoneyMovementEvidence(job) || (job.escrowAmount !== undefined && job.escrowAmount !== 0))) fail("This job is not open for a quote decision. Refresh its current state.");
  if (job.expiresAt != null) {
    const expiry = toEpochMs(job.expiresAt);
    if (expiry === null || expiry <= now) fail("This job has expired or needs an expiry review.");
  }
}
async function writeGate(db: Firestore, tx: Transaction, uid: string, now: number): Promise<void> {
  const [config, user] = await Promise.all([tx.get(db.collection("platform_config").doc("features")), tx.get(db.collection("users").doc(uid))]);
  const paused = config.get("pausedCapabilities");
  if (paused !== undefined && (!Array.isArray(paused) || paused.includes("NEW_WORK"))) fail("New work is temporarily paused.");
  const row = user.data() ?? {};
  if (decideRegistrationAge({ adultConfirmed: row.adultConfirmed, confirmedAt: row.ageConfirmedAt,
      policyVersion: row.agePolicyVersion, now }).kind !== "ALLOW" || hasLegacyEnforcementHold(row)) {
    fail("Current account eligibility must be confirmed before quoting or selecting a worker.");
  }
}
async function eligible(db: Firestore, tx: Transaction, uid: string, job: Row, now: number): Promise<string> {
  const [user, provider, kyc, outgoing, incoming, enforcementState, enforcementFence] = await Promise.all([
    tx.get(db.collection("users").doc(uid)), tx.get(db.collection("providers").doc(uid)),
    tx.get(db.collection("worker_kyc").doc(uid)),
    tx.get(db.collection("blocked_users").doc(blockIdFor(uid, job.postedByUid))),
    tx.get(db.collection("blocked_users").doc(blockIdFor(job.postedByUid, uid))),
    tx.get(db.doc(enforcementStateDocumentPath(uid))),
    tx.get(db.collection("enforcement_fences").doc(uid)),
  ]);
  // The aggregate is the restriction authority and conflicts with every update to it. The legacy
  // fence remains coordination metadata for flag-only activation/deactivation writers.
  void enforcementFence;
  const p = provider.data() ?? {}, u = user.data() ?? {}, k = kyc.data() ?? {};
  if (isRestrictedAt(
    enforcementState.exists ? enforcementState.data() : undefined,
    uid,
    "accept_job",
    now,
  )) {
    fail("A current account restriction prevents this worker from accepting jobs.");
  }
  if (decideRegistrationAge({ adultConfirmed: u.adultConfirmed, confirmedAt: u.ageConfirmedAt, policyVersion: u.agePolicyVersion, now }).kind !== "ALLOW") fail("The worker must confirm current age eligibility.");
  if (!user.exists || !provider.exists || !kyc.exists || p.isActivated !== true || !workerKycIsApproved(k) ||
      [p, u].some(hasLegacyEnforcementHold) ||
      outgoing.exists || incoming.exists || uid === job.postedByUid) fail("The worker is not currently eligible to quote or be hired for this job.");
  if (requiresLicence(job.category)) {
    const licence = await tx.get(db.collection("trade_licences").doc(`${uid}_${String(job.category).trim()}`));
    const l = licence.data() ?? {};
    if (!licence.exists || l.trade !== String(job.category).trim() || l.status !== "APPROVED" ||
        (l.expiresAt !== undefined && (typeof l.expiresAt !== "number" || !Number.isSafeInteger(l.expiresAt) ||
          l.expiresAt < 0 || (l.expiresAt !== 0 && l.expiresAt <= now)))) fail("A current approved trade licence is required.");
  }
  const name = typeof u.fullName === "string" ? u.fullName : p.name;
  if (typeof name !== "string" || !name.trim() || name.length > 200) fail("The worker profile needs review before submitting a quote.");
  return name;
}
/** Exact retries derive the same ID across devices/restarts. Changed proposals never overwrite it. */
export async function submitJobQuote(db: Firestore, uid: string, raw: unknown) {
  id(uid);
  const proposal = validateQuoteProposal(raw);
  const quoteId = `quote_${createHash("sha256").update(JSON.stringify([uid, proposal])).digest("hex")}`;
  const jobRef = db.collection("jobs").doc(proposal.jobId), ref = db.collection("job_quotes").doc(quoteId);
  return db.runTransaction(async tx => {
    const [jobSnap, prior] = await Promise.all([tx.get(jobRef), tx.get(ref)]);
    if (!jobSnap.exists) throw new HttpsError("not-found", "The job does not exist.");
    const job = jobSnap.data() ?? {};
    if (prior.exists) {
      const row = prior.data() ?? {};
      if (row.workerId !== uid || row.jobId !== proposal.jobId || row.workflowVersion !== QUOTE_WORKFLOW_VERSION ||
          Object.entries(proposal).some(([key, value]) => row[key] !== value)) fail("The quote reference needs review; it was not overwritten.");
      return { success: true, quote: quoteView({ ...row, id: quoteId }), job: submissionJobView(uid, proposal.jobId, job), alreadySubmitted: true };
    }
    const now = Date.now(); open(job, now);
    await writeGate(db, tx, uid, now);
    const workerName = await eligible(db, tx, uid, job, now);
    const pending = await tx.get(db.collection("job_quotes").where("jobId", "==", proposal.jobId)
      .where("workerId", "==", uid).where("status", "==", "PENDING").limit(1));
    if (!pending.empty) fail("A pending quote already exists for this worker and job. Refresh the current quote.");
    const revision = job.quoteRevision ?? 0;
    if (!Number.isSafeInteger(revision) || revision < 0 || revision >= Number.MAX_SAFE_INTEGER) fail("The quote revision needs review.");
    const row = { id: quoteId, ...proposal, workerId: uid, workerName, status: "PENDING", submittedAt: now,
      respondedAt: 0, workflowVersion: QUOTE_WORKFLOW_VERSION, materialsSubtotal: 0 };
    const patch = { status: "QUOTED", quoteRevision: revision + 1, quoteWorkflowVersion: QUOTE_WORKFLOW_VERSION };
    tx.create(ref, row); tx.update(jobRef, patch);
    return { success: true, quote: quoteView(row), job: jobView(uid, proposal.jobId, { ...job, ...patch }), alreadySubmitted: false };
  });
}

export async function decideJobQuote(db: Firestore, uid: string, raw: unknown) {
  id(uid);
  const data = object(raw, ["jobId", "quoteId", "accept", "shownTerms"]);
  const jobId = id(data.jobId), quoteId = id(data.quoteId);
  if (typeof data.accept !== "boolean") throw new HttpsError("invalid-argument", "Choose accept or reject.");
  const shown = object(data.shownTerms, TERMS);
  if (TERMS.some(k => !Object.prototype.hasOwnProperty.call(shown, k))) throw new HttpsError("invalid-argument", "The complete displayed quote terms are required.");
  const jobRef = db.collection("jobs").doc(jobId), ref = db.collection("job_quotes").doc(quoteId);
  return db.runTransaction(async tx => {
    const [jobSnap, quoteSnap] = await Promise.all([tx.get(jobRef), tx.get(ref)]);
    if (!jobSnap.exists || jobSnap.get("postedByUid") !== uid) throw new HttpsError("not-found", "No owned job matches that reference.");
    if (!quoteSnap.exists) throw new HttpsError("not-found", "The quote does not exist.");
    const job = jobSnap.data() ?? {}, quote = { ...quoteSnap.data(), id: quoteId } as Row;
    if (quote.jobId !== jobId || quote.workflowVersion !== QUOTE_WORKFLOW_VERSION || TERMS.some(k => quote[k] !== shown[k])) {
      fail("The quote changed or is a legacy proposal needing review. Refresh the current terms.");
    }
    const desired = data.accept ? "ACCEPTED" : "REJECTED";
    if (quote.status === desired && quote.decidedBy === uid &&
        (!data.accept || (job.acceptedQuoteId === quoteId && job.assignedProviderUid === quote.workerId &&
          job.pricingSnapshotVersion === "worker-deducted-v1" && quote.acceptedPricing &&
          Object.entries(quote.acceptedPricing).every(([key, value]) => Object.is(job[key], value))))) {
      return { success: true, quote: quoteView(quote), job: jobView(uid, jobId, job), alreadyDecided: true };
    }
    if (quote.status !== "PENDING") fail("This quote already has a different decision.");
    const now = Date.now(); open(job, now);
    await writeGate(db, tx, uid, now);
    let patch: Row = {};
    if (data.accept) {
      await eligible(db, tx, quote.workerId, job, now);
      if (job.materialsSubtotal !== undefined && job.materialsSubtotal !== 0) fail("This job includes materials; use an explicit agreement rather than replacing it with a labour-only quote.");
      // This proposal contract has no field for agreed extras, but the snapshot below writes zero.
      // Never erase or coerce a present amount (including null/string/negative values) into a labour-only price.
      if (job.additionalChargesUgx !== undefined &&
          (typeof job.additionalChargesUgx !== "number" || !Number.isSafeInteger(job.additionalChargesUgx) ||
            job.additionalChargesUgx !== 0)) {
        fail("This job includes existing or malformed additional charges; use an explicit agreement rather than replacing them with a labour-only quote.");
      }
      const parsed = validateQuoteProposal({ jobId, proposedRate: quote.proposedRate, proposedHours: quote.proposedHours, notes: quote.notes });
      if (quote.totalQuoteMinor !== parsed.totalQuoteMinor || quote.laborTotal !== parsed.laborTotal || quote.materialsSubtotal !== 0 ||
          hasExistingSnapshotEvidence(job)) fail("Stored pricing needs reconciliation before acceptance.");
      // Historical movement without job-level markers is still evidence. Never reprice it.
      for (const collection of ["momo_transactions", "payouts", "momo_payouts", "refunds", "disputes", "materialAdvances", "escrow_ledger", "agreements"]) {
        if (!(await tx.get(db.collection(collection).where("jobId", "==", jobId).limit(1))).empty) {
          fail("Existing money or dispute history needs review before accepting a new price.");
        }
      }
      const agreement = await tx.get(db.collection("agreements").doc(`AGREEMENT-${jobId}`));
      if (agreement.exists) fail("An existing agreement needs review before quote acceptance.");
      patch = { ...pricingSnapshotJobFields(buildPricingSnapshot({ servicePrice: parsed.laborTotal, materialsCost: 0 })),
        pricingSnapshotSource: "job-quote-accepted", acceptedQuoteId: quoteId, quoteWorkflowVersion: QUOTE_WORKFLOW_VERSION,
        status: "QUOTE_ACCEPTED", assignedProviderUid: quote.workerId, assignedProviderName: quote.workerName,
        laborRate: quote.proposedRate, laborHours: quote.proposedHours, grandTotal: parsed.laborTotal, budget: parsed.laborTotal,
        platformFee: 0, escrowStatus: "QUOTE_PENDING" };
      tx.update(jobRef, patch);
    }
    const decision = { status: desired, respondedAt: now, decidedBy: uid,
      ...(data.accept ? { acceptedPricing: Object.fromEntries(Object.entries(patch).filter(([key]) =>
        !["status", "escrowStatus"].includes(key))) } : {}) };
    tx.update(ref, decision);
    return { success: true, quote: quoteView({ ...quote, ...decision }), job: jobView(uid, jobId, { ...job, ...patch }), alreadyDecided: false };
  });
}

/** Bounded authoritative readback, never a Room cache/empty-on-error success. No precise location/phone. */
export async function readQuoteState(db: Firestore, uid: string, raw: unknown) {
  id(uid);
  const data = object(raw, ["jobId"]);
  if (data.jobId !== undefined) {
    const jobId = id(data.jobId);
    return db.runTransaction(async tx => {
      const parent = await tx.get(db.collection("jobs").doc(jobId));
      if (!parent.exists) throw new HttpsError("not-found", "The job does not exist.");
      const job = parent.data() ?? {};
      let query = db.collection("job_quotes").where("jobId", "==", jobId);
      if (job.postedByUid !== uid) query = query.where("workerId", "==", uid);
      const quotes = await tx.get(query.orderBy(FieldPath.documentId()).limit(201));
      if (job.postedByUid !== uid && job.assignedProviderUid !== uid && quotes.empty) throw new HttpsError("not-found", "No quote workflow is available.");
      if (quotes.size > 200) throw new HttpsError("resource-exhausted", "Too many quotes for this view. Contact support; no partial list was returned.");
      return bounded({ success: true, jobs: canReadSharedJob(uid, job) ? [jobView(uid, jobId, job)] : [], quotes: quotes.docs.map(doc => quoteView({ ...doc.data(), id: doc.id })) });
    });
  }
  return db.runTransaction(async tx => {
    const jobs = new Map<string, Row>();
    for (const field of ["postedByUid", "assignedProviderUid"]) {
      const snapshot = await tx.get(db.collection("jobs").where(field, "==", uid).orderBy(FieldPath.documentId()).limit(201));
      if (snapshot.size > 200) throw new HttpsError("resource-exhausted", "Too many jobs for this sync view; no partial state was returned.");
      // Legacy jobs remain readable by their canonical participants; reading never migrates a quote or authors lifecycle state.
      for (const doc of snapshot.docs) jobs.set(doc.id, jobView(uid, doc.id, doc.data()));
    }
    const quotes = await tx.get(db.collection("job_quotes").where("workerId", "==", uid).orderBy(FieldPath.documentId()).limit(201));
    if (quotes.size > 200) throw new HttpsError("resource-exhausted", "Too many quotes for this sync view; no partial state was returned.");
    for (const doc of quotes.docs) {
      const jobId = id(doc.get("jobId"));
      if (jobs.has(jobId)) continue;
      const parent = await tx.get(db.collection("jobs").doc(jobId));
      if (parent.exists && canReadSharedJob(uid, parent.data() ?? {})) jobs.set(jobId, jobView(uid, jobId, parent.data() ?? {}));
    }
    if (jobs.size > 200) throw new HttpsError("resource-exhausted", "Too many combined jobs for this sync view; no partial state was returned.");
    return bounded({ success: true, jobs: [...jobs.values()], quotes: quotes.docs.map(doc => quoteView({ ...doc.data(), id: doc.id })) });
  });
}
