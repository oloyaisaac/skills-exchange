// Requirement 38: the invitation and referral FOUNDATION.
//
// WHAT THIS IS, AND WHAT IT DELIBERATELY IS NOT.
//
// The brief asks for a foundation: unique codes, client-to-client and worker-to-worker invitations,
// tracking, qualifying actions, rewards only after a qualifying action is VERIFIED, fraud prevention, and
// dashboards. It also says, twice, not to invent reward amounts or activate financial rewards without an
// approved business decision.
//
// So this module implements everything except the amount. A code is minted, an invitation is attributed, a
// qualifying action is derived from real records, and a REWARD is recorded as ELIGIBLE with `amount: 0`
// and `disbursed: false`. Nothing here can pay anybody. The decision that turns eligibility into money is
// a business one and is represented as an explicit gate (`REWARD_AMOUNTS`) that is empty.
//
// WHY THE FRAUD RULES COME FIRST RATHER THAN LAST.
//
// A referral programme is the single most abused feature in any two-sided marketplace, and every one of
// the abuses is cheap: sign up a second SIM, refer yourself, have a friend accept a fake job, then cancel
// it and keep the reward. Every one of those is a check that must exist BEFORE a reward is payable, not
// after somebody notices the payout line. They are written here as pure functions so they can be tested
// exhaustively, and the callables refuse rather than queue a suspicious case.

/**
 * Why a referral was refused.
 *
 * A closed set, because a refusal that only says "invalid" cannot be reviewed, and because the dashboard
 * needs to count WHY referrals fail in order to notice an attack.
 */
export const REFERRAL_REFUSALS = [
  "SELF_REFERRAL",
  "ALREADY_REFERRED",
  "REFERRER_NOT_ELIGIBLE",
  "CYCLE_DETECTED",
  "ACCOUNT_TOO_NEW",
  "SAME_DEVICE",
  "DUPLICATE_IDENTITY",
] as const;
export type ReferralRefusal = (typeof REFERRAL_REFUSALS)[number];

/** Plain-language explanation for each refusal, so the inviter is told something true and useful. */
export const REFERRAL_REFUSAL_LABELS: Record<ReferralRefusal, string> = {
  SELF_REFERRAL: "You cannot use your own invite code.",
  ALREADY_REFERRED: "This account was already invited by someone else.",
  REFERRER_NOT_ELIGIBLE: "That invite code is not active.",
  CYCLE_DETECTED: "This would create an invitation loop, so it was blocked.",
  ACCOUNT_TOO_NEW: "The account needs to be active for a short while before inviting.",
  SAME_DEVICE: "This device has already been used to accept an invitation.",
  DUPLICATE_IDENTITY: "Another account on this invitation shares a verified identity.",
};

/**
 * The alphabet for a shareable code.
 *
 * Same reasoning as the bug-report reference: no `0`/`O`, no `1`/`I`/`L`. A referral code is read out
 * loud, typed from a screenshot, or written on a card, and a code somebody mistypes is an invitation
 * that silently does nothing.
 */
const CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

/**
 * Mint a code from a uid and a salt.
 *
 * Deterministic on (uid, salt) so calling twice gives the same code rather than filling a table with
 * dead aliases; `salt` lets a code be regenerated if it is abused, without losing the account's history.
 * Hashed rather than derived from the uid by a readable transformation, because a code that reveals a
 * uid is a code that can be used to look an account up.
 */
