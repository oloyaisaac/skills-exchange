/**
 * MSG-029 (production readiness S-2): Africa's Talking as a first-class `SmsProvider`.
 *
 * ## The defect this exists for
 *
 * `sendSmsAlert` has two providers and two different mechanisms. The UgaText leg calls
 * `modern.send(...)`; the legacy leg calls `createSmsSender(config, transport)` and returns
 * `result.ok`. The two are not the same shape, so the fallback leg silently lacks everything the
 * modern leg has:
 *
 *   - **no `sms_messages` record** -- so nothing knows the message existed, at all;
 *   - **no cost row** -- so fallback spend never reaches `sms_cost_daily` or the monthly budget. The
 *     budget gate reads `monthSpendUgx` from that collection, so a fallback-heavy month spends money
 *     the platform believes it has not spent;
 *   - **no `providerMessageId` index** -- so no delivery receipt can ever be correlated, and
 *     `sweepSmsStatus` cannot poll it;
 *   - **no delivery funnel entry** -- so `readDeliveryFunnel` under-reports by exactly the fallback
 *     volume;
 *   - **no idempotency** -- Africa's Talking has no idempotency key, so a retried invocation sends
 *     twice. The document id is the only dedupe available, and the fallback had no document.
 *
 * Adding accounting to `sendSmsAlert`'s legacy branch would have fixed one call site. There is a
 * second path that sends through AT (`sendOtp`'s legacy branch), and a third would inherit the same
 * omission -- which is precisely the shape of MSG-002..008 and MSG-011..017. So instead AT is
 * *adapted* to the interface the accounting already depends on, and every caller goes through
 * `sendOne`.
 *
 * ## What this deliberately does NOT do
 *
 * It does not pretend AT can do what UgaText can:
 *
 *   - `status()` returns `undefined`. There is no status endpoint wired for AT, so no receipt can be
 *     claimed. `undefined` is the honest answer and `sweepSmsStatus` already handles it.
 *   - `balance()` returns `undefined`. There is no balance call, and inventing one from the last send
 *     would be worse than admitting we do not know.
 *   - `providerMessageId` is whatever AT returns, or `""` when it returns none. `sendOne` only writes
 *     the provider index when there is an id, so an empty one correctly produces no index row rather
 *     than a poisoned `sms_provider_index/` document.
 *   - `sandbox` is always false. AT has no sandbox mode here, and the only reason `sandbox` exists is
 *     to keep test sends out of the live budget.
 *
 * ## Cost
 *
 * AT does not return a per-message price in this response shape. `cost` is therefore the platform's
 * own estimate for the segment count -- the same `estimatedCostUgx` default of 25 UGX that
 * `sendOne` applies elsewhere and that the documented UgaText Starter rate charges. It is recorded as
 * an estimate rather than presented as provider-reported, and the field that matters for the budget
 * (`cost`) is populated either way. Under-reporting to zero was the actual defect; a documented
 * estimate is strictly better and is what the platform already uses for its own gate.
 */
import type { SmsProvider, SmsReceipt, DeliveryObservation, ProviderBalance } from "./smsProvider";
import { SmsProviderError, type SmsErrorKind } from "./smsProvider";
import { createSmsSender, loadSmsConfig, type SmsTransport } from "../sms";
import { segmentsFor } from "./notificationPolicy";

/** The documented UgaText Starter rate, and the platform's existing default estimate. */
export const LEGACY_ESTIMATED_COST_PER_SEGMENT_UGX = 25;

/**
 * Map an Africa's Talking failure onto the shared vocabulary.
 *
 * AT's `SmsSendResult` carries only a free-text `error`, so this classifies on the text it actually
 * produces (`sms.ts` returns either `provider status <n>`, `no recipients in provider response`, the
 * provider's own status string, or a transport exception's message). Anything unrecognised becomes
 * `SERVER`: retryable, and -- importantly -- not in `NO_FALLBACK_KINDS` in the other direction, which
 * is correct because a second attempt at the same provider is the only alternative available here.
 */
export function classifyLegacyFailure(error: string, httpStatus?: number): SmsErrorKind {
  const text = error.toLowerCase();
  // `createSmsSender` reports a non-2xx as the literal string `provider status <n>` rather than
  // returning the status separately, so the number has to be recovered from the message. Passing
  // `httpStatus` explicitly is still honoured for any caller that has it.
  const embedded = /provider status (\d{3})/.exec(text);
  const status = httpStatus ?? (embedded ? Number(embedded[1]) : undefined);
  if (status === 401 || status === 403 || text.includes("api key") || text.includes("auth")) {
    return "AUTH";
  }
  if (text.includes("insufficient") || text.includes("credit") || text.includes("balance")) {
    return "BALANCE";
  }
  if (text.includes("invalid") && (text.includes("phone") || text.includes("number"))) {
    return "INVALID_NUMBER";
  }
  if (text.includes("sender") || text.includes("shortcode")) return "INVALID_SENDER";
  if (text.includes("rate") || text.includes("throttl")) return "RATE_LIMIT";
  if (text.includes("timeout") || text.includes("timed out")) return "TIMEOUT";
  if (text.includes("network") || text.includes("socket") || text.includes("enotfound")) {
    return "NETWORK";
  }
  if (text.includes("no recipients")) return "INVALID_NUMBER";
  return "SERVER";
}

/**
 * Build a provider over the existing `createSmsSender`.
 *
 * `transport` is injected rather than imported so the emulator suite's fake transport still controls
 * the HTTP call -- the SOS trigger tests depend on that, and it is the reason `sms.ts` exposes it.
 */
export function createLegacyProvider(input: {
  readonly transport: SmsTransport;
  readonly env: Record<string, string | undefined>;
  readonly now?: () => number;
}): SmsProvider | null {
  const config = loadSmsConfig(input.env);
  if (!config) return null;

  const send = createSmsSender(config, input.transport, input.now ?? Date.now);

  return {
    name: "africastalking",

    async send(message): Promise<SmsReceipt> {
      const result = await send([message.to], message.message);
      if (!result.ok) {
        const kind = classifyLegacyFailure(String(result.error ?? ""), (result as { status?: number }).status);
        throw new SmsProviderError(kind, String(result.error ?? "legacy provider rejected the message"));
      }

      const segments = segmentsFor(message.message);
      return {
        providerMessageId: result.messageId ?? "",
        // AT answering `Success` is acceptance, not delivery -- the same rule UgaText's `queued`
        // follows, and the reason `isDelivered` exists. `advanceStatus` may move this to `delivered`
        // on a receipt; nothing here claims it.
        status: "queued",
        recipient: message.to,
        segments,
        cost: segments * LEGACY_ESTIMATED_COST_PER_SEGMENT_UGX,
        currency: "UGX",
        sandbox: false,
        // AT has no idempotency cache, so a receipt is never a replay of an earlier one.
        replayed: false,
      };
    },

    async status(_providerMessageId: string): Promise<DeliveryObservation | undefined> {
      // No status endpoint is wired for AT. `undefined` makes `sweepSmsStatus` leave the record alone
      // rather than inventing an advance. See the header: this is honesty, not an omission.
      return undefined;
    },

    async balance(): Promise<ProviderBalance | undefined> {
      // AT's balance is not queried anywhere, and a fabricated figure would drive the wallet monitor.
      return undefined;
    },

    isConfigured(): boolean {
      return loadSmsConfig(input.env) !== null;
    },
  };
}
