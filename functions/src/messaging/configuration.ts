/**
 * MSG-028: production configuration is either correct or loudly wrong. There is no third state.
 *
 * ## The defect this exists for
 *
 * `ugatextProviderFromSecrets()` returns `null` when any part of the provider configuration is
 * missing, and every caller treats `null` as an ordinary, expected condition:
 *
 *   - `sendJobAlertFallbackSms` logs `"Job alert SMS skipped: UgaText not configured"` and returns.
 *   - `sendSmsAlert` falls through to Africa's Talking and reports success.
 *   - `monitorSmsWallet`, `sweepSmsStatus` and `sendPendingSms` each `console.info` and return.
 *
 * That is the right behaviour *during a migration*, and it is exactly the wrong behaviour *at launch*.
 * A deployment with a funded wallet, approved sender ID and valid credentials that nonetheless has one
 * variable missing looks identical, in every log and every dashboard, to a deployment that has not
 * migrated yet. The failure is silent, unbounded in time, and indistinguishable from the intended
 * state. On the one metric anybody watches -- "are alerts going out?" -- it reads as zero either way.
 *
 * So this module answers a different question from `loadUgaTextConfig`. `loadUgaTextConfig` asks
 * *"can I build a provider?"*; this asks *"was this deployment supposed to have one, and does it?"*
 * The two disagree precisely in the case that caused the incident, and the disagreement is the signal.
 *
 * ## Why the intent is explicit rather than inferred
 *
 * `selectOtpProvider` already uses an explicit opt-in (`UGATEXT_OTP_ENABLED === "true"`) for the same
 * reason: a half-set variable must not be read as "on". The same principle is applied here. A deployment
 * declares that it intends to run messaging (`SMS_PROVIDER_EXPECTED=ugatext`), and if it declares that
 * intention and cannot honour it, that is a *fault*, not a state. Absent the declaration, "not
 * configured" stays exactly as benign as it is today, so nothing about the current un-migrated
 * deployment changes.
 *
 * ## Where the complaint goes
 *
 * Nowhere that only exists while a human happens to be reading logs. An inconsistency is written to
 * `sms_admin_alerts` -- the same server-only collection `monitorSmsWallet` already uses, which the admin
 * overview reads -- keyed by day and reason so a scheduled sweep cannot write it a hundred times. It is
 * never thrown into the caller: refusing to send a job alert must not fail the push that accompanies
 * it, and a dispatch tick that throws is retried by Pub/Sub into the same failure.
 */

/** Why a declared-intent deployment cannot send. Each maps to a different fix, so each is distinct. */
export type ConfigurationFault =
  /** Both credentials absent. Nothing was ever set: the deployment has not been migrated. */
  | "credentials_not_set"
  /** Exactly one credential present. A half-write, e.g. the id set and the secret forgotten. */
  | "credentials_partial"
  /** No sender ID. The S-1 defect: credentials good, provider impossible to construct. */
  | "sender_id_not_set"
  /** Sender ID present but not a shape UgaText can have approved (3-11 alphanumeric). */
  | "sender_id_malformed"
  /** `SMS_PROVIDER_EXPECTED` says something this build has no provider for. */
  | "provider_unknown";

export interface ConfigurationReport {
  /** The value of `SMS_PROVIDER_EXPECTED`, trimmed and lowercased. Empty when not declared. */
  readonly expected: string;
  /** True when the deployment declared that it intends to send over UgaText. */
  readonly expectUgaText: boolean;
  /** True when a provider could actually be constructed from the values supplied. */
  readonly providerAvailable: boolean;
  /** Faults, in the order an operator should fix them. Empty when consistent. */
  readonly faults: readonly ConfigurationFault[];
  /**
   * True when this deployment claims to send but cannot. This -- not `providerAvailable` -- is the
   * condition worth alerting on, because it is the only one that is a *mistake*.
   */
  readonly inconsistent: boolean;
}

/**
 * The sender-ID shape UgaText approves: 3-11 alphanumeric characters.
 *
 * Reports "malformed" rather than a specific message, because the operator's next step is the same for
 * every malformed value -- look up the approved ID in the UgaText dashboard -- and a wrong guess about
 * *which* rule it broke invites them to "fix" it by editing the value.
 */
