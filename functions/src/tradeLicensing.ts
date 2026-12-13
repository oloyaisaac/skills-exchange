/**
 * GAP-010: professional licensing for regulated trades.
 *
 * ## The problem
 *
 * The taxonomy has carried a `qualExpected` field since SKILL-001, with values like `CERTIFICATE`,
 * and it has never been READ by anything. `grep qualExpected app/src functions` returns the field's
 * own declaration and nothing else. So a job in a trade where a certificate is expected looked
 * exactly like a job in a trade where it is not, and a worker with no certificate could quote on
 * either. The validator was a comment with a type.
 *
 * ## Why the list below is short and hand-written, and why that is the honest shape
 *
 * The taxonomy's per-service `CERTIFICATE` value cannot define "regulated": it is applied
 * inconsistently (80% of Electrical services carry it, 28% of Plumbing) because it was written as an
 * expectation, not as a legal test. Deriving a licensing gate from it would make the gate depend on
 * whatever the last person editing the catalogue felt like, and it would gate a solar-panel installer
 * while letting a gas fitter through.
 *
 * So the list is explicit, one line per trade, and each entry states WHY it is there. It is
 * deliberately small: a licensing gate that fires on everything is a gate people work around, and one
 * that fires on nothing protects nobody. Every entry below is a trade where a mistake injures a third
 * party or the public rather than only disappointing the customer -- which is the standard this list
 * is meant to hold.
 *
 * IT IS NOT A CLAIM OF LEGAL COMPLETENESS. Which trades Uganda requires a licence for is set by
 * statute and by the relevant authority, not by this file. This is the platform's own minimum, and
 * `check_licensing_policy.mjs` fails if an entry loses its stated reason, so the list cannot grow
 * silently. Getting it reviewed against the actual regulations is a policy task with an owner; the
 * code is structured so that task is a one-line edit per trade and nothing else has to move.
 */

/**
 * Trades a worker must hold a licence for in order to quote.
 *
 * Keyed by the trade name the job's `category` field carries, which is also the taxonomy's
 * `skillFamily` -- `job.category` is written from it and the two are compared by the client's
 * `ServiceTaxonomy`. Keeping the key as that exact string (rather than an id) is what lets the
 * Firestore rule answer the question with one `get()`.
 */
export const REGULATED_TRADES: Readonly<Record<string, string>> = Object.freeze({
  // Mains electricity kills. An unlicensed rewire is not a bad job, it is a fire.
  Electrical: "Installations on a live supply injure the occupant and the next tenant.",
  // A gas or mains-water fault can flood a building or asphyxiate a household.
  Plumbing: "Pressurised water and gas connections can flood or poison a household.",
  // Pesticides are poisons: dose and ventilation are the difference between pest control and harm.
  Fumigation: "Pesticide application can harm occupants and neighbours if misapplied.",
  // Vehicle electrics include brakes-by-wire and airbags on modern vehicles.
  AutoElectrical: "Faults can disable safety systems such as braking and airbags.",
  // Therapeutic exercise on a person with an undiagnosed condition can injure them.
  Fitness: "Training advice can injure a client with an undiagnosed condition.",
});

/** True when this trade requires a licence before a worker may quote. */
export function requiresLicence(trade: unknown): boolean {
  if (typeof trade !== "string") return false;
  return Object.prototype.hasOwnProperty.call(REGULATED_TRADES, trade.trim());
}

/** Why a trade is regulated, or null. Used in refusals so the reason is never invented at a call site. */
export function licenceReason(trade: unknown): string | null {
  if (typeof trade !== "string") return null;
  const key = trade.trim();
  return Object.prototype.hasOwnProperty.call(REGULATED_TRADES, key) ? REGULATED_TRADES[key] : null;
}

export interface TradeLicenceRecord {
  /** The trade this licence covers. A licence for Electrical does not cover Plumbing. */
  trade?: unknown;
  /** The authority's reference number, as the worker typed it. */
  reference?: unknown;
  /** `PENDING` | `APPROVED` | `REJECTED` | `EXPIRED`. Written only by the review callable. */
  status?: unknown;
  /** Epoch millis. 0 or absent means "no expiry recorded", which is NOT "expired". */
  expiresAt?: unknown;
}

export type LicenceDecision =
  | { kind: "ALLOW" }
  | { kind: "REFUSE"; reason: string; message: string };

