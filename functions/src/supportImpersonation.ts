/**
 * Real-world failure scenario 8: someone impersonates customer support.
 *
 * THE ATTACK, which is the dominant mobile-money fraud pattern in this market. The platform collects a
 * phone number for Mobile Money, so an attacker who has seen one knows which network and roughly which
 * region. They call a worker and say: "This is Skills Exchange support. Your payout failed, confirm your
 * PIN / send the reversal fee / give me the code we just sent you." The worker believes them because the
 * amount they name is right and the caller knows their name.
 *
 * The platform cannot stop someone making a phone call. What it CAN do is make the lie useless and the truth
 * unmistakable:
 *
 *   1. **Every message that could be mistaken for one of these calls states, in one fixed sentence, what
 *      staff will never ask for.** A person who has read it once recognises the trick.
 *   2. **The real support contact is a SERVER value, never something the caller tells them.** If the app
 *      shows one number, from configuration, a fake number is refusable.
 *   3. **A code that arrives by SMS is bound to a purpose**, so an attacker who extracts one cannot repurpose
 *      it. "Read me the code" is only useful if the code opens the door the attacker wants.
 *   4. **Any inbound "support" contact that was not initiated by the app is UNVERIFIED**, and the app needs to
 *      be able to say so about a number, because users type numbers into a field and ask "is this you?".
 *
 * WHAT THIS MODULE IS NOT. It is not legal advice and it does not verify a caller's identity -- nothing can,
 * over a phone line. It gives the product the sentences and the rules that make the question answerable.
 */

/**
 * The one sentence. Short enough to read under stress, specific enough to break the script an attacker uses.
 *
 * It is a constant, not UI copy, so every surface shows the same words and a test can prove a new surface
 * did not paraphrase it into uselessness.
 */
export const SUPPORT_NEVER_ASKS =
  "Skills Exchange staff never ask for your Mobile Money PIN, a code sent to your phone, or a payment to " +
  "release your money. If someone does, it is not us. Hang up and report it here.";

/** The list the sentence above summarises, for the help screen and for a test. */
export const NEVER_REQUESTED_FROM_USERS = [
  "MOBILE_MONEY_PIN",
  "SMS_OTP_CODE",
  "PAYMENT_TO_RELEASE_A_PAYOUT",
  "CARD_NUMBER",
  "NATIONAL_ID_PHOTO_BY_TEXT",
] as const;
export type NeverRequested = (typeof NEVER_REQUESTED_FROM_USERS)[number];

/**
 * A one-time code is bound to ONE purpose.
 *
 * The failure this prevents: support asks for "the code we just sent" to confirm an account change, and the
 * attacker uses the same code to approve a payout instead. Binding the code to its purpose at issue time
 * means a code phished out of a user for "verify your identity" cannot authorise money.
 */
export const CODE_PURPOSES = [
  "ACCOUNT_RECOVERY",
  "IDENTITY_CHECK",
  "PHONE_CHANGE",
  "PAYOUT_CONFIRMATION",
] as const;
export type CodePurpose = (typeof CODE_PURPOSES)[number];

/**
 * Which purposes actually move or protect money, and therefore may never be completed off the back of a
 * phone call at all.
 *
 * This is the asymmetry that makes the design work: for these, the *user* starts the action in the app and
 * the code confirms what they already chose. An inbound call can never initiate one.
 */
export const PURPOSES_THAT_NEVER_PROCEED_FROM_A_CALL: readonly CodePurpose[] = [
  "PAYOUT_CONFIRMATION",
  "PHONE_CHANGE",
];

/**
 * Where the real support number comes from.
 *
 * Server-supplied, versioned, and singular. If two numbers exist, an attacker only has to be the other one.
 * Returned with the sentence attached so a caller cannot show a number without the warning beside it.
 */
