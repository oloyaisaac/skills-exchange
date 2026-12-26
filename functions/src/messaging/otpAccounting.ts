import type { MessagingStore, CounterSnapshot } from "./service.js";
import { recordCost } from "./service.js";
import { recordFailed, type CostLimits, type SmsMessageRecord } from "./deliveryTracking.js";
import { OtpProviderError, type OtpService, type OtpChallenge } from "./otpProvider.js";
import { maskMsisdn } from "./smsProvider.js";
import { reserveSmsSpend, settleSmsSpend } from "./spending.js";

/** Verify sessions use the same wallet as alert SMS, but a Verify session id is NOT an SMS id. */
export async function startBudgetedOtp(input: {
  store: MessagingStore; service: OtpService; phone: string; messageId: string; now: number;
  limits: CostLimits; counters: CounterSnapshot;
}): Promise<OtpChallenge> {
  const { store, messageId, now } = input;
  if (!store.atomic) throw new Error("OTP spending requires a transactional store");
  const base = { id: messageId, notificationId: messageId, sourceEventId: messageId, provider: "ugatext",
    recipientMasked: maskMsisdn(input.phone), purpose: "otp", idempotencyKey: messageId, createdAt: now };
  const pending = recordFailed(base, { kind: "IN_FLIGHT", reason: "Verify start attempted", attempts: 1, at: now });
  const decision = await reserveSmsSpend(store, { id: messageId, now, recipient: input.phone, estimateUgx: 25,
    limits: input.limits, counters: input.counters, initialRecord: pending });
  if (!decision.allowed) throw new OtpProviderError("PHONE_RATE_LIMITED", "Verification spending limit reached or earlier attempt unresolved");
  let challenge: OtpChallenge;
  try {
    challenge = await input.service.start({ phone: input.phone, externalReference: messageId });
  } catch (error) {
    const kind = error instanceof OtpProviderError ? error.kind : "SERVER";
    const definitive = error instanceof OtpProviderError && !["NETWORK", "TIMEOUT", "SERVER"].includes(kind);
    const failed = recordFailed(base, { kind, reason: "Verify start not confirmed", attempts: 1, at: now, definitive });
    await store.atomic(async tx => {
      await tx.set(`sms_messages/${messageId}`, failed);
      if (definitive) await settleSmsSpend(tx, failed, false);
    });
    throw error;
  }
  if (!Number.isSafeInteger(challenge.costUgx) || challenge.costUgx < 0) {
    // Provider acceptance is possible. Preserve uncertainty and the hold, not an invented zero cost.
    throw new Error("Verify returned an invalid charge; reconciliation required");
  }
  const accepted: SmsMessageRecord = { ...pending, status: "queued", segments: 1,
    sandbox: input.service.testMode || challenge.testMode, cost: challenge.costUgx,
    costConfirmed: challenge.costConfirmed !== false };
  await store.atomic(async tx => {
    await tx.set(`sms_messages/${messageId}`, accepted);
    if (!accepted.sandbox && accepted.costConfirmed) await recordCost(tx, accepted);
    if (accepted.sandbox || accepted.costConfirmed) await settleSmsSpend(tx, accepted, true);
  });
  return challenge;
}