export function isValidSenderId(value: string): boolean {
  return /^[A-Za-z0-9]{3,11}$/.test(value.trim());
}

/**
 * Inspect the configuration and say whether it is self-consistent.
 *
 * Pure: a function of the supplied values only, so every combination is a unit test rather than a
 * claim. Credential *values* are never inspected beyond presence and the length floors that
 * `loadUgaTextConfig` already applies -- this function must never be a way to learn a secret's shape.
 */
export function inspectConfiguration(input: {
  readonly env: Record<string, string | undefined>;
  readonly clientId: string;
  readonly clientSecret: string;
  readonly senderId: string;
}): ConfigurationReport {
  const expected = (input.env.SMS_PROVIDER_EXPECTED ?? "").trim().toLowerCase();
  const faults: ConfigurationFault[] = [];

  // The same floors `loadUgaTextConfig` uses. Duplicated deliberately: this must be able to explain
  // *which* of the two is missing, and that function collapses them into one `null`.
  const hasId = input.clientId.trim().length >= 8;
  const hasSecret = input.clientSecret.trim().length >= 16;
  const sender = input.senderId.trim();

  if (!hasId && !hasSecret) faults.push("credentials_not_set");
  else if (hasId !== hasSecret) faults.push("credentials_partial");

  if (sender.length === 0) faults.push("sender_id_not_set");
  else if (!isValidSenderId(sender)) faults.push("sender_id_malformed");

  const providerAvailable = hasId && hasSecret && isValidSenderId(sender);

  // `expected` names a provider this build cannot provide. Only `ugatext` and `africastalking` are
  // meaningful; anything else is a typo worth surfacing.
  if (expected !== "" && expected !== "ugatext" && expected !== "africastalking") {
    faults.push("provider_unknown");
  }

  const expectUgaText = expected === "ugatext";

  // The one condition that is a fault rather than a state: the deployment said it would send over
  // UgaText, and it cannot. Note that a deployment which declared `africastalking` and cannot build
  // UgaText is NOT inconsistent -- that is the un-migrated deployment working as designed.
  const inconsistent = expectUgaText && (faults.length > 0 || !providerAvailable);

  return { expected, expectUgaText, providerAvailable, faults, inconsistent };
}

/** A single human-readable sentence for an operator, or `null` when there is nothing wrong. */
export function describeConfigurationFaults(report: ConfigurationReport): string | null {
  if (!report.inconsistent) return null;
  const fixes: Record<ConfigurationFault, string> = {
    credentials_not_set:
      "UGATEXT_CLIENT_ID and UGATEXT_CLIENT_SECRET are both unset in Secret Manager; the deployment cannot authenticate to UgaText",
    credentials_partial:
      "exactly one of UGATEXT_CLIENT_ID / UGATEXT_CLIENT_SECRET is set; a partial credential pair is a half-finished write, not a configuration",
    sender_id_not_set:
      "UGATEXT_SENDER_ID is not set; UgaText refuses to send without an approved Sender ID, so no SMS can be dispatched",
    sender_id_malformed:
      "UGATEXT_SENDER_ID is not 3-11 alphanumeric characters, which is the shape an approved UgaText Sender ID has",
    provider_unknown:
      "SMS_PROVIDER_EXPECTED names a provider this build does not implement; expected `ugatext` or `africastalking`",
  };
  const detail = report.faults.map((fault) => `${fault}: ${fixes[fault]}`).join("; ");
  return `SMS_PROVIDER_EXPECTED=${report.expected} but the deployment cannot send (${detail})`;
}

/**
 * The alert id for a configuration fault.
 *
 * Keyed by day and reason, exactly like `balanceAlertId`, so a scheduled sweep that runs every minute
 * cannot write the same alert 1,440 times a day. The day boundary is UTC, matching the rest of the
 * messaging cost ledger.
 */
export function configurationAlertId(fault: ConfigurationFault, now: number): string {
  const day = new Date(now).toISOString().slice(0, 10);
  return `config_${fault}_${day}`;
}
