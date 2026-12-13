// PHASE 2 / brief §8 and §17 — an audit trail for reading other people's private data.
//
// What exists today: `scripts/check_admin_audit_written.mjs` requires admin-gated *mutating* callables
// to write to `admin_audit`, and explicitly exempts read-only ones. So `canAccessEvidence` will
// correctly refuse an administrator who has no purpose reference — and then nothing records that
// anybody tried. The most sensitive reads in the product (KYC documents, private messages, dispute
// evidence, payment records) are the ones with no trail, and a pattern of attempts to read them is
// exactly what an insider-threat review needs to see.
//
// Two properties this module has and a plain `add()` does not:
//
//   1. **A read cannot be un-logged.** `readSensitive` returns the access grant and the appended entry
//      together, and the grant type carries no data — the caller must use the returned entry. There is
//      no API here that grants access without producing a log line.
//   2. **The log is tamper-evident.** Entries are hash-chained: each entry's hash covers its own
//      content plus the previous entry's hash. Editing or deleting an entry in the middle breaks
//      `verifyChain` from that point on. This does not make deletion impossible — only detectable,
//      which is the honest guarantee for an append-only list held in the same database.
//
// Denials are logged with the same weight as grants, and the entry never contains the content that
// was read: an audit log that copies the private message it recorded would be a second copy of the
// data it exists to protect.

import { createHash } from "node:crypto";

import { canAccessEvidence, type AdminActor, type SensitiveRecord } from "./adminRoles.js";

export const AUDIT_ACTIONS = [
  "READ_SENSITIVE_RECORD",
  "EXPORT_RECORD",
  "ROLE_CHANGE",
  "RETENTION_DELETE",
  // GAP-006 §3: an authorization refusal. Its own action rather than `READ_SENSITIVE_RECORD` with a
  // `DENIED` outcome, because a refusal reads nothing -- nothing was disclosed. Filing it as a read
  // would make every "how many sensitive records were disclosed" query wrong, and the trail's whole
  // value is that its categories mean something.
  "CAPABILITY_REFUSED",
] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

export type AuditOutcome = "GRANTED" | "DENIED";

export interface AuditEvent {
  actorUid: string;
  action: AuditAction;
  /** The kind of record, never the record itself. */
  recordType: SensitiveRecord | "admin_role" | "data_category";
  /** Whose record this is. */
  subjectUid: string;
  /** The dispute, incident or ticket that justifies the access. */
  purposeRef: string;
  outcome: AuditOutcome;
  /** Set only for DENIED entries. */
  denialReason?: string;
  /**
   * How many records the read disclosed. "Read 50 disputes" and "read 1" are different events to a
   * reviewer, and the count is the only part of the content that belongs in a trail.
   *
   * This field was missing from the interface while both queue callables passed it, so it was DROPPED by
   * TypeScript's object-literal typing -- not stored, not hashed, gone. The grant path looked correct at
   * every call site and the trail recorded nothing about scale. Added, and folded into `canonical()`
   * below: a value inside a hash-chained entry that the hash does not cover can be altered without
   * breaking the chain, which is the exact property the chain exists to provide.
   */
  resultCount: number;
  at: number;
}

export interface AuditEntry extends AuditEvent {
  /** 1-based position in the chain. */
  seq: number;
  prevHash: string;
  hash: string;
}

/** The genesis link. A chain that starts anywhere else is not this chain. */
export const GENESIS_HASH = "0".repeat(64);

/**
 * Canonical serialisation for hashing.
 *
 * Field order is fixed here rather than inherited from object key order, so two entries with the same
 * content always hash the same however they were constructed. `undefined` and absent are treated
 * identically, so a JSON round-trip cannot change a hash.
 */
function canonical(event: AuditEvent & { seq: number; prevHash: string }): string {
  return [
    event.seq,
    event.prevHash,
    event.actorUid,
    event.action,
    event.recordType,
    event.subjectUid,
    event.purposeRef,
    event.outcome,
    event.denialReason ?? "",
    event.resultCount,
    event.at,
  ].join("\u0000");
}

export function hashEntry(event: AuditEvent & { seq: number; prevHash: string }): string {
  return createHash("sha256").update(canonical(event), "utf8").digest("hex");
}

/**
 * Append one event to the chain.
 *
 * The last entry's `hash` becomes the new `prevHash`, and `seq` must be contiguous — a gap is
 * refused at write time rather than discovered later, because a gap is the signature of a deleted
 * entry.
 */