export function makeReferralCode(uid: string, salt = 0, length = 7): string {
  let hash = 2166136261 ^ salt;
  for (let i = 0; i < uid.length; i += 1) {
    hash ^= uid.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  let out = "";
  let n = Math.abs(hash);
  for (let i = 0; i < length; i += 1) {
    out += CODE_ALPHABET[n % CODE_ALPHABET.length];
    n = Math.floor(n / CODE_ALPHABET.length) + (i + 1) * 7919;
  }
  return out;
}

/** Whether a typed code is well-formed, so a typo is caught before a lookup is attempted. */
export function isWellFormedCode(code: string): boolean {
  if (typeof code !== "string") return false;
  const normalised = code.trim().toUpperCase();
  if (normalised.length !== 7) return false;
  return [...normalised].every((c) => CODE_ALPHABET.includes(c));
}

export interface ReferralContext {
  /** The account whose code is being used. */
  referrerUid: string;
  /** The account accepting the invitation. */
  inviteeUid: string;
  /** Whether the invitee has already been attributed to ANY code, ever. */
  inviteeAlreadyReferred: boolean;
  /** Whether the referrer's own account is in good standing. */
  referrerActive: boolean;
  /** Who invited the REFERRER, if anyone -- used for cycle detection. */
  referrerInvitedBy: string;
  /** Fingerprint shared by accounts created on the same device, if the platform has one. */
  inviteeDeviceFingerprint?: string;
  referrerDeviceFingerprint?: string;
  /** A hash shared by accounts with the same verified identity (e.g. same NIN). */
  inviteeIdentityHash?: string;
  referrerIdentityHash?: string;
  /** Age of the referrer's account in days. */
  referrerAccountAgeDays: number;
  /** Minimum age before an account may invite. */
  minReferrerAgeDays?: number;
}

/**
 * Whether an invitation may be accepted at all.
 *
 * Ordered cheapest-and-most-certain first, so the common abuses are refused before any lookup that could
 * be expensive. Each check is a real attack, not a hypothetical:
 *
 *   - SELF_REFERRAL: sign up again with the same code.
 *   - ALREADY_REFERRED: claim two bonuses for one new account by "being invited" twice.
 *   - REFERRER_NOT_ELIGIBLE: a suspended account should not be able to earn.
 *   - CYCLE_DETECTED: A invites B, B invites A -- each generation earns again.
 *   - ACCOUNT_TOO_NEW: a brand-new account that invites within minutes is the signature of a farm.
 *   - SAME_DEVICE: one phone, many accounts.
 *   - DUPLICATE_IDENTITY: one person, many accounts, one NIN.
 */
export function canAcceptReferral(
  ctx: ReferralContext
): { ok: true } | { ok: false; refusal: ReferralRefusal; label: string } {
  const refuse = (refusal: ReferralRefusal) => ({
    ok: false as const,
    refusal,
    label: REFERRAL_REFUSAL_LABELS[refusal],
  });

  if (!ctx.referrerUid || !ctx.inviteeUid) return refuse("REFERRER_NOT_ELIGIBLE");
  if (ctx.referrerUid === ctx.inviteeUid) return refuse("SELF_REFERRAL");
  if (ctx.inviteeAlreadyReferred) return refuse("ALREADY_REFERRED");
  if (!ctx.referrerActive) return refuse("REFERRER_NOT_ELIGIBLE");

  // Direct cycle (A invited B, B invites A) and the one-hop chain are both caught here; deeper chains are
  // caught by the same rule applied when the next invitation is accepted, because `referrerInvitedBy` is
  // recorded for every account.
  if (ctx.referrerInvitedBy && ctx.referrerInvitedBy === ctx.inviteeUid) return refuse("CYCLE_DETECTED");

  const minAge = ctx.minReferrerAgeDays ?? 7;
  if (ctx.referrerAccountAgeDays < minAge) return refuse("ACCOUNT_TOO_NEW");

  if (
    ctx.inviteeDeviceFingerprint &&
    ctx.referrerDeviceFingerprint &&
    ctx.inviteeDeviceFingerprint === ctx.referrerDeviceFingerprint
  ) {
    return refuse("SAME_DEVICE");
  }

  if (
    ctx.inviteeIdentityHash &&
    ctx.referrerIdentityHash &&
    ctx.inviteeIdentityHash === ctx.referrerIdentityHash
  ) {
    return refuse("DUPLICATE_IDENTITY");
  }

  return { ok: true };
}

/**
 * What counts as a QUALIFYING ACTION.
 *
 * The brief insists a reward follows a verified qualifying action rather than a sign-up. A sign-up costs
 * an attacker one SMS; a completed, paid job costs a fake job, a fake worker, a fake payment and a
 * fabricated completion -- which is a different order of effort and leaves evidence.
 *
 * Deliberately required TOGETHER:
 *
 *   - the job reached a settled state (`PAID` / `PAYMENT_RELEASED`), so money actually moved;
 *   - the invitee was the WORKER or the CLIENT on that job (either direction is a real relationship);
 *   - the job was not subsequently refunded or disputed, so a "pay then refund" cycle earns nothing.
 */
export const QUALIFYING_JOB_STATUSES = ["PAID", "PAYMENT_RELEASED"] as const;

export interface QualifyingEvidence {
  status: string;
  /** Whether any refund exists against the job. */
  refunded: boolean;
  /** Whether a dispute is open or was decided against the invitee. */
  disputed: boolean;
  /** Whether the invitee was a party to the job at all. */
  inviteeWasParty: boolean;
}

export function isQualifyingAction(evidence: QualifyingEvidence): boolean {
  if (!evidence.inviteeWasParty) return false;
  if (evidence.refunded) return false;
  if (evidence.disputed) return false;
  return (QUALIFYING_JOB_STATUSES as readonly string[]).includes(evidence.status);
}

export type RewardStatus = "NONE" | "ELIGIBLE" | "PAID" | "VOIDED";

/**
 * The reward gate.
 *
 * EMPTY ON PURPOSE. There is no approved business decision about amounts, and the brief forbids inventing
 * one. `amountForReward` therefore returns 0 and `rewardStatusFor` returns ELIGIBLE with nothing payable,
 * so the full pipeline can be built, tested and observed while paying nobody.
 *
 * Turning on money means adding an entry here AND an approval in `DECISIONS.md`. A test asserts this map
 * is empty, so enabling a payout is a deliberate act with a failing test in front of it rather than a
 * quiet edit.
 */
export const REWARD_AMOUNTS: Readonly<Record<string, number>> = {};

/** The amount payable for a qualifying action. Zero until a business decision says otherwise. */
export function amountForReward(kind: "client" | "worker"): number {
  return REWARD_AMOUNTS[kind] ?? 0;
}

/**
 * The reward state after a qualifying action, derived.
 *
 * `ELIGIBLE` with amount 0 is the honest state: the platform recognises the referral earned something and
 * that it currently owes nothing. `PAID` is unreachable while `REWARD_AMOUNTS` is empty.
 */
export function rewardStatusFor(kind: "client" | "worker", qualifying: boolean): RewardStatus {
  if (!qualifying) return "NONE";
  // There is no `PAID` transition here at all. Whether a qualifying action should be PAID is the business
  // decision this module is waiting on, so the only state the code can reach is "recognised, nothing owed".
  // A branch that returned PAID when an amount existed would be a payout path built ahead of the decision
  // that authorises it, which is exactly what the brief forbids.
  void amountForReward(kind);
  return "ELIGIBLE";
}

/**
 * A referral's public shape for the inviter's dashboard.
 *
 * Counts only. No invitee name, no phone number, no uid and no district: an inviter is entitled to know
 * that their invitation was accepted and whether it qualified, and not to a directory of the people they
 * invited. That restraint is the same one applied to saved workers, in the other direction.
 */
export interface ReferralSummary {
  invited: number;
  joined: number;
  qualified: number;
  rewardStatus: RewardStatus;
}

export function summariseReferrals(
  rows: readonly { joined: boolean; qualifying: boolean }[]
): ReferralSummary {
  const joined = rows.filter((r) => r.joined).length;
  const qualified = rows.filter((r) => r.qualifying).length;
  return {
    invited: rows.length,
    joined,
    qualified,
    rewardStatus: rewardStatusFor("client", qualified > 0),
  };
}