export interface SupportContact {
  /** E.164. Empty means support is not reachable by phone, which is a valid configuration. */
  phone: string;
  /** A handle is safer than a number because it cannot be spoofed by SIM swap. */
  whatsapp: string;
  email: string;
  /** ISO country or region, so a number that looks foreign is evidently wrong. */
  region: string;
  version: number;
}

export interface SupportContactDisplay {
  phone: string;
  whatsapp: string;
  email: string;
  /** Always present, always first. */
  neverAsks: string;
  /** Shown only when the configured number is not a Ugandan one, because that is itself suspicious. */
  regionWarning: string;
}

/**
 * Render the contact block. Refuses to present a number with no warning attached.
 *
 * A contact block with no "we never ask" sentence is the thing an attacker screenshots and re-uses, so the
 * absence is treated as a configuration fault rather than a cosmetic one.
 */
export function supportContactDisplay(
  contact: SupportContact | undefined,
  expectedRegion = "UG"
): SupportContactDisplay {
  if (contact === undefined) {
    // Better to offer only email than to invent a phone number: a wrong number is an attacker's asset.
    return {
      phone: "",
      whatsapp: "",
      email: "",
      neverAsks: SUPPORT_NEVER_ASKS,
      regionWarning: "Support contact details are unavailable in this build. Use Help and Support in the app.",
    };
  }
  const isForeign = contact.region !== expectedRegion && contact.phone.length > 0;
  return {
    phone: contact.phone,
    whatsapp: contact.whatsapp,
    email: contact.email,
    neverAsks: SUPPORT_NEVER_ASKS,
    regionWarning: isForeign
      ? `Our support line is in ${expectedRegion}. A call from a number outside it claiming to be us is not us.`
      : "",
  };
}

/**
 * "Is this number really you?" -- the question users actually ask.
 *
 * Compares against the server value and returns an answer in the user's words. Deliberately strict about
 * formatting: a scammer's number differs by a digit, so stripping too aggressively would make
 * +256700000001 look like +256700000002.
 */
export function classifyInboundNumber(input: {
  claimedNumber: string;
  configured: SupportContact | undefined;
  /** Numbers the platform knows it uses for SMS sender IDs, where region is automatic. */
  knownSmsSenders?: readonly string[];
}): { verdict: "OURS" | "NOT_OURS" | "CANNOT_TELL"; message: string } {
  const claimed = normalisePhone(input.claimedNumber);
  if (claimed.length === 0) {
    return {
      verdict: "CANNOT_TELL",
      message: "Type the number exactly as it called you, including the country code.",
    };
  }

  // SMS sender IDs cannot be replied to and cannot be spoofed into a call in most networks; they are listed
  // so a person who received a text is reassured rather than alarmed.
  //
  // SCN-008 (Agent 1, 2027-01-02): compared with `sameNumber`, NOT exact string equality. This list used
  // `senders.includes(claimed)` while the support-line check two lines below used `sameNumber`, and the
  // asymmetry produced the one answer this module exists to prevent. A configured sender of
  // `+256750000999` was matched only when the user typed the `+` form; typing the same line as
  // `256750000999` or `0750000999` fell through to the support-line comparison, failed it, and answered
  // "That is not our support number. Someone is pretending to be us" -- about our own sender. The module's
  // own comment on `sameNumber` names this as the dangerous direction: "`not us` on our own number is what
  // an attacker wants the tool to say."
  //
  // `sameNumber` is the right tolerance rather than a looser one: it refuses two differing international
  // claims, requires at least nine national digits, and tolerates at most one 1-3 digit country code on
  // the side that actually has one. A foreign lookalike therefore still cannot manufacture a match.
  const senders = (input.knownSmsSenders ?? []).map(normalisePhone).filter((value) => value.length > 0);
  if (senders.some((sender) => sameNumber(claimed, sender))) {
    return {
      verdict: "OURS",
      message: "That is one of our text message senders. We never ask you to reply to it with a code.",
    };
  }

  const configured = normalisePhone(input.configured?.phone ?? "");
  const configuredMatches = configured.length > 0 && sameNumber(claimed, configured);
  if (configured.length === 0) {
    return {
      verdict: "CANNOT_TELL",
      message:
        "We cannot check numbers in this build. Do not share a PIN or a code with anyone, and report the call " +
        "through Help and Support.",
    };
  }
  if (configuredMatches) {
    return {
      verdict: "OURS",
      message: `That is our support line. We still never ask for your PIN or a code, and we never ask you to send money.`,
    };
  }
  return {
    verdict: "NOT_OURS",
    message:
      `That is not our support number. Someone is pretending to be us. Do not share a PIN or a code, do not ` +
      `send money, and report it through Help and Support.`,
  };
}

