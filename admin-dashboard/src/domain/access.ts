export type OperatorCapability = string;

export interface ServerAdminAccess {
  admin: boolean;
  provisioned: boolean;
  malformed: boolean;
  roles: string[];
  capabilities: OperatorCapability[];
}

export type AccessBlockReason =
  | "invalid-response"
  | "not-admin"
  | "unprovisioned"
  | "malformed-roles"
  | "unsupported-roles"
  | "mfa-required";

export type AccessDecision =
  | { ok: true; access: ServerAdminAccess }
  | { ok: false; reason: AccessBlockReason };

export interface ModuleDefinition {
  id: string;
  label: string;
  description: string;
  capability: OperatorCapability | null;
  icon: "overview" | "workers" | "verification" | "training" | "jobs" | "disputes" | "support" | "audit" | "sos";
  backend: "available" | "not-implemented";
}

/**
 * Navigation is capability-based and the capability set always comes from the authenticated server.
 * There is intentionally no client-side role-to-capability mapping.
 */
export const DASHBOARD_MODULES: readonly ModuleDefinition[] = [
  {
    id: "overview",
    label: "Overview",
    description: "Authorized queue counts and platform status",
    capability: null,
    icon: "overview",
    backend: "available",
  },
  {
    id: "workers",
    label: "Workers",
    description: "Worker status and review queues",
    capability: "user.read",
    icon: "workers",
    backend: "not-implemented",
  },
  {
    id: "kyc",
    label: "KYC review",
    description: "Submission status and review SLA",
    capability: "verification.review",
    icon: "verification",
    backend: "available",
  },
  {
    id: "training",
    label: "Training & activation",
    description: "Training review requests and activation status",
    capability: "verification.review",
    icon: "training",
    backend: "available",
  },
  {
    id: "jobs",
    label: "Jobs & dispatch",
    description: "Job lifecycle and dispatch visibility",
    capability: "job.monitor",
    icon: "jobs",
    backend: "not-implemented",
  },
  {
    id: "disputes",
    label: "Disputes & appeals",
    description: "Case status with an audited purpose reference",
    capability: "dispute.read",
    icon: "disputes",
    backend: "available",
  },
  {
    id: "support",
    label: "Support",
    description: "Support ticket queue summaries",
    capability: "support.ticket.manage",
    icon: "support",
    backend: "available",
  },
  {
    id: "sos",
    label: "SOS incidents",
    description: "Live emergency incidents as a summary feed; precise location stays on the audited desk callable",
    capability: "incident.read",
    icon: "sos",
    backend: "available",
  },
  {
    id: "audit",
    label: "Audit & reporting",
    description: "Protected audit log and operational reports",
    capability: "audit.read",
    icon: "audit",
    backend: "not-implemented",
  },
] as const;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const stringArray = (value: unknown): string[] | null => {
  if (!Array.isArray(value) || value.some((item) => typeof item !== "string" || item.trim() === "")) return null;
  return value.map((item) => item.trim());
};

export const INITIAL_OPERATOR_ROLE_LABELS: Readonly<Record<string, string>> = {
  super_admin: "Super Admin",
  verification_officer: "KYC Reviewer",
  support_officer: "Support Agent",
  dispute_investigator: "Dispute Officer",
  operations_manager: "Operations Manager",
};

const INITIAL_OPERATOR_ROLE_IDS = new Set(Object.keys(INITIAL_OPERATOR_ROLE_LABELS));

export function dashboardRoleLabel(role: string): string {
  return INITIAL_OPERATOR_ROLE_LABELS[role] ?? "Unsupported operator role";
}

export function hasMfaSecondFactorClaim(claims: unknown): boolean {
  if (!isRecord(claims) || !isRecord(claims.firebase)) return false;
  const factor = claims.firebase.sign_in_second_factor;
  return typeof factor === "string" && factor.trim().length > 0;
}

/** Fail closed on legacy, malformed, unauthenticated, and non-MFA operator access. */
export function decideAccess(serverValue: unknown, claims: unknown): AccessDecision {
  if (!isRecord(serverValue) || typeof serverValue.admin !== "boolean" ||
      typeof serverValue.provisioned !== "boolean" || typeof serverValue.malformed !== "boolean") {
    return { ok: false, reason: "invalid-response" };
  }
  if (serverValue.admin !== true) return { ok: false, reason: "not-admin" };
  if (serverValue.malformed) return { ok: false, reason: "malformed-roles" };
  if (serverValue.provisioned !== true) return { ok: false, reason: "unprovisioned" };
  if (!hasMfaSecondFactorClaim(claims)) return { ok: false, reason: "mfa-required" };
  const roles = stringArray(serverValue.roles);
  const capabilities = stringArray(serverValue.capabilities);
  if (!roles || roles.length === 0 || new Set(roles).size !== roles.length || !capabilities) {
    return { ok: false, reason: "invalid-response" };
  }
  if (roles.some((role) => !INITIAL_OPERATOR_ROLE_IDS.has(role))) return { ok: false, reason: "unsupported-roles" };
  return {
    ok: true,
    access: {
      admin: true,
      provisioned: true,
      malformed: false,
      roles,
      capabilities,
    },
  };
}

export function moduleFor(id: string): ModuleDefinition | undefined {
  return DASHBOARD_MODULES.find((module) => module.id === id);
}

export function canOpenModule(access: ServerAdminAccess, module: ModuleDefinition): boolean {
  return module.capability === null || access.capabilities.includes(module.capability);
}

export function visibleModules(access: ServerAdminAccess): ModuleDefinition[] {
  return DASHBOARD_MODULES.filter((module) => canOpenModule(access, module));
}

export function canUseDashboardData(access: ServerAdminAccess): boolean {
  return access.admin && access.provisioned && !access.malformed && access.capabilities.length > 0;
}

export const DISABLED_FINANCIAL_CAPABILITIES = [
  "payment.read",
  "payment.refund",
  "commission.manage",
] as const;
