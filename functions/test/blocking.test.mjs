import test from "node:test";
import assert from "node:assert/strict";

import {
  BLOCK_REASONS,
  MAX_BLOCK_NOTE_LENGTH,
  blockIdFor,
  createBlock,
  isBlockedBetween,
  blockedCounterparties,
  revealsBlockToBlockedPerson,
} from "../lib/blocking.js";
import { filterEligible } from "../lib/matching/eligibility.js";

const NOW = 1_800_000_000_000;
const base = { uid: "alice", blockedUid: "bob", reason: "harassment", now: NOW };

test("a block records who, whom, why and when", () => {
  const block = createBlock(base);
  assert.deepEqual(block, {
    blockerUid: "alice",
    blockedUid: "bob",
    reason: "harassment",
    createdAt: NOW,
  });
});

test("a person cannot block themselves", () => {
  // Accepting it would write a record that makes someone invisible to their own jobs: it reads as a bug,
  // and it is impossible to explain to the person it happened to.
  assert.throws(() => createBlock({ ...base, blockedUid: "alice" }), /cannot block themselves/);
});

test("an unknown reason is refused, and every allowed reason is accepted", () => {
  assert.throws(() => createBlock({ ...base, reason: "because" }), /unknown block reason/);
  for (const reason of BLOCK_REASONS) {
    assert.equal(createBlock({ ...base, reason }).reason, reason);
  }
});

test("an empty note is absent rather than empty text", () => {
  // "" in a safety record reads as "a note was written and then erased", which is a different claim
  // from "no note was given".
  assert.equal("note" in createBlock({ ...base, note: "   " }), false);
  assert.equal(createBlock({ ...base, note: " left me alone please " }).note, "left me alone please");
});

test("a note longer than the limit is refused", () => {
  assert.throws(() => createBlock({ ...base, note: "x".repeat(MAX_BLOCK_NOTE_LENGTH + 1) }), /may not exceed/);
});

test("a non-text note is refused rather than coerced", () => {
  assert.throws(() => createBlock({ ...base, note: { a: 1 } }), /must be text/);
});

// ------------------------------------------------------------------------------------------------
// The rule that makes a block worth anything: directional input, MUTUAL effect.
// ------------------------------------------------------------------------------------------------

test("either party blocking the other blocks contact in BOTH directions", () => {
  const aliceBlocksBob = [{ blockerUid: "alice", blockedUid: "bob" }];
  assert.equal(isBlockedBetween("alice", "bob", aliceBlocksBob), true, "the blocker must not contact the blocked");
  assert.equal(isBlockedBetween("bob", "alice", aliceBlocksBob), true, "the blocked must not reach the blocker either");

  const bobBlocksAlice = [{ blockerUid: "bob", blockedUid: "alice" }];
  assert.equal(isBlockedBetween("alice", "bob", bobBlocksAlice), true);
  assert.equal(isBlockedBetween("bob", "alice", bobBlocksAlice), true);
});

test("a block between two OTHER people does not affect this pair", () => {
  const unrelated = [{ blockerUid: "carol", blockedUid: "dave" }];
  assert.equal(isBlockedBetween("alice", "bob", unrelated), false);
});

test("no blocks, no self-pairing and empty ids are not blocks", () => {
  assert.equal(isBlockedBetween("alice", "bob", []), false);
  assert.equal(isBlockedBetween("alice", "alice", [{ blockerUid: "alice", blockedUid: "alice" }]), false);
  assert.equal(isBlockedBetween("", "bob", [{ blockerUid: "", blockedUid: "bob" }]), false);
});

test("a person's counterparty set collects BOTH who they blocked and who blocked them", () => {
  // This is the set dispatch must exclude for a job poster. Both directions matter: someone who blocked
  // the poster is just as unavailable as someone the poster blocked, and the poster cannot read the
  // other person's records, so their own block list is the only place it can come from.
  const blocks = [
    { blockerUid: "alice", blockedUid: "bob" },
    { blockerUid: "carol", blockedUid: "alice" },
    { blockerUid: "carol", blockedUid: "dave" }, // unrelated to alice
  ];
  assert.deepEqual([...blockedCounterparties("alice", blocks)].sort(), ["bob", "carol"]);
});

test("a block is never revealed to the person who was blocked", () => {
  // A notification saying "you are blocked" IS contact, and it tells a harasser which account to route
  // around next. Expressed as a function so the temptation has somewhere to be refused.
  assert.equal(revealsBlockToBlockedPerson(), false);
});

// ------------------------------------------------------------------------------------------------
// GAP-007 integration: the block has to actually stop the platform from contacting someone.
// ------------------------------------------------------------------------------------------------

test("GAP-007: an excluded-by-block candidate is dropped at eligibility, with a reason", () => {
  // The pure rule is worthless if no path consults it. This drives the real eligibility filter.
  const candidate = {
    uid: "bob",
    category: "Electrical",
    skillsCsv: "electrical",
    isActivated: true,
    kycStatus: "APPROVED",
    isAvailable: true,
    busy: false,
    latitude: 0.3476,
    longitude: 32.5825,
    lastLocationAt: NOW - 1_000,
  };
  const job = { category: "Electrical", skill: "electrical", centre: { lat: 0.3476, lng: 32.5825 } };
  const context = { now: NOW, radiusKm: 10 };

  const withoutBlock = filterEligible([candidate], job, context);
  assert.deepEqual(withoutBlock.eligible.map((c) => c.uid), ["bob"], "control: eligible when not blocked");

  const withBlock = filterEligible([candidate], job, { ...context, blockedUids: ["bob"] });
  assert.deepEqual(withBlock.eligible, [], "a blocked candidate was still eligible");
  assert.equal(withBlock.excluded.length, 1);
  assert.equal(withBlock.excluded[0].reason, "BLOCKED", "the exclusion must say BLOCKED, not disappear silently");
});

// ------------------------------------------------------------------------------------------------
// The document id. Uids are OPAQUE, and the first version of this assumed otherwise.
// ------------------------------------------------------------------------------------------------

test("GAP-007: two different pairs whose uids contain underscores cannot collide", () => {
  // `${blocker}_${blocked}` is injective only if uids never contain "_", which is not a guarantee the
  // platform can make. "a_b" blocking "c" and "a" blocking "b_c" both render as "a_b_c": the second
  // write silently overwrites the first block, and for a safety record that is the worst failure
  // available -- the block exists and protects the wrong person.
  const pairOne = blockIdFor("a_b", "c");
  const pairTwo = blockIdFor("a", "b_c");
  assert.notEqual(pairOne, pairTwo, "two distinct pairs produced the same document id");
});

test("GAP-007: the id is stable, opaque, and refuses a missing uid", () => {
  // Stable, so `unblockUser` finds the record `blockUser` wrote without reading a query.
  assert.equal(blockIdFor("alice", "bob"), blockIdFor("alice", "bob"));
  // Directional: alice blocking bob is a different record from bob blocking alice, which is what lets
  // unblocking remove only the caller's own block.
  assert.notEqual(blockIdFor("alice", "bob"), blockIdFor("bob", "alice"));
  // Opaque: no uid is recoverable from the id, and it carries no delimiter to parse.
  assert.match(blockIdFor("alice", "bob"), /^[0-9a-f]{32}$/);
  assert.throws(() => blockIdFor("", "bob"), /both uids/);
});