/**
 * Whether a code issued for `issuedFor` may be used for `askedFor`.
 *
 * Returns the reason, because a bare `false` in a log tells an investigator nothing about whether the user
 * was being phished or the code was simply mistyped.
 */
export function codeMayBeUsedFor(input: {
  issuedFor: CodePurpose;
  askedFor: CodePurpose;
  /** True when the user started the action in the app before the code was issued. */
  userInitiated: boolean;
}): { ok: true } | { ok: false; reason: string } {
  if (input.issuedFor !== input.askedFor) {
    return {
      ok: false,
      reason:
        `This code was issued to ${input.issuedFor.toLowerCase().replace(/_/g, " ")} and cannot be used for ` +
        `${input.askedFor.toLowerCase().replace(/_/g, " ")}. Ask for a new code from that screen.`,
    };
  }
  if (PURPOSES_THAT_NEVER_PROCEED_FROM_A_CALL.includes(input.askedFor) && !input.userInitiated) {
    return {
      ok: false,
      reason:
        "This can only be done from inside the app, started by you. Nobody from support can start it, so a " +
        "caller asking you to approve this is not us.",
    };
  }
  return { ok: true };
}

/**
 * Whether two normalised numbers are the same line.
 *
 * Separate from `normalisePhone` because the two jobs have different failure modes. Normalisation must not
 * guess a country: `0700000001` might be `+256700000001`, but assuming so turns a wrong answer into a
 * confident one. COMPARISON, on the other hand, only needs to be right about two forms of the same number,
 * and a leading country code is the commonest way people type one differently: `256700000001` and
 * `+256700000001` are the same line in Uganda, and an app that says "not us" to its own number teaches the
 * user to distrust the tool exactly when they are being targeted.
 *
 * The tolerance is one leading country code, not fuzzy matching: `+256700000002` must still be NOT ours.
 */
export function sameNumber(left: string, right: string): boolean {
  const a = left.replace(/^\+/, "");
  const b = right.replace(/^\+/, "");
  if (a.length === 0 || b.length === 0) return false;
  if (a === b) return true;

  // BOTH SIDES EXPRESSED A COUNTRY, AND THEY DISAGREE: not the same number.
  //
  // This check did not exist, and its absence was a real defect found while wiring the callable: the
  // function below compared only the DIGITS, so `+44256700000001` (a UK number) "matched" `+256700000001`
  // (ours) because the UK string ends with our digits and the prefix happened to be two characters long.
  // `classifyInboundNumber` would then answer "That is our support line" about an attacker's number --
  // the single worst answer this module can give, and the precise scenario it exists to prevent.
  //
  // A leading `+` is a claim about the country. Two different claims cannot be the same line, whatever the
  // digits look like.
  const leftInternational = left.trim().startsWith("+");
  const rightInternational = right.trim().startsWith("+");
  if (leftInternational && rightInternational) return false;

  // ONE SIDE IS INTERNATIONAL, THE OTHER IS NOT. Tolerate ONE leading country code (1-3 digits) on the
  // international side only, and never guess which country a bare number belongs to.
  //
  // This is deliberately narrower than "strip up to three digits from either side". Because we only ever
  // strip from the side that HAS a country code, a bare local number (`700000001`) can still match when its
  // digits are identical -- which they are, for a real Ugandan subscriber number -- while a foreign country
  // code cannot be stripped off to manufacture a match.
  const [international, national] = leftInternational ? [a, b] : [b, a];
  if (national.length < 9) return false;
  if (!international.endsWith(national)) return false;
  const strippedCode = international.slice(0, international.length - national.length);
  return strippedCode.length >= 1 && strippedCode.length <= 3 && /^\d+$/.test(strippedCode);
}

