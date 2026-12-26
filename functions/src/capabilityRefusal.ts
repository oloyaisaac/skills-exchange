// GAP-006 §3: authorization refusal auditing.
//
// `requireCapability` throws `permission-denied` and writes nothing. For most refusals that is right --
// an operator pressing a button they were never granted is not an event. For a handful of capabilities it
// is the single most interesting row an insider-threat review could find: an administrator who does not
// hold `role.assign` trying to assign a role, or one attempting `recovery.decide` on an account they also
// reviewed. Those attempts are invisible today.
//
// This module is the PURE half: what to record, whether the record is suppressed by the rate limit, and
// how the two tiers are keyed. It has no Firestore and no clock, so every rule below is testable without
// an emulator, which is the only way these cases get exercised at all in this environment.
//
// Design decisions worth stating, because each one is a way this feature goes wrong:
//
//   1. TWO TIERS, not one. A ledger entry per denial is a denial-of-service surface: a caller in a loop
//      writes unbounded rows into a hash-chained collection that is append-only and expensive to store.
//      Consequential capabilities get a full entry (rate-limited); everything else gets a counter.
//
//   2. THE DENIAL IS NOT CONDITIONAL ON THE AUDIT. The caller throws the refusal unconditionally. An
//      audit failure must never turn a refusal into a success -- that is the one failure mode that
//      matters most, and it is enforced by ordering, not by convention.
//
//   3. NOTHING CLIENT-SUPPLIED REACHES THE TRAIL. `purposeRef` is built from the capability constant. No
//      target uid, no payload, no role list. The record says "this actor was refused this capability",
//      which is enough to investigate and nothing more. A client-supplied id written into a tamper-evident
//      trail is attacker-controlled data presented as evidence.
//
//   4. THE REASON IS AN ENUM. The thrown message names the roles the caller holds -- useful to them,
//      unnecessary and mildly leaky in a durable store.

/**
 * Capabilities whose refusal is recorded at full fidelity in the chained ledger.
 *
 * These are the ones where an attempt is itself a signal: the capability moves money, changes what an
 * account can do, changes who is an administrator, or reads evidence. A refusal of `user.read` says only
 * that someone without a role pressed a button; a refusal of `role.assign` says someone tried to make
 * themselves or another account an administrator without the right to.
 */
export const CONSEQUENTIAL_CAPABILITIES = [
  "role.assign",
  "payment.refund",
  "commission.manage",
  "user.suspend",
  "dispute.decide",
  "appeal.decide",
  "recovery.decide",
  "platform.maintenance",
  "announcement.publish",
  "audit.reconcile",
  "retention.manage",
  "evidence.read",
  "kyc.document.read",
  "message.read",
] as const;

export type RefusalReason = "NO_ROLE" | "REVOKED" | "UNKNOWN_ROLE" | "NOT_GRANTED";

/** How many full-fidelity ledger entries one actor may add per hour before the rest are summarised. */
export const REFUSALS_PER_ACTOR_HOUR = 20;

/** The ledger entry's record type. A refusal is not a read of a dispute or a payment; stamping it as one
 *  would put a false record type into a tamper-evident trail, which is the defect this union already
 *  carries a comment about from the SOS case. */
export const REFUSAL_RECORD_TYPE = "admin_capability" as const;

/**
 * Whether the refusal gets a chained entry (true) or a counter (false).
 *
 * Unknown capability names go to the COUNTER: the caller passes a constant from the grant matrix, so an
 * unknown name means the code and the matrix disagree, and a full-fidelity entry for a capability that
 * does not exist would be noise in the tier that is supposed to be signal.
 */
export function isConsequential(capability: string): boolean {
  return (CONSEQUENTIAL_CAPABILITIES as readonly string[]).includes(capability);
}

/** The `purposeRef` for a refusal. Server-constructed from the capability constant, never from `data`. */
export function refusalPurposeRef(capability: string): string {
  // Truncated defensively: the value is a constant today, but a future computed capability must not be
  // able to write an unbounded string into the ledger's document id or a field with a size limit.
  return `capability:${capability.slice(0, 64)}`;
}

