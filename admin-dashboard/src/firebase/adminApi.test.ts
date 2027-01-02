import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Functions } from "@firebase/functions";

const { httpsCallableMock } = vi.hoisted(() => ({ httpsCallableMock: vi.fn() }));
vi.mock("@firebase/functions", () => ({ httpsCallable: httpsCallableMock }));

import { AdminApi, safeCallableMessage } from "./adminApi";

describe("read-only admin callable client", () => {
  beforeEach(() => {
    httpsCallableMock.mockReset();
    httpsCallableMock.mockImplementation((_functions: Functions, name: string) => async (payload: unknown) => ({
      data: { name, payload },
    }));
  });

  it("invokes only the two reviewed read callable names with bounded queue arguments", async () => {
    const api = new AdminApi({} as Functions);
    const results = await Promise.all([
      api.access(),
      api.kycQueue(),
      api.trainingQueue(20),
      api.disputeQueue("DSP-261124-22A", 25),
      api.supportQueue(),
    ]);

    expect(httpsCallableMock.mock.calls.map(([, name]) => name)).toEqual([
      "getAdminAccess",
      "getOperatorDashboardQueue",
      "getOperatorDashboardQueue",
      "getOperatorDashboardQueue",
      "getOperatorDashboardQueue",
    ]);
    expect(results).toEqual([
      { name: "getAdminAccess", payload: {} },
      { name: "getOperatorDashboardQueue", payload: { kind: "kyc", limit: 50 } },
      { name: "getOperatorDashboardQueue", payload: { kind: "training", limit: 20 } },
      { name: "getOperatorDashboardQueue", payload: { kind: "disputes", limit: 25, purposeRef: "DSP-261124-22A" } },
      { name: "getOperatorDashboardQueue", payload: { kind: "support", limit: 50 } },
    ]);
    expect(httpsCallableMock.mock.calls.every(([, name]) =>
      name === "getAdminAccess" || name === "getOperatorDashboardQueue")).toBe(true);
  });
});

describe("safe callable error messages", () => {
  it.each([
    ["functions/unauthenticated", "Your session expired or failed the server MFA check. Sign in again with an enrolled second factor."],
    ["functions/permission-denied", "The server denied this read for your current role."],
    ["functions/failed-precondition", "A verified second-factor session or an approved backend precondition is required."],
    ["functions/unavailable", "The service is temporarily unavailable. Refresh before retrying."],
    ["functions/internal", "This information could not be loaded. No local or database fallback was used."],
  ])("maps %s to a fixed message without echoing arbitrary record text", (code, expected) => {
    const privateMessage = "NIN-PRIVATE-123 phone +256700000000 private ticket message";
    const error = Object.assign(new Error(privateMessage), { code });
    const message = safeCallableMessage(error);
    expect(message).toBe(expected);
    expect(message).not.toContain(privateMessage);
    expect(message).not.toMatch(/NIN-PRIVATE|\+256|private ticket/i);
  });
});
