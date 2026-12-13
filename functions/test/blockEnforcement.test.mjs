import test from "node:test";
import assert from "node:assert/strict";

const { quoteContactIsBlocked } = await import("../lib/blockEnforcement.js");

const WORKER = "worker_1";
const POSTER = "poster_1";
const OTHER = "someone_else";
const base = { workerUid: WORKER, posterUid: POSTER };

test("GAP-007: a worker who blocked the poster cannot quote -- the missing direction", () => {
  // This is the case the old code could not catch: the dispatch port filtered to
  // blockerUid == posterUid, so a WORKER's block had no effect anywhere.
  const check = quoteContactIsBlocked({
    ...base,
    blocks: [{ blockerUid: WORKER, blockedUid: POSTER }],
  });
  assert.equal(check.blocked, true);
  assert.equal(check.reason, "WORKER_BLOCKED_POSTER");
});

test("GAP-007: a poster who blocked the worker is honoured on the quote path too", () => {
  // Dispatch already excluded this worker, but their quote was still accepted.
  const check = quoteContactIsBlocked({
    ...base,
    blocks: [{ blockerUid: POSTER, blockedUid: WORKER }],
  });
  assert.equal(check.blocked, true);
  assert.equal(check.reason, "POSTER_BLOCKED_WORKER");
});

test("GAP-007: an unrelated block does not block this pair", () => {
  const check = quoteContactIsBlocked({
    ...base,
    blocks: [
      { blockerUid: WORKER, blockedUid: OTHER },
      { blockerUid: OTHER, blockedUid: POSTER },
    ],
  });
  assert.equal(check.blocked, false, "a block naming a third party must not affect this pair");
});

test("GAP-007: no blocks at all is not blocked", () => {
  assert.equal(quoteContactIsBlocked({ ...base, blocks: [] }).blocked, false);
});

test("GAP-007: an incomplete pair is never blocked, and never throws", () => {
  // A trigger can fire on a partial write; a missing uid must not become "blocked" or a crash.
  for (const input of [
    { workerUid: "", posterUid: POSTER, blocks: [{ blockerUid: "", blockedUid: POSTER }] },
    { workerUid: WORKER, posterUid: "", blocks: [{ blockerUid: WORKER, blockedUid: "" }] },
  ]) {
    assert.equal(quoteContactIsBlocked(input).blocked, false, JSON.stringify(input));
  }
});

test("GAP-007: a self-block is not a block between two people", () => {
  // `isBlockedBetween` returns false for a === b; asserted here so a change there cannot silently
  // start deleting a person's own quotes.
  assert.equal(
    quoteContactIsBlocked({
      workerUid: WORKER,
      posterUid: WORKER,
      blocks: [{ blockerUid: WORKER, blockedUid: WORKER }],
    }).blocked,
    false
  );
});

test("GAP-007: the decision is mutual whichever side is listed first", () => {
  const forward = quoteContactIsBlocked({ ...base, blocks: [{ blockerUid: WORKER, blockedUid: POSTER }] });
  const backward = quoteContactIsBlocked({ ...base, blocks: [{ blockerUid: POSTER, blockedUid: WORKER }] });
  assert.equal(forward.blocked, backward.blocked, "the blocking decision must not depend on who placed it");
});
