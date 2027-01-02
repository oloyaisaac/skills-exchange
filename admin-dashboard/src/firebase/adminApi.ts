import { httpsCallable, type Functions } from "@firebase/functions";

export type ReadCallableName = "getAdminAccess" | "getOperatorDashboardQueue";
export type DashboardQueueKind = "kyc" | "training" | "disputes" | "support" | "sos";

export interface AdminAccessPayload {
  admin: boolean;
  provisioned: boolean;
  malformed: boolean;
  roles: string[];
  capabilities: string[];
}

/** The web app exports read calls only. No decision, activation, settlement, or ticket-update callable is wired. */
export class AdminApi {
  constructor(private readonly functions: Functions) {}

  async access(): Promise<unknown> {
    return this.call<unknown>("getAdminAccess", {});
  }

  async kycQueue(limit = 50): Promise<unknown> {
    return this.queue("kyc", limit);
  }

  async trainingQueue(limit = 50): Promise<unknown> {
    return this.queue("training", limit);
  }

  async disputeQueue(purposeRef: string, limit = 50): Promise<unknown> {
    return this.queue("disputes", limit, purposeRef);
  }

  async supportQueue(limit = 50): Promise<unknown> {
    return this.queue("support", limit);
  }

  /** REM-082: live SOS incidents as a summary feed only -- no location is projected server-side. */
  async sosQueue(limit = 50): Promise<unknown> {
    return this.queue("sos", limit);
  }

  private async queue(kind: DashboardQueueKind, limit: number, purposeRef?: string): Promise<unknown> {
    return this.call("getOperatorDashboardQueue", {
      kind,
      limit,
      ...(purposeRef === undefined ? {} : { purposeRef }),
    });
  }

  private async call<T>(name: ReadCallableName, payload: Record<string, unknown>): Promise<T> {
    const callable = httpsCallable<Record<string, unknown>, T>(this.functions, name);
    const result = await callable(payload);
    return result.data;
  }
}

export function safeCallableMessage(error: unknown): string {
  const code = typeof error === "object" && error !== null && "code" in error
    ? String((error as { code?: unknown }).code ?? "")
    : "";
  if (code.includes("unauthenticated")) return "Your session expired or failed the server MFA check. Sign in again with an enrolled second factor.";
  if (code.includes("permission-denied")) return "The server denied this read for your current role.";
  if (code.includes("failed-precondition")) return "A verified second-factor session or an approved backend precondition is required.";
  if (code.includes("unavailable")) return "The service is temporarily unavailable. Refresh before retrying.";
  return "This information could not be loaded. No local or database fallback was used.";
}
