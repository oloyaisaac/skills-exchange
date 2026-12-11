/**
 * Server-enforced feature flags and selective maintenance (T46, T47).
 *
 * Pure: no Firestore, no clock, no I/O. The caller loads a config document and passes it in; this
 * module decides. That separation is what makes every rule below testable without an emulator, and it
 * is the shape the rest of `functions/src/matching/` already uses.
 *
 * ## Why this exists at all
 *
 * Two different problems share one mechanism, and conflating them is what makes flag systems go wrong.
 *
 *   - A **flag** answers "may this capability be used at all right now". The classic failure is a flag
 *     enforced only in the app: the APK on the phone decides, and the phone belongs to the attacker. So
 *     the decision lives HERE, on the server, and the client's copy is a hint for what to draw, never a
 *     permission. `isEnabled()` is called from the callable; `clientHint()` is what the app may show.
 *
 *   - **Maintenance** answers "may this be WRITTEN right now". Reads must keep working: a person whose
 *     job is in progress needs to see it, a worker needs their history, and a support agent needs to
 *     answer the phone. A maintenance mode that blacks out reads turns a deploy into a data-loss scare
 *     ("where did my jobs go") for no operational benefit. `WRITE_BLOCKED_IN_MAINTENANCE` is a short,
 *     deliberate list for that reason.
 *
 * ## Fail-closed, but not fail-silent
 *
 * An unreadable or malformed config must never enable a capability: an operator who cannot be reached
 * is not an authorisation. But a blanket "unknown means off" is how a marketplace disappears during a
 * Firestore blip, so the DEFAULT for an unknown flag is a property of the flag itself --
 * `defaultEnabled` -- declared by whoever added it, and the decision reports WHY it decided so an
 * operator can tell "off by policy" from "off because the config would not load".
 *
 * ## Kill switch
 *
 * `disabled` beats everything, including a per-account allowlist, because the reason to kill a feature
 * is a live incident and the fastest resolution must not depend on enumerating who had it enabled.
 */

/** How a flag is allowed to be rolled out. */
export type Rollout =
  | { kind: "ALL" }
  | { kind: "NONE" }
  | { kind: "PERCENT"; percent: number }
  | { kind: "ALLOWLIST"; uids: string[] };

export interface FlagDefinition {
  /** Stable key. Changing it is a new flag. */
  key: string;
  /** What the operator sees when deciding whether to switch it off. */
  description: string;
  /** What an unconfigured deployment does. Declared per flag, never assumed. */
  defaultEnabled: boolean;
  /**
   * Whether an incident may switch this off WITHOUT deploying.
   *
   * `false` is for invariants that must hold in every configuration -- a flag that could disable a
   * fraud check is not a feature flag, it is a hole with a nice name. Those flags exist in the
   * registry so the registry is complete, and `enforceable` is false so an operator cannot turn them
   * off by accident (or on purpose) from a console.
   */
  killable: boolean;
}