/**
 * May this worker quote on a job in this trade?
 *
 * Fail closed at every step. The three refusals are the three ways the gate could be bypassed:
 *
 *   1. An unregulated trade is always allowed -- that is the point of a short list.
 *   2. A regulated trade with NO licence record is refused. Absence is not evidence of compliance.
 *   3. A licence for a DIFFERENT trade does not cover this one. A plumber's certificate says nothing
 *      about mains wiring, and a single "has a licence" boolean would have made that leap for them.
 *   4. A licence that is not APPROVED is refused, and so is one that has EXPIRED BY DATE. The status
 *      field alone is not enough: an APPROVED licence that lapsed last year is still `APPROVED` in
 *      the database until somebody sweeps it, so the date is checked here rather than trusted to a
 *      batch job that may not have run.
 *
 * `now` is an argument, not `Date.now()`: the same record must be judged against the same instant
 * throughout one request, and a test must be able to state the instant it means.
 */
export function decideLicensedQuote(input: {
  trade: unknown;
  licence: TradeLicenceRecord | null | undefined;
  now: number;
}): LicenceDecision {
  const trade = typeof input.trade === "string" ? input.trade.trim() : "";

  if (!requiresLicence(trade)) return { kind: "ALLOW" };

  const reason = licenceReason(trade) ?? "";
  const licence = input.licence ?? null;
  if (!licence) {
    return {
      kind: "REFUSE",
      reason: "LICENCE_MISSING",
      message:
        `${trade} work needs a licence before you can quote. ` +
        `It is regulated because: ${reason} Add your licence reference to your profile and it will ` +
        `be reviewed.`,
    };
  }

  const licenceTrade = typeof licence.trade === "string" ? licence.trade.trim() : "";
  if (licenceTrade !== trade) {
    return {
      kind: "REFUSE",
      reason: "LICENCE_WRONG_TRADE",
      // Naming the trade the licence DOES cover is safe and is what makes the refusal actionable.
      message: licenceTrade
        ? `Your licence covers ${licenceTrade}, not ${trade}. A licence is issued for one trade.`
        : `Your licence does not record which trade it covers, so it cannot be matched to ${trade}.`,
    };
  }

  const status = typeof licence.status === "string" ? licence.status.trim().toUpperCase() : "";
  if (status !== "APPROVED") {
    return {
      kind: "REFUSE",
      reason: "LICENCE_NOT_APPROVED",
      message:
        status === "PENDING"
          ? "Your licence reference is still being reviewed."
          : status === "REJECTED"
            ? "Your licence reference was not accepted. Update it with the authority's own reference."
            : "Your licence has not been approved, so you cannot quote for this trade yet.",
    };
  }

  // The date check. `0`/absent means the authority recorded no expiry, which is not an expiry --
  // treating it as one would refuse every permanent licence.
  const expiresAt = typeof licence.expiresAt === "number" ? licence.expiresAt : 0;
  if (expiresAt > 0 && expiresAt <= input.now) {
    return {
      kind: "REFUSE",
      reason: "LICENCE_EXPIRED",
      message:
        `Your ${trade} licence expired on ${new Date(expiresAt).toISOString().slice(0, 10)}. ` +
        `Renew it to quote for this trade again.`,
    };
  }

  return { kind: "ALLOW" };
}

/**
 * Validate a licence reference a worker is submitting for review.
 *
 * The reference is stored and shown to a reviewer, never verified by the platform: the platform has
 * no connection to the issuing authority, and pretending to check would be a false assurance. What
 * this does check is that the worker gave enough for a reviewer to act on, and that the reference
 * cannot be used to smuggle a very long string into a document a reviewer reads.
 */
export const MIN_LICENCE_REFERENCE_LENGTH = 4;
export const MAX_LICENCE_REFERENCE_LENGTH = 64;

export type LicenceSubmission =
  | { kind: "ACCEPT"; trade: string; reference: string }
  | { kind: "REJECT"; message: string };

export function validateLicenceSubmission(input: {
  trade: unknown;
  reference: unknown;
}): LicenceSubmission {
  const trade = typeof input.trade === "string" ? input.trade.trim() : "";
  if (!requiresLicence(trade)) {
    return {
      kind: "REJECT",
      message: `${trade || "That trade"} does not require a licence, so there is nothing to review.`,
    };
  }
  const reference = typeof input.reference === "string" ? input.reference.trim() : "";
  if (reference.length < MIN_LICENCE_REFERENCE_LENGTH) {
    return {
      kind: "REJECT",
      message: "Enter the reference number printed on your licence. It must be at least four characters.",
    };
  }
  if (reference.length > MAX_LICENCE_REFERENCE_LENGTH) {
    return {
      kind: "REJECT",
      message: `That reference is longer than ${MAX_LICENCE_REFERENCE_LENGTH} characters. Enter just the number.`,
    };
  }
  // Control characters and newlines: the reference is rendered in a reviewer's list, and a value
  // containing a newline can forge what looks like a second row.
  if (/[\u0000-\u001f\u007f]/.test(reference)) {
    return { kind: "REJECT", message: "That reference contains characters a licence number cannot contain." };
  }
  return { kind: "ACCEPT", trade, reference };
}
