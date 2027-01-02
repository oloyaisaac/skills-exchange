/**
 * R15c regression: `getSafetyMetrics` must not silently under-report during an incident spike.
 *
 * The original defect is the one still visible at `f9b67a7^` and described at `src/index.ts:3677`:
 * both reads were `.limit(500)` with NO lower bound on time, and the 30-day window was applied in
 * memory afterwards. With more than 500 incidents inside the window the cap drops the OLDEST ones, so
 * `sosRaised` reports a number SMALLER than the truth and `sosUnacknowledged` / `sosDispatchFailed`
 * fall with it. A desk in the middle of an incident spike -- exactly when the numbers matter -- would
 * read them as improving.
 *
 * These tests drive the REAL compiled callable (`lib/index.js` -> `getSafetyMetrics`), so the thing
 * under test is the production query: `where("raisedAt", ">=", from).orderBy(...).limit(...)`, the
 * refusal at the row cap, and the arithmetic on what came back.
 *
 * Why not the emulator: it needs the firebase CLI plus a JVM and downloads a jar on first run, none of
 * which is available here. The same callable is exercised against the real Firestore emulator in CI by
 * `test/handlers.emulator.mjs`.
 */
import test from "node:test";
import assert from "node:assert/strict";

import { FakeFirestore, loadBackendWithFakeFirestore } from "../support/fakeFirestore.mjs";

const DAY = 24 * 60 * 60 * 1000;
const ADMIN = { auth: { uid: "admin_1", token: { admin: true, firebase: { sign_in_second_factor: "phone" } } } };

function incidentRow(raisedAt, { status = "OPEN", acknowledgedAt, dispatchStatus = "SENT" } = {}) {
  return {
    status,
    raisedAt,
    ...(acknowledgedAt === undefined ? {} : { acknowledgedAt }),
    dispatch: { status: dispatchStatus },
  };
}

/**
 * Seed `count` incidents spread across the window, all inside it, plus `unacked` of them never
 * acknowledged. Oldest first, so a read ordered `desc` and capped at 500 loses the OLDEST rows.
 */
function seedIncidents(fake, { count, now, windowDays = 30, unacked = 0 }) {
  const rows = {};
  const span = windowDays * DAY;
  for (let index = 0; index < count; index += 1) {
    // Spread evenly across the window, oldest first (index 0 is the oldest).
    const raisedAt = now - span + Math.floor((index * (span - 60_000)) / count) + 60_000;
    const isUnacked = index < unacked;
    rows[`sos_${String(index).padStart(5, "0")}`] = incidentRow(raisedAt, {
      status: isUnacked ? "OPEN" : "ACKNOWLEDGED",
      acknowledgedAt: isUnacked ? undefined : raisedAt + 60_000,
      dispatchStatus: "SENT",
    });
  }
  fake.seedCollection("sosIncidents", rows);
  return rows;
}

async function metrics(fake, data = { windowDays: 30 }) {
  const { lib } = await loadBackendWithFakeFirestore(fake);
  return lib.getSafetyMetrics.run(data, ADMIN);
}

test("the query is bounded by a server-side time window, not an in-memory filter over the newest rows", async () => {
  const now = Date.now();
  const fake = new FakeFirestore();
  seedIncidents(fake, { count: 12, now });

  const result = await metrics(fake);
  assert.equal(result.sosRaised, 12);

  const read = fake.reads.find((entry) => entry.collection === "sosIncidents");
  assert.ok(read, "getSafetyMetrics must read the sosIncidents collection");

  const rangeFilters = (read.filters ?? []).filter((filter) => filter.op === ">=" || filter.op === ">");
  assert.equal(
    rangeFilters.length,
    1,
    `the time window must be a server-side range filter; got ${JSON.stringify(read.filters ?? [])}`
  );
  assert.equal(rangeFilters[0].field, "raisedAt");
  assert.ok(
    rangeFilters[0].value > now - 31 * DAY && rangeFilters[0].value < now,
    "the range bound must be the start of the requested window"
  );
});

test("more than 500 incidents in the window are all counted, not the newest 500", async () => {
  // The exact shape of the original defect: 620 incidents inside the window. The old `.limit(500)`
  // with no time bound dropped the oldest 120, so sosRaised read 500.
  const now = Date.now();
  const fake = new FakeFirestore();
  seedIncidents(fake, { count: 620, now });

  const result = await metrics(fake);
  assert.equal(
    result.sosRaised,
    620,
    "sosRaised must count every incident in the window; 500 here IS the original bug"
  );
});