export function appendAudit(ledger: readonly AuditEntry[], event: AuditEvent): AuditEntry[] {
  if (typeof event.actorUid !== "string" || event.actorUid.trim() === "") {
    throw new Error("an audit entry must name the actor");
  }
  if (!AUDIT_ACTIONS.includes(event.action)) throw new Error(`unknown audit action: ${String(event.action)}`);
  if (!["GRANTED", "DENIED"].includes(event.outcome)) throw new Error(`unknown audit outcome: ${String(event.outcome)}`);
  if (event.outcome === "DENIED" && !event.denialReason?.trim()) {
    throw new Error("a denied access attempt must record why it was denied");
  }
  if (event.outcome === "GRANTED" && event.denialReason !== undefined) {
    throw new Error("a granted access attempt cannot carry a denial reason");
  }
  if (typeof event.purposeRef !== "string" || event.purposeRef.trim() === "") {
    throw new Error("every audit entry must reference the purpose that justified it");
  }

  const prev = ledger[ledger.length - 1];
  const lastSeq = prev?.seq ?? 0;
  if (ledger.length > 0 && prev.seq !== ledger.length) {
    throw new Error(`the ledger is not contiguous: last entry is seq ${prev.seq} in a list of ${ledger.length}`);
  }
  const seq = lastSeq + 1;
  const prevHash = prev?.hash ?? GENESIS_HASH;
  const body = { ...event, seq, prevHash };
  return [...ledger, { ...body, hash: hashEntry(body) }];
}

export type ChainVerification =
  | { ok: true; length: number; headHash: string }
  | { ok: false; brokenAtSeq: number; reason: "HASH_MISMATCH" | "LINK_BROKEN" | "BAD_SEQ" };

/**
 * Verify the whole chain.
 *
 * Returns the *first* broken position, not a boolean, because "somewhere in these 40,000 entries
 * something changed" is not an actionable finding.
 */
export function verifyChain(ledger: readonly AuditEntry[]): ChainVerification {
  let prevHash = GENESIS_HASH;
  for (let i = 0; i < ledger.length; i += 1) {
    const entry = ledger[i];
    if (entry.seq !== i + 1) return { ok: false, brokenAtSeq: entry.seq, reason: "BAD_SEQ" };
    if (entry.prevHash !== prevHash) return { ok: false, brokenAtSeq: entry.seq, reason: "LINK_BROKEN" };
    if (entry.hash !== hashEntry({ ...entry })) return { ok: false, brokenAtSeq: entry.seq, reason: "HASH_MISMATCH" };
    prevHash = entry.hash;
  }
  return { ok: true, length: ledger.length, headHash: prevHash };
}

export type SensitiveReadResult =
  | { ok: true; entry: AuditEntry; ledger: AuditEntry[] }
  | { ok: false; entry: AuditEntry; ledger: AuditEntry[]; reason: string };

/**
 * The only way to reach a sensitive record.
 *
 * Note the signature: both branches return a ledger, so a refusal is recorded even when the caller
 * ignores it. A caller that wants the data has to read `result.entry` — and by then the log line
 * exists.
 */
export function readSensitive(input: {
  actor: AdminActor;
  record: SensitiveRecord;
  subjectUid: string;
  purposeRef: string;
  ledger: readonly AuditEntry[];
  now: number;
  action?: Extract<AuditAction, "READ_SENSITIVE_RECORD" | "EXPORT_RECORD">;
  /**
   * How many records this read disclosed. Defaults to 1 because `readSensitive` takes a single
   * `subjectUid`: the common case here is one person's record, and a caller reading a set (an export, a
   * queue) states the real number instead of inheriting a 1 that would misdescribe it.
   */
  resultCount?: number;
}): SensitiveReadResult {
  const decision = canAccessEvidence(input.actor, input.record, input.subjectUid, input.purposeRef);
  const base = {
    actorUid: input.actor.uid,
    action: input.action ?? "READ_SENSITIVE_RECORD",
    recordType: input.record,
    subjectUid: input.subjectUid,
    purposeRef: input.purposeRef?.trim() || "(none supplied)",
    resultCount: input.resultCount ?? 1,
    at: input.now,
  } as const;

  if (!decision.ok) {
    const ledger = appendAudit(input.ledger, { ...base, outcome: "DENIED", denialReason: decision.reason });
    return { ok: false, ledger, entry: ledger[ledger.length - 1], reason: decision.reason };
  }

  const ledger = appendAudit(input.ledger, { ...base, outcome: "GRANTED" });
  return { ok: true, ledger, entry: ledger[ledger.length - 1] };
}

/** What a compliance reviewer reads: every access to one person's data, or by one administrator. */
export function accessHistory(
  ledger: readonly AuditEntry[],
  filter: { subjectUid?: string; actorUid?: string; grantedOnly?: boolean },
): AuditEntry[] {
  return ledger.filter(
    (e) =>
      (filter.subjectUid === undefined || e.subjectUid === filter.subjectUid) &&
      (filter.actorUid === undefined || e.actorUid === filter.actorUid) &&
      (filter.grantedOnly !== true || e.outcome === "GRANTED"),
  );
}

/**
 * Denials by the same administrator inside a window.
 *
 * §8 asks for accountability, and a single denial is usually a mistake while twenty in an hour is a
 * different kind of event. Returns the count so a threshold can be applied by the caller rather than
 * hard-coded here.
 */
export function denialCount(
  ledger: readonly AuditEntry[],
  actorUid: string,
  windowStart: number,
  windowEnd: number,
): number {
  return ledger.filter(
    (e) => e.actorUid === actorUid && e.outcome === "DENIED" && e.at >= windowStart && e.at <= windowEnd,
  ).length;
}