/** The registry. Adding a capability here is how it becomes switchable; there is no dynamic discovery. */
export const FLAG_REGISTRY: readonly FlagDefinition[] = [
  {
    key: "bookings.create",
    description: "Whether a resident may post a new job. Off during a payment incident, on normally.",
    defaultEnabled: true,
    killable: true,
  },
  {
    key: "quotes.submit",
    description: "Whether a worker may send a quote. Separate from bookings.create so a quote-side incident does not stop demand.",
    defaultEnabled: true,
    killable: true,
  },
  {
    key: "payments.momo_collection",
    description: "Whether new MoMo collections may start. Existing escrows are unaffected: this gates STARTING, not settling.",
    defaultEnabled: true,
    killable: true,
  },
  {
    // Item C found this the hard way. `performEscrowRelease` was gated on `payments.payout`, and that key
    // was NOT registered -- so `isEnabled` took its unknown-flag branch and refused every release on a
    // completely unconfigured deployment. Seven emulator tests caught it; the unit tests could not,
    // because they exercise this function rather than the wiring that calls it with an unregistered key.
    //
    // Registered as its own flag rather than folded into `payments.momo_collection`, because the two
    // halves fail in opposite directions. A collection outage stops money coming IN and leaves the
    // platform safe; a payout outage stops money going OUT and leaves workers unpaid for work already
    // done. An operator must be able to close one without closing the other.
    key: "payments.payout",
    description: "Whether escrow may be released to a worker. Separate from collections so a payout-provider outage does not also stop residents funding jobs.",
    defaultEnabled: true,
    killable: true,
  },
  {
    key: "appointments.future_dated",
    description: "T48: whether a resident may book for a later date rather than now.",
    defaultEnabled: false,
    killable: true,
  },
  {
    key: "reviews.submit",
    description: "Whether a completed job may be reviewed.",
    defaultEnabled: true,
    killable: true,
  },
  {
    key: "fraud.scoring",
    description: "Risk-based fraud scoring. Not killable: a flag that can switch off a fraud check is a hole with a nice name.",
    defaultEnabled: true,
    killable: false,
  },
];

/**
 * Capabilities that must work during maintenance.
 *
 * They are REGISTERED like any other flag, deliberately: `isEnabled` refuses an unknown key, so an
 * exempt capability that was not registered would be refused as unknown and the exemption would exist
 * only in the comment. Being registered also means an operator can see them, and `killable: false` means
 * they cannot switch off an SOS.
 */
const EXEMPT_CAPABILITIES: readonly FlagDefinition[] = [
  {
    key: "sos.trigger",
    description: "Emergency SOS. Exempt from maintenance and not killable: a safety path that an operator can switch off is not a safety path.",
    defaultEnabled: true,
    killable: false,
  },
  {
    key: "jobs.progress",
    description: "Recording progress on a job already underway. Exempt: a worker cannot wait for a deploy to finish.",
    defaultEnabled: true,
    killable: false,
  },
  {
    key: "disputes.file",
    description: "Filing a dispute. Exempt: a complaint does not wait for a deploy.",
    defaultEnabled: true,
    killable: false,
  },
  {
    key: "support.contact",
    description: "Reaching support. Exempt: support is most needed exactly when something has gone wrong.",
    defaultEnabled: true,
    killable: false,
  },
];

/**
 * The full registry: switchable capabilities plus the exempt ones.
 *
 * `FLAG_REGISTRY` above is what an operator sees on the flags screen; this is what the code consults.
 * Keeping them separate is the point -- the console should not offer a switch for SOS.
 */
export const ALL_FLAGS: readonly FlagDefinition[] = [...FLAG_REGISTRY, ...EXEMPT_CAPABILITIES];

/** Flags an operator may switch off at runtime. The rest are registry-only, for completeness. */
export function killableFlags(): FlagDefinition[] {
  return ALL_FLAGS.filter((flag) => flag.killable);
}

export interface FlagConfigEntry {
  disabled?: boolean;
  rollout?: Rollout;
}

/** The shape `platform_config/features` is read as. Everything optional: absent is not malformed. */
export interface FlagConfig {
  /** Global kill switch for maintenance. */
  maintenance?: {
    enabled?: boolean;
    message?: string;
    /** Capabilities restored during maintenance. Absent means "use the default list" below. */
  };
  flags?: Record<string, FlagConfigEntry>;
}

/** Reasons a decision came out the way it did. Reported so "off" is never ambiguous. */
export type FlagReason =
  | "ENABLED_DEFAULT"
  | "ENABLED_BY_CONFIG"
  | "ENABLED_BY_ROLLOUT"
  | "DISABLED_BY_CONFIG"
  | "DISABLED_UNKNOWN_FLAG"
  | "DISABLED_CONFIG_UNREADABLE"
  | "DISABLED_OUTSIDE_ROLLOUT";

export interface FlagDecision {
  enabled: boolean;
  reason: FlagReason;
  /** What the client may SHOW. Never what it may DO. */
  clientHint: boolean;
}

