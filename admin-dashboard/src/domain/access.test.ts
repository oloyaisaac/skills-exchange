import { describe, expect, it } from "vitest";
import {
  canOpenModule,
  decideAccess,
  DASHBOARD_MODULES,
  DISABLED_FINANCIAL_CAPABILITIES,
  INITIAL_OPERATOR_ROLE_LABELS,
  hasMfaSecondFactorClaim,
  visibleModules,
} from "./access";

const serverAccess = {
  admin: true,
  provisioned: true,
  malformed: false,
  roles: ["verification_officer"],
  capabilities: ["user.read", "verification.review", "audit.read"],
};
const mfaClaims = { firebase: { sign_in_second_factor: "totp" } };

describe("operator access parsing", () => {
  it("requires server roles, provisioned status, and verified MFA", () => {
    expect(decideAccess(serverAccess, mfaClaims)).toMatchObject({ ok: true });
    expect(decideAccess(serverAccess, {})).toEqual({ ok: false, reason: "mfa-required" });
  });

  it("rejects non-admin, malformed, legacy, and malformed response shapes", () => {
    expect(decideAccess({ ...serverAccess, admin: false }, mfaClaims)).toEqual({ ok: false, reason: "not-admin" });
    expect(decideAccess({ ...serverAccess, malformed: true }, mfaClaims)).toEqual({ ok: false, reason: "malformed-roles" });
    expect(decideAccess({ ...serverAccess, provisioned: false }, mfaClaims)).toEqual({ ok: false, reason: "unprovisioned" });
    expect(decideAccess({ ...serverAccess, roles: ["payment_administrator"] }, mfaClaims)).toEqual({ ok: false, reason: "unsupported-roles" });
    expect(decideAccess({ ...serverAccess, capabilities: "verification.review" }, mfaClaims)).toEqual({ ok: false, reason: "invalid-response" });
  });

  it("uses only the configured dashboard role allowlist and keeps Operations Manager least-privileged", () => {
    expect(INITIAL_OPERATOR_ROLE_LABELS).toEqual({
      super_admin: "Super Admin",
      verification_officer: "KYC Reviewer",
      support_officer: "Support Agent",
      dispute_investigator: "Dispute Officer",
      operations_manager: "Operations Manager",
    });
    const decision = decideAccess({
      admin: true,
      provisioned: true,
      malformed: false,
      roles: ["operations_manager"],
      capabilities: ["user.read", "job.monitor", "audit.read"],
    }, mfaClaims);
    if (!decision.ok) throw new Error("Operations Manager fixture should be accepted");
    expect(visibleModules(decision.access).map(({ id }) => id)).toEqual(["overview", "workers", "jobs", "audit"]);
    expect(decision.access.capabilities).not.toContain("payment.refund");
    expect(decision.access.capabilities).not.toContain("role.assign");
  });

  it("recognizes only a non-empty Firebase second-factor claim", () => {
    expect(hasMfaSecondFactorClaim(mfaClaims)).toBe(true);
    expect(hasMfaSecondFactorClaim({ sign_in_second_factor: "totp" })).toBe(false);
    expect(hasMfaSecondFactorClaim({ firebase: { sign_in_second_factor: " " } })).toBe(false);
  });
});

describe("capability-gated navigation", () => {
  it("only shows modules backed by the server capability list", () => {
    const decision = decideAccess(serverAccess, mfaClaims);
    if (!decision.ok) throw new Error("fixture access should be valid");
    expect(visibleModules(decision.access).map(({ id }) => id)).toEqual(["overview", "workers", "kyc", "training", "audit"]);
    const disputes = DASHBOARD_MODULES.find((module) => module.id === "disputes");
    expect(disputes && canOpenModule(decision.access, disputes)).toBe(false);
  });

  it("does not define a financial page or offer financial capabilities", () => {
    const moduleIds = DASHBOARD_MODULES.map(({ id }) => id);
    expect(moduleIds).not.toContain("payments");
    expect(moduleIds.join(" ")).not.toMatch(/refund|payout|escrow/i);
    expect(DISABLED_FINANCIAL_CAPABILITIES).toEqual(["payment.read", "payment.refund", "commission.manage"]);
    expect(DASHBOARD_MODULES.some((module) => DISABLED_FINANCIAL_CAPABILITIES.includes(module.capability as never))).toBe(false);
  });
});