/**
 * The counter document id for the aggregated tier.
 *
 * Keyed by actor, capability and HOUR, so a loop produces one document with a rising count rather than
 * thousands of rows. The hour bucket is supplied rather than read from a clock so the key is testable.
 */
export function refusalCounterId(actorUid: string, capability: string, hourBucket: number): string {
  // Firestore document ids cannot contain `/`, and a uid is opaque. Replacing rather than encoding keeps
  // the id readable in the console, which is where someone will actually look at it.
  const safeActor = actorUid.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 96);
  const safeCapability = capability.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 64);
  return `${safeActor}_${safeCapability}_${hourBucket}`;
}

/** The hourly ledger bucket id, matching `recordSensitiveRead`'s per-actor-day chain prefix. */
export function refusalHourBucket(now: number): number {
  return Math.floor(now / 3_600_000);
}

/** The daily chain document id, matching `recordSensitiveRead`'s `${uid}_${day}` shape. */
export function refusalLedgerId(actorUid: string, now: number): string {
  return `${actorUid.replace(/[^A-Za-z0-9_-]/g, "_")}_${new Date(now).toISOString().slice(0, 10)}`;
}

/**
 * Decide what to write for this refusal.
 *
 * `entriesThisHour` is the count of full-fidelity entries this actor already added in the current hour,
 * which the caller reads from the counter document. It is supplied rather than counted here so the
 * decision is pure and the caller can make the read part of the same transaction that increments it.
 */
export type RefusalRecordPlan =
  | { tier: "ledger"; ledgerId: string; suppressCount: 0 }
  | { tier: "ledger-throttled"; ledgerId: string; suppressCount: number }
  | { tier: "counter"; counterId: string };

export function planRefusal(input: {
  actorUid: string;
  capability: string;
  now: number;
  /** Full-fidelity entries this actor has already written in this hour. */
  entriesThisHour: number;
  /** Refusals already suppressed in this hour, carried forward so the marker reports a total. */
  suppressedSoFar?: number;
}): RefusalRecordPlan {
  const { actorUid, capability, now } = input;
  if (!isConsequential(capability)) {
    return { tier: "counter", counterId: refusalCounterId(actorUid, capability, refusalHourBucket(now)) };
  }
  const ledgerId = refusalLedgerId(actorUid, now);
  if (input.entriesThisHour < REFUSALS_PER_ACTOR_HOUR) {
    return { tier: "ledger", ledgerId, suppressCount: 0 };
  }
  // Past the cap: ONE marker per hour carrying the running suppressed total, not one per refusal. The
  // trail records that something happened -- and how much of it -- without being flooded.
  return {
    tier: "ledger-throttled",
    ledgerId,
    suppressCount: (input.suppressedSoFar ?? 0) + 1,
  };
}

/**
 * The audit event body for a refusal.
 *
 * Shaped exactly like the `AuditEvent` the rest of the ledger uses, so the hash chain verifies with the
 * same function. `subjectUid` is empty: a refusal happens before the target is resolved, and recording an
 * unvalidated client-supplied id would write attacker-controlled data into the chain.
 */
export function refusalEvent(input: {
  actorUid: string;
  capability: string;
  reason: RefusalReason;
  operation: string;
}): {
  actorUid: string;
  action: "CAPABILITY_REFUSED";
  recordType: typeof REFUSAL_RECORD_TYPE;
  subjectUid: "";
  purposeRef: string;
  outcome: "DENIED";
  denialReason: RefusalReason;
  resultCount: 0;
  operation: string;
} {
  return {
    actorUid: input.actorUid,
    action: "CAPABILITY_REFUSED",
    recordType: REFUSAL_RECORD_TYPE,
    subjectUid: "",
    purposeRef: refusalPurposeRef(input.capability),
    outcome: "DENIED",
    denialReason: input.reason,
    resultCount: 0,
    // The callable's name. Not the capability again: an investigator wants to know WHAT was attempted,
    // and two callables can share a capability.
    operation: input.operation.slice(0, 96),
  };
}

