import { createHash } from "node:crypto";

// GAP-007: blocking a person.
//
// The matrix carried this as "NOT IMPLEMENTED -- zero code". Blocking is the one safety control a user
// can exercise without asking an operator, and without it the only remedy for harassment on the platform
// is to stop using it: a blocked person can still be matched to your job, accept your request, and reach
// you by SMS. Every other remedy (`user.suspend`, `incident.investigate`) needs an admin and a case.
//
// The design decision that matters: a block is DIRECTIONAL in effect but MUTUAL in consequence. Either
// party blocking the other prevents contact in BOTH directions between them. A one-way block that only
// hid one side would let the blocked person keep contacting the blocker, which is the situation the
// feature exists to stop.
//
// Blocking is also not symmetric in what it reveals. `blockedBy` is the blocker's record and is never
// exposed to the person they blocked -- telling someone "you have been blocked" is itself contact, and
// hands a harasser a signal to route around.

/** Why a person was blocked. Recorded for the safety team, never shown to the blocked person. */
export const BLOCK_REASONS = [
  "harassment",
  "safety",
  "spam",
  "personal",
] as const;
export type BlockReason = (typeof BLOCK_REASONS)[number];

/** The longest a free-text note may be. Enough to be useful, short enough not to be a message channel. */
export const MAX_BLOCK_NOTE_LENGTH = 500;

export interface BlockRecord {
  /** The person doing the blocking. */
  blockerUid: string;
  /** The person being blocked. */
  blockedUid: string;
  reason: BlockReason;
  /** Free text for the safety team. Optional, because requiring it would make a frightened person explain. */
  note?: string;
  createdAt: number;
}

export interface BlockInput {
  uid: string;
  blockedUid: string;
  reason: string;
  note?: string;
  now: number;
}

/**
 * Validate and build a block. Refuses the shapes a safety control must not accept.
 *
 * `now` is injected rather than read so the record is reproducible in a test; a block whose timestamp
 * comes from the clock inside the function cannot be asserted on.
 */
export function createBlock(input: BlockInput): BlockRecord {
  const uid = typeof input.uid === "string" ? input.uid.trim() : "";
  const blockedUid = typeof input.blockedUid === "string" ? input.blockedUid.trim() : "";

  if (!uid) throw new Error("a block needs the person doing the blocking");
  if (!blockedUid) throw new Error("a block needs the person being blocked");
  // Blocking yourself is not a safety action. Accepting it would write a record that makes the person
  // invisible to their own jobs, which reads as a bug rather than a block and is hard to explain later.
  if (uid === blockedUid) throw new Error("a person cannot block themselves");

  if (!(BLOCK_REASONS as readonly string[]).includes(input.reason)) {
    throw new Error(`unknown block reason: ${String(input.reason)}`);
  }

  if (input.note !== undefined && input.note !== null && typeof input.note !== "string") {
    throw new Error("a block note must be text");
  }
  const note = typeof input.note === "string" ? input.note.trim() : "";
  if (note.length > MAX_BLOCK_NOTE_LENGTH) {
    throw new Error(`a block note may not exceed ${MAX_BLOCK_NOTE_LENGTH} characters`);
  }

  if (!Number.isFinite(input.now)) throw new Error("a block needs a timestamp");

  return {
    blockerUid: uid,
    blockedUid,
    reason: input.reason as BlockReason,
    // Absent rather than "" -- an empty string in a safety record reads as "a note was written and then
    // erased", which is a different claim from "no note was given".
    ...(note ? { note } : {}),
    createdAt: input.now,
  };
}

/**
 * Whether contact between two people is blocked, given the blocks EITHER of them has made.
 *
 * Directional input, mutual effect. This is the function every contact path asks: dispatch, quotes,
 * chat, and calls. Keeping the rule in one place is what stops one path from honouring a block while
 * another quietly ignores it -- the failure mode that makes a block feel like it did not work.
 */
export function isBlockedBetween(
  a: string,
  b: string,
  blocks: readonly { blockerUid: string; blockedUid: string }[],
): boolean {
  if (!a || !b || a === b) return false;
  return blocks.some(
    (block) =>
      (block.blockerUid === a && block.blockedUid === b) || (block.blockerUid === b && block.blockedUid === a),
  );
}

/**
 * Everyone either person has blocked, as one set.
 *
 * For a job poster this is the set dispatch must exclude. It is computed from the poster's own blocks
 * because a candidate's blocks are not readable by the poster -- and they do not need to be: the rule is
 * mutual, so the poster's own list is enough once the candidate side is enforced on quote.
 */
export function blockedCounterparties(
  uid: string,
  blocks: readonly { blockerUid: string; blockedUid: string }[],
): Set<string> {
  const out = new Set<string>();
  for (const block of blocks) {
    if (block.blockerUid === uid && block.blockedUid !== uid) out.add(block.blockedUid);
    else if (block.blockedUid === uid && block.blockerUid !== uid) out.add(block.blockerUid);
  }
  return out;
}

/**
 * Whether `viewerUid` may see that `blockerUid` blocked them. Always false.
 *
 * Expressed as a function rather than left implicit because the temptation to "be transparent" about a
 * block is exactly what turns it into a way to reach someone: a notification that says "you are blocked"
 * is contact, and it tells a harasser which account to work around next.
 */
export function revealsBlockToBlockedPerson(): boolean {
  return false;
}

/**
 * The document id for a block: a hash of both uids, not `{blocker}_{blocked}`.
 *
 * GAP-007 review: the first version used `${blockerUid}_${blockedUid}`, and uids are opaque strings that
 * MAY contain an underscore. Two different pairs then produce the same id -- `a_b` blocking `c` and `a`
 * blocking `b_c` both give `a_b_c` -- so the second write silently overwrites the first block, and the
 * rule that reads `blockerUid` would then deny the real blocker access to a record they own. It is even
 * possible for a block to be written to the id of a DIFFERENT pair, which for a safety record is the
 * worst failure available: the block exists, and protects the wrong person.
 *
 * A hash makes the mapping injective in practice without assuming anything about uid characters. It is
 * deliberately not reversible: nothing needs to recover the uids from the id, because both are stored as
 * fields, and the fields are what every reader and rule uses.
 *
 * Not cryptographic security -- it is a uniqueness measure over two 28-character ids. SHA-256 truncated to
 * 32 hex characters is far past the birthday bound for any realistic number of blocks.
 */
export function blockIdFor(blockerUid: string, blockedUid: string): string {
  if (!blockerUid || !blockedUid) throw new Error("a block id needs both uids");
  // `\u0000` cannot appear in a uid, so the concatenation is unambiguous before hashing.
  return createHash("sha256").update(`${blockerUid}\u0000${blockedUid}`).digest("hex").slice(0, 32);
}
