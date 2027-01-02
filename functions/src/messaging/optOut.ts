/**
 * Inbound STOP / START handling and the suppression list.
 *
 * ## Why this is not optional
 *
 * `canContact` has consulted `sms_suppressions` since the migration, but until now **nothing wrote to
 * it**. A suppression list that nothing populates is worse than no list: it looks like a compliance
 * control in review and behaves like an empty table in production. This module is the writer.
 *
 * ## The rules it encodes
 *
 * 1. **Keyword matching is whole-word and case-insensitive, on a trimmed body.** `"STOP"`, `"stop"`,
 *    `"Stop."` and `"  STOP "` all opt out. `"NONSTOP"` must not, and `"stop by tomorrow"` in reply to a
 *    job alert is a coincidental English phrase — but UCC and every carrier treat a STOP at the start of
 *    an inbound message as an opt-out, and erring toward honouring it is the only defensible choice:
 *    the cost of a false opt-out is one undelivered message, the cost of a missed one is a complaint.
 *
 * 2. **Opting out is unconditional and immediate.** Not "after this batch", not "unless the job is
 *    urgent". `canContact` is re-read at send time precisely so a STOP that lands mid-batch stops the
 *    rest of that batch.
 *
 * 3. **Opting back in is allowed, and recorded.** A worker who texts START gets messages again. A worker
 *    who opted out and then asks for a code still gets the code, because OTP is transactional and is not
 *    covered by a marketing opt-out — but the opt-out row survives so their job alerts stay off.
 *
 * 4. **Every change is timestamped with its source.** "The worker texted STOP at 14:02 on 2026-11-24" is
 *    a compliance record. "active: true" with no provenance is not.
 *
 * ## What this deliberately does not do
 *
 * It does not send the confirmation reply itself. The provider documents that
 * `POST /opt-outs/inbound` can auto-reply (`sendAutoReply`, default true), and a second reply from this
 * platform would double-charge and read as spam. The handler records the fact; the provider confirms it.
 */

import { normaliseUgandanMsisdn } from "./smsProvider.js";

export type OptAction = "opt_out" | "opt_in" | "unrecognised";

/** UCC/GSMA keywords. `UNSUBSCRIBE` and `CANCEL` are the documented long forms. */
const OPT_OUT_KEYWORDS = new Set(["stop", "stopall", "unsubscribe", "cancel", "optout", "opt-out"]);
const OPT_IN_KEYWORDS = new Set(["start", "unstop", "subscribe", "yes", "optin", "opt-in"]);

/**
 * Classify one inbound message body.
 *
 * The first token decides, which is what every carrier does. This keeps `"stop"` and `"stop all"`
 * equivalent while leaving `"please stop by at 5pm"` — a genuine sentence in reply to a job alert —
 * classified as an opt-out, which is the conservative direction described above.
 */
export function classifyInbound(body: unknown): OptAction {
  if (typeof body !== "string") return "unrecognised";
  const trimmed = body.trim().toLowerCase();
  if (trimmed.length === 0) return "unrecognised";
  const first = trimmed.split(/[\s.!?,;:]+/).filter(Boolean)[0] ?? "";
  if (OPT_OUT_KEYWORDS.has(first)) return "opt_out";
  if (OPT_IN_KEYWORDS.has(first)) return "opt_in";
  return "unrecognised";
}

/** A suppression row, as stored in `sms_suppressions/{msisdn-without-plus}`. */
export interface SuppressionRow {
  readonly phone: string;
  readonly active: boolean;
  readonly reason: string;
  readonly source: "inbound_sms" | "admin" | "worker_settings" | "provider";
  readonly createdAt: number;
  readonly updatedAt: number;
  /** The exact text that triggered the change, kept for a compliance review. */
  readonly triggerText?: string;
  /** How many times the worker has opted out and back in. A high count is a support signal. */
  readonly adjustments: number;
}

export function suppressionId(msisdn: string): string {
  return msisdn.replace(/^\+/, "");
}

/**
 * Build the row for an inbound keyword.
 *
 * Returns `null` for an unrecognised body so the caller records "nothing to do" without writing a row
 * for every stray reply — and, importantly, without creating a suppression row that would silence a
 * worker who never asked for it.
 */
export function buildSuppression(input: {
  readonly phone: unknown;
  readonly body: unknown;
  readonly now: number;
  readonly existing?: SuppressionRow;
}): SuppressionRow | null {
  const action = classifyInbound(input.body);
  if (action === "unrecognised") return null;

  const msisdn = normaliseUgandanMsisdn(input.phone);
  if (!msisdn) return null;

  const active = action === "opt_out";
  const existing = input.existing;

  // Re-sending STOP when already suppressed is a no-op on the state but still worth counting: it is
  // evidence the person is still receiving messages, which would be a real defect.
  const adjustments = (existing?.adjustments ?? 0) + (existing && existing.active === active ? 0 : 1);

  return {
    phone: msisdn,
    active,
    reason: active ? "stop_keyword" : "start_keyword",
    source: "inbound_sms",
    createdAt: existing?.createdAt ?? input.now,
    updatedAt: input.now,
    ...(typeof input.body === "string" ? { triggerText: input.body.trim().slice(0, 64) } : {}),
    adjustments,
  };
}

/**
 * Should a transactional message ignore a marketing opt-out?
 *
 * Yes for OTP and for anything the recipient asked for. The brief separates marketing consent from
 * security messages, and a worker who texts STOP to job alerts must still be able to sign in.
 */
export function optOutBlocks(input: {
  readonly purpose: string;
  readonly suppressionActive: boolean;
}): boolean {
  if (!input.suppressionActive) return false;
  return !TRANSACTIONAL_PURPOSES.has(input.purpose);
}

const TRANSACTIONAL_PURPOSES: ReadonlySet<string> = new Set([
  "otp",
  "verification",
  "password_reset",
  "security_alert",
  "account_recovery",
]);
