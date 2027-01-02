// Requirement 39: completion evidence, separate from the arrival PIN.
//
// WHAT THE PIN PROVES, AND WHAT IT DOES NOT. `job_secrets` holds a salted hash of a four-digit PIN that
// the RESIDENT gives the worker on arrival; `verifyDoorstepPin` sets `isDoorstepVerified` once the worker
// types it. That answers one question -- "did somebody turn up?" -- and nothing else. It says nothing
// about whether the work was done, and it cannot: the resident is not present for the repair, and the
// person who benefits from a false "done" is the person filing the evidence.
//
// WHY THEY WERE CONFLATED. Before this module the only completion-shaped artefact was `beforePhotoUrl` /
// `afterPhotoUrl` written by `ProofPhotoRecorder` **on the device**, into the local Room row, mirrored to
// Firestore best-effort. Nothing server-side read them, nothing validated them, and `releaseEscrowToWorker`
// did not look at them at all. So a resident releasing money saw a photograph that a client had told them
// existed, from a row the client itself had written.
//
// WHAT THIS MODULE DECIDES. Given the evidence actually filed, is the job COMPLETE, PARTIAL, or
// UNEVIDENCED -- and may money be released. It is deliberately strict in three ways, and each one is a
// real case from this platform rather than a hypothetical:
//
//   1. THE BEFORE PHOTO MUST PREDATE THE AFTER PHOTO. Two photos filed in the same second are two taps,
//      not two visits. A worker who photographs a finished wall and then a broken one would otherwise pass.
//   2. THE AFTER PHOTO MUST NOT BE THE BEFORE PHOTO. The same Storage path filed twice is one picture
//      wearing two names, and it is the cheapest possible way to fake completion.
//   3. UNEVIDENCED DOES NOT MEAN FAILED. A job where the worker filed nothing is not a bad job -- the
//      camera may have failed, the phone may have run out of storage, or the resident may have been
//      present and waived it. It is a job with no evidence, and the decision that follows is a business
//      one (an operator's), not one this module should invent.
//
// WHAT IT DOES NOT DECIDE. What a photograph shows. Whether the wall is actually fixed. This module can
// only prove that two distinct images were filed in the right order by the right person; claiming more
// would be the same defect as the client-side URL it replaces, one level further up.

/** Which photograph a filing is. Mirrors `ProofPhotoPaths` on the client without importing it. */
export const EVIDENCE_SLOTS = ["BEFORE", "AFTER"] as const;
export type EvidenceSlot = (typeof EVIDENCE_SLOTS)[number];

/**
 * How long a before/after pair may be apart before it stops being credible.
 *
 * Fourteen days: long enough for a job quoted at "two to three weeks" to finish and be photographed, short
 * enough that a photo filed three months later cannot be passed off as the same visit. Not a proof of
 * anything; a bound on what the pair can be read to mean.
 */
export const MAX_EVIDENCE_SPAN_MS = 14 * 86_400_000;

/** The order in which the two slots must be filed. */
const SLOT_ORDER: Record<EvidenceSlot, number> = { BEFORE: 0, AFTER: 1 };

export interface EvidenceFiling {
  slot: EvidenceSlot;
  /** The Storage path the upload produced. Never a client-invented string -- see `isStorageBacked`. */
  storagePath: string;
  /** Server timestamp of the filing. */
  filedAt: number;
  /** Which account filed it. Only the assigned worker's filings count. */
  filedBy: string;
}

export interface EvidenceAssessment {
  /** COMPLETE: both slots, valid order, distinct images. PARTIAL: one slot. UNEVIDENCED: none. */
  state: "COMPLETE" | "PARTIAL" | "UNEVIDENCED";
  /** True only for COMPLETE. The release gate reads this and nothing else. */
  complete: boolean;
  /** A sentence an operator or a resident can act on. Empty when complete. */
  explanation: string;
  /** The rejection codes, for the trail. Empty when complete. */
  problems: string[];
}

/**
 * A Storage object path, not an invented string.
 *
 * The defect this replaces was `"img_after_repair"` -- a literal assigned to the row and reported as an
 * upload. The client's uploader (`JobProofPhotoUploader`) writes under `jobs/{jobId}/{slot}/{uuid}`; the
 * shape check refuses the class of value a client makes up, and `belongsToJobSlot` below goes further and
 * proves the photo belongs to the job and slot it is filed against.
 *
 * A download URL is NOT accepted. `JobProofPhotoUploader.upload` returns `reference.downloadUrl`, which is
 * an authenticated URL rather than a path, so the caller must send the object path; accepting a URL here
 * would mean the server could not tell which folder the file was in.
 */