/**
 * Strip spaces, dashes and brackets, and fold the two ways of writing an international number together.
 *
 * `00256700000001` and `+256700000001` are the SAME number, and a user typing the first form must not be
 * told "that is not us" -- which is what the first version did, and it is the dangerous direction to be
 * wrong in, because "not us" on our own number is what an attacker wants the tool to say.
 *
 * What this deliberately does NOT do is complete a local number to an international one. `0700000001` and
 * `+256700000001` may be the same line, but guessing the country would turn a wrong answer into a confident
 * one, and the whole function exists to avoid confident wrong answers.
 */
export function normalisePhone(raw: string): string {
  const trimmed = (raw ?? "").trim();
  if (trimmed.length === 0) return "";
  const plus = trimmed.startsWith("+");
  let digits = trimmed.replace(/[^\d]/g, "");
  if (digits.length === 0) return "";
  // `00` is the international access prefix in most of the world, including Uganda.
  if (!plus && digits.startsWith("00")) digits = digits.slice(2);
  return plus || trimmed.startsWith("00") ? `+${digits}` : digits;
}

/**
 * The message every payout notification carries.
 *
 * A payout is when an attacker strikes, because the worker is expecting money and will believe anyone who
 * says it is stuck. So the "we never ask" sentence is appended to the notification itself, at the moment it
 * matters, rather than buried in a help screen nobody opens during their first week.
 */
export function payoutNotice(amountLabel: string): string {
  return (
    `${amountLabel} is on its way to your Mobile Money number. ` +
    "You do not need to do anything, and you will not be asked for a fee. " +
    SUPPORT_NEVER_ASKS
  );
}

/**
 * Score how a report of impersonation should be routed.
 *
 * These reports arrive from people who have already been targeted, and the one that matters is a report
 * where money has ALREADY moved: that is a fraud case with a real loss, not advice. Routing both to the same
 * queue is how a real loss waits behind a dozen "someone called me" notices.
 */
export function classifyImpersonationReport(input: {
  lostMoney: boolean;
  sharedPin: boolean;
  sharedCode: boolean;
  /** The number or handle the attacker used, if the reporter has it. */
  attackerContact?: string;
}): { severity: "FRAUD_LOSS" | "ACCOUNT_AT_RISK" | "ADVICE"; actions: string[] } {
  if (input.lostMoney) {
    return {
      severity: "FRAUD_LOSS",
      actions: [
        "Escalate to the fraud queue immediately, with the amount and the provider reference if the reporter has it.",
        "If the victim's account shows any session or PIN change in the last 24 hours, freeze it and force re-verification.",
        // Deliberately NOT "block the attacker's number": numbers are cheap and blocking gives false comfort.
        "Do not tell the reporter the case is closed by blocking a number; numbers are disposable.",
      ],
    };
  }
  if (input.sharedPin || input.sharedCode) {
    return {
      severity: "ACCOUNT_AT_RISK",
      actions: [
        "Force a sign-in and PIN reset before the account can move money again.",
        "Check for a pending payout or phone-number change and hold it for the holder to confirm in the app.",
      ],
    };
  }
  return {
    severity: "ADVICE",
    actions: [
      "Thank the reporter and confirm they did the right thing by not sharing anything.",
      "If they gave a number, add it to the watch list so a second report from another person is correlated.",
    ],
  };
}
