/**
 * GAP-008: who is old enough to work through this marketplace, and how that is decided.
 *
 * ## Why the decision is server-side and pure
 *
 * Age is a safety gate, not a form validation. If the client decides, a modified client decides
 * differently, so the only trustworthy answer is computed on the server from the date of birth on
 * record. This module is the decision itself, kept free of Firestore and of the clock so it can be
 * tested exhaustively -- the caller passes `now`, which must come from the server, never from the
 * device.
 *
 * ## The three things that are easy to get wrong
 *
 *  1. **Age is not `year - year`.** That reads a 17-year-old born in December as 18 in January. The
 *     comparison has to be on the (month, day) boundary, which is what `turnsOn` does.
 *  2. **A leap-year birthday.** Somebody born on 29 February has no birthday in a non-leap year.
 *     Treating 28 February as their birthday makes them a day older than they are, in the direction
 *     that matters (admitting a minor), so this treats 1 March as the boundary instead.
 *  3. **A date of birth is attacker-controlled input.** `1900-01-01` is someone typing a placeholder,
 *     and `3000-01-01` or `""` is a bypass attempt. An implausible date must be a REFUSAL, not a
 *     pass, and must never throw.
 */

/** The minimum age to offer work through the marketplace. */
export const MINIMUM_WORK_AGE_YEARS = 18;

/**
 * Dates older than this are treated as implausible rather than as a very old worker.
 *
 * A real 120-year-old is possible; a real person claiming to be 130 is not, and a birth year of 1900
 * is the classic "field must be filled" placeholder. Refusing it is safer than accepting it: an
 * implausible date is evidence the value was not supplied honestly, which is a reason to look, not a
 * reason to pass.
 */
export const MAX_PLAUSIBLE_AGE_YEARS = 120;

export type AgeRefusal = "MISSING" | "MALFORMED" | "IMPLAUSIBLE_DATE" | "UNDERAGE" | "NOT_CONFIRMED";

export type AgeDecision =
  | { kind: "ALLOW"; ageYears: number }
  | { kind: "REFUSE"; reason: AgeRefusal; message: string };

export interface AgeInput {
  /** ISO `YYYY-MM-DD` as stored on the KYC record. */
  dateOfBirth: unknown;
  /** Whether the person separately affirmed they are old enough. Never the only check. */
  adultConfirmed?: unknown;
  /** Server clock. A device clock would let a minor move the boundary. */
  now: number;
}

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Parse `YYYY-MM-DD` strictly.
 *
 * `new Date("2008-02-30")` rolls over to 2 March rather than failing, so the components are checked
 * against a reconstructed date. A date that does not exist is malformed, not a nearby date.
 */
function parseIsoDate(value: string): { y: number; m: number; d: number } | null {
  const match = ISO_DATE.exec(value);
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const probe = new Date(Date.UTC(y, m - 1, d));
  if (probe.getUTCFullYear() !== y || probe.getUTCMonth() !== m - 1 || probe.getUTCDate() !== d) {
    return null;
  }
  return { y, m, d };
}

/** The UTC (month, day) on which somebody born on `birth` turns a year older during `year`. */
function turnsOn(birth: { m: number; d: number }, year: number): { m: number; d: number } {
  // 29 February in a non-leap year: use 1 March, which is LATER, so the person is younger for one
  // more day. Rounding down to 28 February would admit a minor a day early.
  if (birth.m === 2 && birth.d === 29) {
    const isLeap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    return isLeap ? { m: 2, d: 29 } : { m: 3, d: 1 };
  }
  return { m: birth.m, d: birth.d };
}

/** Whole years between `birth` and `now`, counting a birthday only once it has actually arrived. */
function ageInYears(birth: { y: number; m: number; d: number }, now: number): number {
  const today = new Date(now);
  const nowY = today.getUTCFullYear();
  const nowM = today.getUTCMonth() + 1;
  const nowD = today.getUTCDate();
  let age = nowY - birth.y;
  const boundary = turnsOn(birth, nowY);
  const hadBirthday = nowM > boundary.m || (nowM === boundary.m && nowD >= boundary.d);
  if (!hadBirthday) age -= 1;
  return age;
}

/**
 * Decide whether a worker may be engaged.
 *
 * Every refusal is a REFUSAL. There is no path where unreadable input allows.
 */
export function decideAgeEligibility(input: AgeInput): AgeDecision {
  if (input.adultConfirmed !== true) {
    // The affirmation alone is not sufficient, but its absence is sufficient to refuse: a person who
    // has not said they are old enough has not been asked, or has declined.
    return {
      kind: "REFUSE",
      reason: "NOT_CONFIRMED",
      message: "Confirm that you are 18 or older before continuing.",
    };
  }

  if (typeof input.dateOfBirth !== "string" || input.dateOfBirth.trim().length === 0) {
    return {
      kind: "REFUSE",
      reason: "MISSING",
      message: "A date of birth is required before an account can be verified.",
    };
  }

  const birth = parseIsoDate(input.dateOfBirth.trim());
  if (!birth) {
    return {
      kind: "REFUSE",
      reason: "MALFORMED",
      message: "That date of birth is not a valid date. Use the format YYYY-MM-DD.",
    };
  }

  const age = ageInYears(birth, input.now);

  if (age < 0) {
    return {
      kind: "REFUSE",
      reason: "IMPLAUSIBLE_DATE",
      message: "That date of birth is in the future.",
    };
  }
  if (age > MAX_PLAUSIBLE_AGE_YEARS) {
    return {
      kind: "REFUSE",
      reason: "IMPLAUSIBLE_DATE",
      message: "That date of birth does not look like a real one. Check it and try again.",
    };
  }
  if (age < MINIMUM_WORK_AGE_YEARS) {
    return {
      kind: "REFUSE",
      reason: "UNDERAGE",
      message: `You must be at least ${MINIMUM_WORK_AGE_YEARS} to offer work through this marketplace.`,
    };
  }

  return { kind: "ALLOW", ageYears: age };
}