test("unacknowledged incidents outside a newest-N window are still reported", async () => {
  // The duty-of-care number is the one that goes quiet. Build 620 acknowledged incidents, then add 30
  // never-acknowledged ones that are STORED AHEAD OF THEM in insertion order while being the OLDEST in
  // the window. An unordered capped read takes the first N rows and therefore keeps the unacknowledged
  // ones and drops the acknowledged ones; a newest-N read would do the opposite. Either way, a read
  // that is capped below 650 rows loses one of the two groups, so the metric cannot come out right.
  const now = Date.now();
  const fake = new FakeFirestore();

  const unackedRows = {};
  for (let index = 0; index < 30; index += 1) {
    unackedRows[`sos_unacked_${String(index).padStart(3, "0")}`] = incidentRow(now - 29 * DAY + index * 1000, {
      status: "OPEN",
      dispatchStatus: "SENT",
    });
  }
  fake.seedCollection("sosIncidents", unackedRows);

  const acknowledged = {};
  for (let index = 0; index < 620; index += 1) {
    const raisedAt = now - 20 * DAY + index * 60_000;
    acknowledged[`sos_ack_${String(index).padStart(4, "0")}`] = incidentRow(raisedAt, {
      status: "ACKNOWLEDGED",
      acknowledgedAt: raisedAt + 60_000,
      dispatchStatus: "SENT",
    });
  }
  const rows = fake.rows("sosIncidents");
  for (const [id, value] of Object.entries(acknowledged)) rows.set(id, value);

  const result = await metrics(fake);
  assert.equal(result.sosRaised, 650, "every incident in the window counts, whatever its position");
  assert.equal(result.sosUnacknowledged, 30, "30 incidents were never acknowledged");
  assert.ok(
    result.oldestUnacknowledgedSeconds !== null && result.oldestUnacknowledgedSeconds > 25 * 24 * 60 * 60,
    "the oldest unacknowledged incident is near the start of the window and must still be visible"
  );
});

test("incidents outside the requested window are excluded by the server, not by a client-side filter", async () => {
  const now = Date.now();
  const fake = new FakeFirestore();
  const inside = seedIncidents(fake, { count: 10, now });
  // 5 incidents older than 30 days must not appear in a 30-day window.
  const stale = {};
  for (let index = 0; index < 5; index += 1) {
    stale[`sos_stale_${index}`] = incidentRow(now - 40 * DAY - index * 1000, { status: "OPEN", dispatchStatus: "FAILED" });
  }
  fake.seedCollection("sosIncidents", { ...inside, ...stale });

  const thirty = await metrics(fake, { windowDays: 30 });
  assert.equal(thirty.sosRaised, 10, "the 5 out-of-window incidents must not be counted");
  assert.equal(thirty.sosDispatchFailed, 0, "their FAILED dispatch must not be counted either");

  const sixty = await metrics(fake, { windowDays: 60 });
  assert.equal(sixty.sosRaised, 15, "widening the window brings them back");
  assert.equal(sixty.sosDispatchFailed, 5);
});

test("exceeding the row cap is refused rather than answered from a partial read", async () => {
  // 5001 incidents inside a one-year window exceeds SAFETY_METRICS_ROW_CAP (5000).
  const now = Date.now();
  const fake = new FakeFirestore();
  seedIncidents(fake, { count: 5001, now, windowDays: 365 });

  await assert.rejects(
    () => metrics(fake, { windowDays: 365 }),
    (error) => {
      assert.equal(error.code, "failed-precondition");
      assert.match(error.message, /5000 safety records/);
      assert.match(error.message, /refusing to report figures computed from a partial read/);
      return true;
    },
    "an incomplete safety picture must be refused, never reported as complete"
  );
});

test("a bad windowDays falls back to 30 days rather than reading everything or nothing", async () => {
  const now = Date.now();
  const fake = new FakeFirestore();

  for (const windowDays of [0, -5, 100000, "abc", null]) {
    fake.seedCollection("sosIncidents", {});
    seedIncidents(fake, { count: 3, now });
    const result = await metrics(fake, { windowDays });
    assert.equal(result.windowDays, 30, `windowDays ${JSON.stringify(windowDays)} should fall back to 30`);
    assert.equal(result.sosRaised, 3);
  }
});

test("a non-admin caller is refused before any read happens", async () => {
  const fake = new FakeFirestore();
  fake.seedCollection("sosIncidents", {});
  const { lib } = await loadBackendWithFakeFirestore(fake);

  await assert.rejects(
    () => lib.getSafetyMetrics.run({ windowDays: 30 }, { auth: { uid: "someone", token: {} } }),
    (error) => {
      assert.equal(error.code, "permission-denied");
      return true;
    }
  );
  assert.deepEqual(
    fake.reads.filter((read) => read.collection === "sosIncidents"),
    [],
    "authorization must fail closed before the collection is read"
  );
});