/**
 * Capabilities that keep working during maintenance.
 *
 * Reads are not here because reads are not gated at all. These are the WRITES that must survive a
 * deploy: an SOS is a safety path, a live job's progress must still be recorded (a worker standing in
 * someone's kitchen cannot wait for a deploy to finish), and support must be reachable exactly when
 * something has gone wrong.
 *
 * Deliberately short. Every addition is an argument that the write is more important than the reason
 * the platform is in maintenance, and that argument should have to be made explicitly.
 */
export const WRITE_ALLOWED_IN_MAINTENANCE: readonly string[] = [
  "sos.trigger",
  "jobs.progress", // a job already underway
  "disputes.file", // a complaint does not wait for a deploy
  "support.contact",
];

/** A stable, non-cryptographic bucket for percentage rollouts. FNV-1a over `uid:salt:key`. */
export function bucketFor(uid: string, flagKey: string): number {
  let hash = 0x811c9dc5;
  const input = `${uid}:${flagKey}`;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    // 32-bit FNV prime multiply, kept in unsigned range.
    hash = (hash + ((hash << 1) + (hash << 4) + (hash << 7) + (hash << 8) + (hash << 24))) >>> 0;
  }
  return hash % 100;
}

function definitionFor(key: string): FlagDefinition | undefined {
  return ALL_FLAGS.find((flag) => flag.key === key);
}

function rolloutAdmits(rollout: Rollout | undefined, uid: string, key: string): boolean {
  if (!rollout) return true; // an entry with only `disabled` set leaves rollout at 100%.
  switch (rollout.kind) {
    case "ALL":
      return true;
    case "NONE":
      return false;
    case "ALLOWLIST":
      // Membership is evaluated on the SERVER-presented uid, never a client-supplied one.
      return Array.isArray(rollout.uids) && rollout.uids.includes(uid);
    case "PERCENT": {
      // A percentage that is not a number is not "0%" and it is not "100%": it is a broken config, and
      // broken config must not enable anything. Clamping up would be the generous reading; the safe one
      // is to refuse and say so.
      const percent = rollout.percent;
      if (typeof percent !== "number" || Number.isNaN(percent)) return false;
      const bounded = Math.max(0, Math.min(100, percent));
      return bucketFor(uid, key) < bounded;
    }
    default:
      return false;
  }
}

const unreadable = (): FlagDecision => ({
  enabled: false,
  reason: "DISABLED_CONFIG_UNREADABLE",
  clientHint: false,
});

/**
 * May `uid` use `flagKey` right now?
 *
 * `config` is `undefined` when the config document could not be read. That is treated as unreadable
 * rather than empty, because "the operator's console is down" and "the operator configured nothing" are
 * different situations and only one of them is safe to interpret as defaults.
 */
