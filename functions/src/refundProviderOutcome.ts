import { requestRefundFromProvider } from "./refundProviderRequest";
import type { RefundProviderPost, RefundProviderRequest } from "./refundProviderRequest";

export type RefundProviderOutcomePatch<Timestamp> =
  | { status: "FAILED"; statusReason: "token_request_failed_before_refund" }
  | { status: "NEEDS_RECONCILIATION"; providerStatus: number; statusReason: "provider_outcome_unverified" }
  | { status: "PENDING"; providerStatus: number; updatedAt: Timestamp };

/** Only the provider-response boundary is injected; production still owns the gate and reservation. */
export interface RefundProviderOutcomeWriter<Timestamp> {
  updateRefund(refundRef: string, patch: RefundProviderOutcomePatch<Timestamp>): Promise<void>;
  markJobRefundPending(jobId: string): Promise<void>;
}

export type RefundProviderExecutionResult =
  | { kind: "TOKEN_FAILED" }
  | { kind: "OUTCOME_UNVERIFIED"; refundRef: string; providerStatus: number }
  | { kind: "ACCEPTED"; refundRef: string; providerStatus: number };

/**
 * Exercise the provider request and its immediate Firestore state transition through injected
 * boundaries. The callable supplies Axios and Firestore only after refunds are enabled and the
 * transactional reservation has succeeded. Stub tests never enable that gate or contact a provider.
 */
export async function executeRefundProviderStage<Timestamp>(
  request: RefundProviderRequest,
  post: RefundProviderPost,
  writer: RefundProviderOutcomeWriter<Timestamp>,
  serverTimestamp: () => Timestamp,
): Promise<RefundProviderExecutionResult> {
  const outcome = await requestRefundFromProvider(request, post);
  if (outcome.kind === "TOKEN_FAILED") {
    await writer.updateRefund(request.refundRef, {
      status: "FAILED",
      statusReason: "token_request_failed_before_refund",
    });
    return { kind: "TOKEN_FAILED" };
  }
  if (outcome.kind === "OUTCOME_UNVERIFIED") {
    await writer.updateRefund(request.refundRef, {
      status: "NEEDS_RECONCILIATION",
      providerStatus: outcome.providerStatus,
      statusReason: "provider_outcome_unverified",
    });
    return {
      kind: "OUTCOME_UNVERIFIED",
      refundRef: request.refundRef,
      providerStatus: outcome.providerStatus,
    };
  }

  await writer.updateRefund(request.refundRef, {
    status: "PENDING",
    providerStatus: outcome.providerStatus,
    updatedAt: serverTimestamp(),
  });
  await writer.markJobRefundPending(request.jobId);
  return {
    kind: "ACCEPTED",
    refundRef: request.refundRef,
    providerStatus: outcome.providerStatus,
  };
}
