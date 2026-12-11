/**
 * Which SMS path may send, and when a failed attempt may fall through to the legacy provider.
 *
 * Extracted from `sendSmsAlert` because it is the one place where "no duplicate sends via both
 * providers" is decided, and a rule about duplication that lives inside an `async` function guarded
 * by two `if`s is a rule nobody can test. Everything here is a pure function of environment and
 * outcome, so the unsafe combination can be asserted impossible rather than argued about.
 */

import type { SmsErrorKind } from "./smsProvider";

/** The subset of `process.env` these decisions read. */
export type AlertEnv = Record<string, string | undefined>;

function flag(env: AlertEnv, name: string, defaultValue: boolean): boolean {
  const raw = env[name];
  if (raw === undefined) return defaultValue;
  return raw.trim().toLowerCase() !== "false";
}

/**
 * Whether a message that the modern provider *failed* to send may be re-attempted through the legacy
 * provider. Default true, so a deployment where only Africa's Talking is configured keeps working
 * exactly as it did; set `LEGACY_SMS_FALLBACK_ENABLED=false` once UgaText is funded and the AT
 * secrets are being retired.
 *
 * Note what this flag does *not* decide: it never permits a second send after a success. That is
 * enforced by `fallbackPermitted` below, not by configuration, because a misconfiguration must not be
 * able to produce duplicate SMS.
 */
export function legacyFallbackAllowed(env: AlertEnv): boolean {
  return flag(env, "LEGACY_SMS_FALLBACK_ENABLED", true);
}

/**
 * Whether the district-wide new-job alert may send at all.
 *
 * The scored dispatch path (`sendJobAlertFallbackSms`) also sends job SMS, so an environment that has
 * switched over needs a way to stop this one without a code change. Default true: suppressing a
 * working alert path in favour of a feature that has never sent a live message would be the wrong
 * risk to take by default.
 */
export function districtAlertAllowed(env: AlertEnv): boolean {
  return flag(env, "SMS_DISTRICT_ALERT_ENABLED", true);
}

/** What the modern attempt produced, as far as routing is concerned. */
export type ModernOutcome =
  | { attempted: false; reason: "not_configured" }
  | { attempted: true; status: "accepted" }
  | { attempted: true; status: "failed"; kind: SmsErrorKind };

/**
 * Kinds for which re-attempting through a *different* provider is pointless or harmful.
 *
 * These are not "transient but we ran out of retries" — they describe a condition that is identical
 * for both providers, or that is about the message rather than the pipe.
 */
export const NO_FALLBACK_KINDS: ReadonlySet<SmsErrorKind> = new Set<SmsErrorKind>([
  // Wrong credentials, unfunded wallet, unapproved sender: all account-level. The second provider has
  // its own account state, so retrying there is not obviously wrong *by kind alone* -- but it is an
  // operator problem either way, and silently switching providers when the operator believes they are
  // on the new one hides the very thing that needs fixing.
  "AUTH",
  "BALANCE",
  "INVALID_SENDER",
  // About the message or the number, so a second provider fails identically. Worse: a provider that
  // validates less strictly may accept a malformed number and bill for a message nobody receives.
  "INVALID_NUMBER",
  "REJECTED",
  // MSG-021: the recipient opted out. Failing over to the legacy provider would text someone who
  // asked us to stop, from a different number -- the worst possible response to a STOP.
  "SUPPRESSED",
  // MSG-013: the text itself is unfit to send. A second provider would transmit the same client
  // address or the same "you have been selected" promise to the same handset.
  "UNSAFE_CONTENT",
  // Not a send that went wrong. This is a deployment state the operator chose, and falling through
  // would route traffic down a path they did not configure on purpose.
  "NOT_CONFIGURED",
  // MSG-023: a timeout is not evidence that nothing was sent. The provider comments say it plainly --
  // `TIMEOUT`/`NETWORK` are the kinds where "the request may not have reached the provider at all",
  // which also means it may have reached it and been accepted with the reply lost. The send path
  // carries an `Idempotency-Key` for exactly this, but that key is UgaText's: Africa's Talking has a
  // different key space and no idea the message was already queued. Failing over therefore sends one
  // alert to one handset twice -- the duplicate the brief forbids outright, and the one this
  // function's own docstring promises it prevents.
  //
  // A same-provider retry is the safe way to recover these, and it is available: the queue's own
  // retry keeps the row `pending` and carries the key with it. Cross-provider is the one path that
  // cannot dedupe, so it is excluded.
  "TIMEOUT",
  "NETWORK",
]);

/**
 * Whether the legacy provider may send.
 *
 * Three cases, and the first is the one that is easy to get wrong:
 *
 * 1. **No modern provider exists** (`attempted: false`). This is a deployment that has not migrated
 *    yet — which is, today, *every* deployment. Here the legacy provider is not a fallback at all, it
 *    is the provider, and returning false would mean an un-migrated environment silently sends no
 *    SMS. An earlier version of this function did exactly that and the SOS emulator suite caught it:
 *    a safety feature stopped working because a migration had not been finished. "Not configured" is
 *    a normal state during a migration, not a fault.
 * 2. **The modern attempt succeeded.** Never send again. This is the duplicate the brief forbids, and
 *    it is why this returns a decision rather than the caller keeping a `sentAlready` boolean that a
 *    later refactor can invert.
 * 3. **The modern attempt failed.** Retry elsewhere only for kinds where the modern attempt provably
 *    did not deliver: `SERVER` and `RATE_LIMIT`, where the provider answered and refused. The two
 *    "never got a clean answer" kinds are excluded (MSG-023) because a lost reply and an accepted
 *    send are indistinguishable, and the idempotency key that makes a same-provider retry safe does
 *    not exist at the other provider. A provider that exists but reports `NOT_CONFIGURED` at call
 *    time is case 3
 *    with an excluded kind, not case 1: the operator intended to migrate and got the configuration
 *    wrong, and quietly using the old path would hide the mistake while keeping the old secret alive.
 */
export function fallbackPermitted(outcome: ModernOutcome, env: AlertEnv): boolean {
  if (!legacyFallbackAllowed(env)) return false;
  if (outcome.attempted === false) return true;
  if (outcome.status === "accepted") return false;
  return !NO_FALLBACK_KINDS.has(outcome.kind);
}

/**
 * The idempotency key for one alert send.
 *
 * Stable for (recipient, purpose, minute) so a platform retry of the same invocation inside a minute
 * cannot bill twice, and coarse enough that two genuinely separate alerts a few seconds apart are not
 * mistaken for one. These callers have no job+worker+stage identity to key on — that scheme belongs to
 * the dispatch path, and reusing it here would need an identity this code does not have.
 *
 * The minute is floored from a clock the caller passes in, not read here, so the function stays pure.
 */
export function alertIdempotencyKey(
  msisdn: string,
  purpose: string,
  nowMs: number
): string {
  const minute = Math.floor(nowMs / 60_000);
  return `alert_${purpose}_${msisdn}_${minute}`;
}