export function isEnabled(flagKey: string, uid: string, config: FlagConfig | undefined): FlagDecision {
  if (config === undefined) return unreadable();

  // Unknown flags are OFF. A capability is enabled by being registered and configured, never by being
  // misspelled -- otherwise a typo in a callable silently opens a path nobody reviewed.
  const definition = definitionFor(flagKey);
  if (!definition) {
    return { enabled: false, reason: "DISABLED_UNKNOWN_FLAG", clientHint: false };
  }

  // Maintenance is a stronger statement than any individual flag: it says the platform is not taking
  // new work. Checked first so a per-flag allowlist cannot leak writes during a freeze.
  if (config.maintenance?.enabled === true && !WRITE_ALLOWED_IN_MAINTENANCE.includes(flagKey)) {
    return { enabled: false, reason: "DISABLED_BY_CONFIG", clientHint: false };
  }

  // A non-killable flag ignores `disabled` entirely. This is the difference between a registry entry and
  // a hole: `fraud.scoring` is listed so operators can see it, and cannot be switched off from a console.
  const entry = config.flags?.[flagKey];
  if (definition.killable && entry?.disabled === true) {
    return { enabled: false, reason: "DISABLED_BY_CONFIG", clientHint: false };
  }

  // A flag's declared default decides whether it is ON; a rollout decides WHO sees it. Both must agree
  // before anything is enabled -- an earlier version read `enabled: definition.defaultEnabled` and only
  // used the rollout to produce a REFUSAL, so a 100% rollout of a default-off flag reported
  // DISABLED and a 0% rollout of a default-on flag reported ENABLED. The rollout now gates the result.
  if (!definition.defaultEnabled) {
    // A default-off flag is enabled only by an explicit rollout that admits this user.
    if (entry?.rollout === undefined) {
      return { enabled: false, reason: "DISABLED_BY_CONFIG", clientHint: false };
    }
    const admitted = rolloutAdmits(entry.rollout, uid, flagKey);
    return {
      enabled: admitted,
      reason: admitted ? "ENABLED_BY_ROLLOUT" : "DISABLED_OUTSIDE_ROLLOUT",
      clientHint: admitted,
    };
  }

  if (!rolloutAdmits(definition.killable ? entry?.rollout : undefined, uid, flagKey)) {
    return { enabled: false, reason: "DISABLED_OUTSIDE_ROLLOUT", clientHint: false };
  }

  return {
    enabled: true,
    reason: entry?.rollout === undefined ? "ENABLED_DEFAULT" : "ENABLED_BY_ROLLOUT",
    clientHint: true,
  };
}

export interface MaintenanceView {
  active: boolean;
  /** Shown to the user. Empty when no message was configured, so the client falls back to its own copy. */
  message: string;
  /** Writes that still work. The client needs this to know an SOS button is still live. */
  allowedWrites: string[];
}

/** What the client may display about maintenance. Advisory: the server re-decides on every write. */
export function maintenanceView(config: FlagConfig | undefined): MaintenanceView {
  if (config === undefined) {
    // Unreadable config is not an outage notice -- inventing one would tell every user the platform is
    // down because one document could not be read.
    return { active: false, message: "", allowedWrites: [...WRITE_ALLOWED_IN_MAINTENANCE] };
  }
  return {
    active: config.maintenance?.enabled === true,
    message: typeof config.maintenance?.message === "string" ? config.maintenance.message : "",
    allowedWrites: [...WRITE_ALLOWED_IN_MAINTENANCE],
  };
}

/**
 * The write gate a callable uses.
 *
 * Returns a refusal message, or `null` to proceed. A callable that forgets to call this is not
 * protected by it -- which is why `scripts/check_maintenance_gate.mjs` requires every write callable in
 * `REQUIRED_GATED_CALLABLES` to consult it. A gate nobody calls is documentation.
 */
export function writeRefusal(
  capability: string,
  uid: string | undefined,
  config: FlagConfig | undefined,
  /**
   * An OUTAGE WINDOW for this capability, already resolved by the caller from `maintenanceMode.ts`.
   *
   * Passed in rather than read here because this module is pure and knows nothing about Firestore, and
   * because the window's reason belongs to the person being refused: "MTN is refusing collections" is a
   * different sentence from "this feature is not available right now", and only the first one tells them
   * whether to wait.
   */
  outageRefusal: string | null = null
): string | null {
  // Unauthenticated writes are never maintenance-gated: they fail authentication first, and this
  // function must not become a second place that decides who may be anonymous.
  if (uid === undefined) return null;
  // The outage window is checked before the global switch: it is per-capability, so it can close money
  // while leaving messages working, and it carries a reason and an end the refuse is owed.
  if (outageRefusal !== null) return outageRefusal;
  const decision = isEnabled(capability, uid, config);
  if (decision.enabled) return null;
  if (config?.maintenance?.enabled === true) {
    const message = typeof config.maintenance.message === "string" ? config.maintenance.message : "";
    return message.length > 0
      ? message
      : "The platform is completing scheduled maintenance. Records remain readable; new changes are paused.";
  }
  return "This feature is not available right now.";
}
