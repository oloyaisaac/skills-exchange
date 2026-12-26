import { buildRefundPayload, refundRequestDisposition } from "./refund";

/** The provider settings required for one refund request. */
export interface RefundProviderConfig {
  baseUrl: string;
  apiUser: string;
  apiKey: string;
  subscriptionKey: string;
  environment: string;
}

/** Minimal HTTP surface used by the refund flow; production supplies Axios, tests supply a stub. */
export interface RefundProviderPostOptions {
  headers: Record<string, string>;
  timeout: number;
  validateStatus: () => boolean;
}

export interface RefundProviderHttpResponse {
  status: number;
  data?: unknown;
}

export type RefundProviderPost = (
  url: string,
  body: unknown,
  options: RefundProviderPostOptions
) => Promise<RefundProviderHttpResponse>;

export interface RefundProviderRequest {
  jobId: string;
  refundRef: string;
  amount: number;
  currency: string;
  providerReferenceId: string;
  config: RefundProviderConfig;
}

export type RefundProviderOutcome =
  | { kind: "TOKEN_FAILED" }
  | { kind: "OUTCOME_UNVERIFIED"; providerStatus: number }
  | { kind: "ACCEPTED"; providerStatus: number };

function readAccessToken(data: unknown): string | undefined {
  if (data === null || typeof data !== "object" || Array.isArray(data)) return undefined;
  const token = (data as { access_token?: unknown }).access_token;
  return typeof token === "string" && token.length > 0 && token.trim() === token && !/\s/.test(token)
    ? token : undefined;
}

/**
 * Make the MTN token and refund HTTP requests, but perform no network I/O unless the caller supplies
 * a transport. The production callable supplies Axios only after its hard-coded refund gate and
 * transactional reservation pass; tests can exercise accepted and uncertain provider responses with
 * a stub without enabling refunds or contacting a real provider.
 */
export async function requestRefundFromProvider(
  request: RefundProviderRequest,
  post: RefundProviderPost
): Promise<RefundProviderOutcome> {
  const { config } = request;
  const basic = Buffer.from(`${config.apiUser}:${config.apiKey}`).toString("base64");
  let tokenResponse: RefundProviderHttpResponse;
  try {
    tokenResponse = await post(`${config.baseUrl}/collection/token/`, {}, {
      headers: {
        Authorization: `Basic ${basic}`,
        "Ocp-Apim-Subscription-Key": config.subscriptionKey,
      },
      timeout: 15000,
      validateStatus: () => true,
    });
  } catch {
    return { kind: "TOKEN_FAILED" };
  }

  const accessToken = readAccessToken(tokenResponse.data);
  if (tokenResponse.status !== 200 || !accessToken) {
    return { kind: "TOKEN_FAILED" };
  }

  let providerStatus = 0;
  try {
    const response = await post(
      `${config.baseUrl}/collection/v1_0/requesttopay/${request.providerReferenceId}/refund`,
      buildRefundPayload(request.amount, request.currency, request.jobId),
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "X-Reference-Id": request.refundRef,
          "X-Target-Environment": config.environment,
          "Ocp-Apim-Subscription-Key": config.subscriptionKey,
          "Content-Type": "application/json",
        },
        timeout: 20000,
        validateStatus: () => true,
      }
    );
    providerStatus = response.status;
  } catch {
    // A timeout/disconnect cannot prove whether the provider accepted the refund.
    providerStatus = 0;
  }

  return refundRequestDisposition(providerStatus) === "ACCEPTED"
    ? { kind: "ACCEPTED", providerStatus }
    : { kind: "OUTCOME_UNVERIFIED", providerStatus };
}