/**
 * Classify a refusal from the actor's state.
 *
 * Kept here rather than inline so the taxonomy is stated once. `NOT_GRANTED` is the default: it is the
 * honest answer when the actor is a legitimate administrator whose role set simply does not include the
 * capability -- which is the overwhelmingly common case and not, by itself, suspicious.
 */
export function refusalReasonFor(input: {
  hasAdminClaim: boolean;
  revoked?: boolean;
  malformedRoles?: boolean;
}): RefusalReason {
  if (input.revoked === true) return "REVOKED";
  if (input.malformedRoles === true) return "UNKNOWN_ROLE";
  if (!input.hasAdminClaim) return "NO_ROLE";
  return "NOT_GRANTED";
}

/**
 * GAP-006 §3.4: the insider-signal rule, as a pure function.
 *
 * The specification asks for an alert on repeated denials -- "one denial is usually a mistake, twenty in an
 * hour is a different kind of event" -- and `sensitiveAccess.denialCount` was written for it and then never
 * called. It reads a LEDGER, which is the wrong shape here: the aggregated tier deliberately does not write
 * one row per denial, so counting ledger rows would under-count exactly the looping actor the rule exists to
 * catch. The counter collection is the honest source: it is keyed (actor, capability, hour) and carries a
 * `count` that rises with every refusal.
 *
 * Window semantics, stated rather than implied: the counter buckets by hour, so a 15-minute window cannot be
 * reproduced from it exactly. This rule therefore fires on the CURRENT hour bucket plus the previous one --
 * a real 60-120 minute window -- and the alert says so. Over-counting an insider signal is the safe error;
 * under-counting is not.
 *
 * Threshold is supplied, not baked in, so the caller owns the policy.
 */
export interface RefusalCounterRow {
  actorUid: string;
  capability: string;
  hourBucket: number;
  count: number;
}

export interface RepeatedDenialFinding {
  actorUid: string;
  /** Refusals across the window, summed over capabilities. */
  denials: number;
  /** The capabilities that were refused, most frequent first. */
  capabilities: string[];
  /** Earliest bucket the finding covers, so the alert can state its own window. */
  fromBucket: number;
  toBucket: number;
}

export function findRepeatedDenials(
  rows: readonly RefusalCounterRow[],
  windowBuckets: readonly number[],
  threshold: number,
  maxCapabilities = 5
): RepeatedDenialFinding[] {
  if (!Number.isFinite(threshold) || threshold <= 0) return [];
  const sought = new Set(windowBuckets);
  const byActor = new Map<string, { denials: number; perCapability: Map<string, number>; buckets: number[] }>();

  for (const row of rows) {
    if (!sought.has(row.hourBucket)) continue;
    if (!Number.isFinite(row.count) || row.count <= 0) continue;
    const entry = byActor.get(row.actorUid) ?? {
      denials: 0,
      perCapability: new Map<string, number>(),
      buckets: [],
    };
    entry.denials += row.count;
    entry.perCapability.set(row.capability, (entry.perCapability.get(row.capability) ?? 0) + row.count);
    entry.buckets.push(row.hourBucket);
    byActor.set(row.actorUid, entry);
  }

  const findings: RepeatedDenialFinding[] = [];
  for (const [actorUid, entry] of byActor) {
    if (entry.denials < threshold) continue;
    const capabilities = [...entry.perCapability.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, maxCapabilities)
      .map(([capability]) => capability);
    findings.push({
      actorUid,
      denials: entry.denials,
      capabilities,
      fromBucket: Math.min(...entry.buckets),
      toBucket: Math.max(...entry.buckets),
    });
  }
  // Loudest first: an operator reads the top of the list.
  return findings.sort((a, b) => b.denials - a.denials || a.actorUid.localeCompare(b.actorUid));
}
