/**
 * GAP 5 correction round: the test double must be able to express a conflict.
 *
 * The review of the first fix found the fake buffered writes and applied them unconditionally, so two
 * transactions that both read and then wrote the same document both committed and the second silently
 * clobbered the first. That is the exact lost update the production compensation code was written to
 * prevent, which meant the bug passed the suite.
 *
 * These tests pin the double's semantics to Firestore's optimistic-concurrency contract:
 *
 *   - a transaction that reads a document and commits after another write to it is retried, not applied
 *   - `updateTime` changes on every write, including one that stores an identical value
 *   - a rejected transaction persists nothing
 *
 * LIMITATION, stated plainly: this is still a double. It models optimistic concurrency (read set plus
 * conflict-and-retry) but not transactions, isolation levels, latency, or multi-region behaviour. A
 * concurrency claim about the deployed system needs the Firestore emulator or a staging test; see
 * DECISIONS D-2026-11-24-17. What these tests support is the narrower claim that the code paths under
 * test never rely on behaviour the real database does not have.
 */
import test from "node:test";
import assert from "node:assert/strict";

import { FakeFirestore } from "./support/fakeFirestore.mjs";

test("two overlapping transactions both commit their increments", async () => {
  const fake = new FakeFirestore({ counters: { c: { n: 1 } } });
  const ref = fake.collection("counters").doc("c");

  const bump = () =>
    fake.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      // A real transaction holds its read until commit; this yields so the other transaction interleaves.
      await new Promise((resolve) => setTimeout(resolve, 5));
      tx.set(ref, { n: snap.get("n") + 1 });
    });

  await Promise.all([bump(), bump()]);
  assert.equal(fake.rows("counters").get("c").n, 3, "neither increment is lost");
});

test("a transaction whose read set changed is retried against fresh data", async () => {
  const fake = new FakeFirestore({ counters: { c: { n: 0 } } });
  const ref = fake.collection("counters").doc("c");
  let attempts = 0;

  await fake.runTransaction(async (tx) => {
    attempts += 1;
    const snap = await tx.get(ref);
    if (attempts === 1) {
      // Overtake this transaction while it is in flight.
      await fake.collection("counters").doc("c").update({ n: 10 });
    }
    tx.set(ref, { n: snap.get("n") + 1 });
  });

  assert.equal(attempts, 2, "the conflicting attempt was re-run, not silently committed");
  assert.equal(fake.rows("counters").get("c").n, 11, "the retry read the value the other writer left");
});

test("updateTime changes on every write, even one storing the same value", async () => {
  // This is why compare-and-swap uses the version token rather than the field values: two admins both
  // suspending a worker write identical data, so only the token can tell the writes apart.
  const fake = new FakeFirestore({ providers: { p: { isActivated: true } } });
  const ref = fake.collection("providers").doc("p");

  const before = (await ref.get()).updateTime.toMillis();
  await ref.update({ isActivated: true });
  const afterSameValue = (await ref.get()).updateTime.toMillis();
  await ref.update({ isActivated: false });
  const afterChanged = (await ref.get()).updateTime.toMillis();

  assert.notEqual(afterSameValue, before, "a same-value write still moves the version");
  assert.notEqual(afterChanged, afterSameValue);
  assert.equal((await ref.get()).updateTime.isEqual({ toMillis: () => afterChanged }), true);
});

test("a rejected transaction persists none of its writes", async () => {
  const fake = new FakeFirestore({});
  await assert.rejects(
    fake.runTransaction(async (tx) => {
      tx.set(fake.collection("audit").doc("a1"), { written: true });
      throw new Error("the audit write failed");
    }),
    /audit write failed/
  );
  assert.equal(fake.rows("audit").size, 0, "nothing from a rejected transaction is committed");
});

test("a transaction gives up after repeated contention instead of looping forever", async () => {
  const fake = new FakeFirestore({ counters: { c: { n: 0 } } });
  const ref = fake.collection("counters").doc("c");
  let attempts = 0;

  await assert.rejects(
    fake.runTransaction(async (tx) => {
      attempts += 1;
      await tx.get(ref);
      // Every attempt is overtaken, so every commit conflicts.
      await fake.collection("counters").doc("c").update({ n: attempts });
      tx.set(ref, { n: -1 });
    }, 3),
    /contention/i
  );
  assert.equal(attempts, 3, "it retried up to the limit and then failed like the SDK does");
  assert.notEqual(fake.rows("counters").get("c").n, -1, "the contended write never landed");
});