export function isStorageBacked(path: unknown): boolean {
  if (typeof path !== "string") return false;
  const trimmed = path.trim();
  if (trimmed.length < 12) return false;
  // A path, not a URL and not a bare word: no scheme, no spaces.
  if (/^[a-z]+:\/\//i.test(trimmed)) return false;
  if (/\s/.test(trimmed)) return false;
  return trimmed.split("/").filter((part) => part.length > 0).length >= 2;
}

/**
 * True when [path] is an upload filed under THIS job's folder for THIS slot.
 *
 * Why this matters more than the shape check: without it, a worker could file the "before" photo from a
 * job they finished last month as the "after" photo of this one, and the pair would pass every count and
 * ordering rule. The prefix is the thing that binds a photograph to the job it claims to evidence.
 *
 * The prefix is `jobs/{jobId}/{slot}/`, matching `ProofPhotoPaths.prefixFor`.
 */
export function belongsToJobSlot(path: unknown, jobId: string, slot: EvidenceSlot): boolean {
  if (!isStorageBacked(path)) return false;
  if (!jobId) return false;
  const expected = `jobs/${jobId}/${slot.toLowerCase()}/`;
  return String(path).trim().startsWith(expected);
}

/**
 * Assess the evidence filed against one job.
 *
 * `workerUid` is required: a filing by anybody other than the assigned worker is not this job's evidence.
 * At this point in the flow, the resident filing their own "after" photo is the exact self-certification
 * the PIN was never able to prevent.
 */
export function assessEvidence(
  filings: EvidenceFiling[],
  workerUid: string,
  /** The job the evidence is filed against. Required: a photo without its job cannot be bound to it. */
  jobId: string
): EvidenceAssessment {
  // A filing counts only when the WORKER filed it AND the path is under this job's folder for that slot.
  // The second half is what stops last month's "before" photo being passed off as this month's "after".
  const mine = filings.filter(
    (filing) =>
      filing.filedBy === workerUid && belongsToJobSlot(filing.storagePath, jobId, filing.slot)
  );

  if (mine.length === 0) {
    return {
      state: "UNEVIDENCED",
      complete: false,
      explanation:
        "No completion photos were filed. That is not proof the work was not done, and it is not proof it was.",
      problems: ["NO_EVIDENCE"],
    };
  }

  const before = mine.filter((filing) => filing.slot === "BEFORE").sort((a, b) => a.filedAt - b.filedAt)[0];
  const after = mine.filter((filing) => filing.slot === "AFTER").sort((a, b) => a.filedAt - b.filedAt)[0];

  if (!before || !after) {
    return {
      state: "PARTIAL",
      complete: false,
      explanation: before
        ? "A photo before the work was filed, but none after. The pair is what shows a change."
        : "A photo after the work was filed, but none before. Without the first there is nothing to compare.",
      problems: [before ? "NO_AFTER" : "NO_BEFORE"],
    };
  }

  const problems: string[] = [];
  // NOTE: there is deliberately no "same image" check here, and the absence is a finding rather than an
  // omission. An earlier version compared `before.storagePath === after.storagePath`, which is now
  // STRUCTURALLY IMPOSSIBLE: `belongsToJobSlot` only lets a BEFORE filing through when its path is under
  // `jobs/{job}/before/`, and an AFTER only when it is under `jobs/{job}/after/` -- so the two strings can
  // never be equal. A check that can never fire is worse than no check: it reads as protection while
  // proving nothing. The property is enforced, and tested, where it actually lives: two folders.
  if (after.filedAt <= before.filedAt) {
    // Two taps in the same second are not two visits; a later "before" is a photo taken after the fact.
    problems.push("AFTER_NOT_LATER");
  }
  if (after.filedAt - before.filedAt > MAX_EVIDENCE_SPAN_MS) {
    problems.push("SPAN_TOO_LONG");
  }

  if (problems.length === 0) {
    return { state: "COMPLETE", complete: true, explanation: "", problems: [] };
  }

  const explanation = problems.includes("AFTER_NOT_LATER")
    ? "The after photo was filed before the before photo, so the order cannot be read as a change."
    : "The two photos were taken more than two weeks apart, which is too far to read as one visit.";

  return { state: "PARTIAL", complete: false, explanation, problems };
}

/**
 * Whether escrow may be released.
 *
 * NOT satisfied by the doorstep PIN. That is the whole point of the requirement: the PIN proves arrival,
 * and releasing money on arrival pays a worker for turning up rather than for finishing.
 *
 * The refusal names what is missing, because an operator reading it needs to know whether to chase a
 * photograph or to make an exception -- and a business decision to pay anyway is legitimate, but it must
 * be MADE rather than silently allowed by a check that was not there.
 */
export function mayReleaseOnEvidence(
  assessment: EvidenceAssessment,
  options: { operatorOverride?: { by: string; reason: string } } = {}
): { ok: true; override: boolean } | { ok: false; reason: string; problems: string[] } {
  if (assessment.complete) return { ok: true, override: false };

  const override = options.operatorOverride;
  if (override && override.by && override.reason.trim().length >= 20) {
    // An override is allowed and is recorded -- the alternative is an operator who cannot pay a worker
    // whose camera broke, which pushes the work off the platform entirely.
    return { ok: true, override: true };
  }

  return {
    ok: false,
    reason:
      assessment.state === "UNEVIDENCED"
        ? "Release needs a before and an after photo from the worker. None were filed."
        : `Release needs both photos: ${assessment.explanation}`,
    problems: assessment.problems,
  };
}

/** Plain-language summary for the resident deciding whether to release. */
export function describeEvidence(assessment: EvidenceAssessment): string {
  if (assessment.complete) return "Before and after photos were filed by the worker.";
  if (assessment.state === "UNEVIDENCED") return "No photos were filed for this job.";
  return assessment.explanation;
}

/** The slots still missing, so a screen can show two ticks rather than a sentence. */
export function missingSlots(filings: EvidenceFiling[], workerUid: string, jobId: string): EvidenceSlot[] {
  const mine = filings.filter(
    (filing) =>
      filing.filedBy === workerUid && belongsToJobSlot(filing.storagePath, jobId, filing.slot)
  );
  const has = new Set(mine.map((filing) => filing.slot));
  return EVIDENCE_SLOTS.filter((slot) => !has.has(slot)).sort((a, b) => SLOT_ORDER[a] - SLOT_ORDER[b]);
}
