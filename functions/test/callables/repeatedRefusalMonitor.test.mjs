/**
 * GAP-006 §3.4: the scheduled repeated-refusal monitor, driven through the real compiled function.
 *
 * The pure rule is exhaustively tested in `capabilityRefusal.test.mjs`. What is tested HERE is everything
 * that only exists once the function is assembled, and every one of these is a way a monitor fails:
 *
 *   - it cannot see the data it is meant to watch (a field name drifting away from the writer's);
 *   - it double-pages for one incident (an id without a bucket);
 *   - it fails SILENTLY (a read error that looks like a quiet night);
 *   - it fails OPEN (an error swallowed so a burst is never reported);
 *   - it reports more than it needs to (a raw counter id, an internal path, a token).
 *
 * None of these can be caught by the pure tests, and all of them are the difference between a monitor and
 * the appearance of one.
 */
import test from "node:test";
import assert from "node:assert/strict";

import { FakeFirestore, loadBackendWithFakeFirestore } from "../support/fakeFirestore.mjs";

/** The same bucket derivation the writer uses, so the fixture cannot drift from production. */
const { refusalHourBucket } = await import("../../lib/capabilityRefusal.js");
const NOW = Date.now();
const CURRENT = refusalHourBucket(NOW);
const PREVIOUS = CURRENT - 1;

/** A counter row exactly as `recordCapabilityRefusal` writes it. */
const counterRow = (actorUid, capability, hourBucket, count) => ({
  actorUid,
  capability,
  hourBucket,
  count,
  lastAt: NOW - 1000,
  operations: ["test.op"],
  entriesThisHour: 0,
  suppressed: 0,
});

/** Bucket the seed rows so the fake's `where("hourBucket", "==", n)` finds them, as the real one does. */
function seeded(rows) {
  const seed = {};
  for (const [i, row] of rows.entries()) {
    seed[`row_${i}`] = row;
  }
  return { capability_refusal_counts: seed };
}

function rowsAfter(fake) {
  return [...fake.rows("sms_admin_alerts").entries()];
}

test("a burst above the threshold writes one page, naming the actor and capabilities", async () => {
  const fake = new FakeFirestore(
    seeded([
      counterRow("admin_1", "payment.refund", CURRENT, 3),
      counterRow("admin_1", "role.assign", CURRENT, 3),
    ])
  );
  const { lib } = await loadBackendWithFakeFirestore(fake);
  await lib.alertRepeatedRefusals.run({});

  const alerts = rowsAfter(fake);
  assert.equal(alerts.length, 1, "one incident, one page");
  const [id, alert] = alerts[0];
  assert.match(id, /^repeated_refusal_admin_1_/);
  assert.equal(alert.kind, "REPEATED_REFUSAL");
  assert.equal(alert.severity, "warning");
  assert.equal(alert.findingCount, 6);
  assert.equal(alert.actorUid, "admin_1");
  assert.match(alert.body, /payment\.refund/);
  assert.match(alert.body, /role\.assign/);
  // Acknowledged-ness is set, so an operator can clear it without a separate write shape.
  assert.equal(alert.acknowledgedAt, null);
});

test("a quiet window writes NO page", async () => {
  const fake = new FakeFirestore(seeded([counterRow("admin_1", "payment.refund", CURRENT, 2)]));
  const { lib } = await loadBackendWithFakeFirestore(fake);
  await lib.alertRepeatedRefusals.run({});
  assert.equal(rowsAfter(fake).length, 0);
});

test("re-running inside the same window updates the page instead of writing a second one", async () => {
  // The deterministic id is what stops a 15-minute schedule paging four times an hour for one burst.
  const rows = [
    counterRow("admin_1", "payment.refund", CURRENT, 5),
    counterRow("admin_1", "payment.refund", PREVIOUS, 2),
  ];
  const fake = new FakeFirestore(seeded(rows));
  const { lib } = await loadBackendWithFakeFirestore(fake);
  await lib.alertRepeatedRefusals.run({});
  await lib.alertRepeatedRefusals.run({});
  const alerts = rowsAfter(fake);
  assert.equal(alerts.length, 1, "the second run must not duplicate the page");
  assert.equal(alerts[0][1].findingCount, 7, "and it reports the current total");
});

test("rows outside the two-bucket window are not read", async () => {
  const fake = new FakeFirestore(
    seeded([
      counterRow("admin_1", "payment.refund", CURRENT, 1),
      counterRow("admin_1", "payment.refund", CURRENT - 5, 99),
    ])
  );
  const { lib } = await loadBackendWithFakeFirestore(fake);
  await lib.alertRepeatedRefusals.run({});
  assert.equal(rowsAfter(fake).length, 0, "the stale bucket's 99 denials belong to a different window");
});

test("malformed counter rows are skipped, not treated as a burst", async () => {
  const fake = new FakeFirestore(
    seeded([
      { actorUid: "admin_1", capability: "payment.refund", hourBucket: CURRENT, count: Number.NaN },
      { actorUid: "", capability: "payment.refund", hourBucket: CURRENT, count: 50 },
      { capability: "payment.refund", hourBucket: CURRENT, count: 50 },
      { actorUid: "admin_1", hourBucket: CURRENT, count: 50 },
    ])
  );
  const { lib } = await loadBackendWithFakeFirestore(fake);
  await lib.alertRepeatedRefusals.run({});
  assert.equal(rowsAfter(fake).length, 0);
});

test("a read failure alerts that the monitor is not running", async () => {
  // The failure this guards: the sweep throws, Cloud Scheduler retries, and nobody learns that bursts are
  // going unreported. A monitor that cannot read MUST say so -- "no alerts" is otherwise indistinguishable
  // from "nothing happened".
  const fake = new FakeFirestore(seeded([]));
  const { lib } = await loadBackendWithFakeFirestore(fake);
  const realCollection = fake.collection.bind(fake);
  fake.collection = (path) => {
    if (path === "capability_refusal_counts") {
      throw new Error("firestore unavailable");
    }
    return realCollection(path);
  };

  await lib.alertRepeatedRefusals.run({});
  const alerts = rowsAfter(fake);
  assert.equal(alerts.length, 1);
  const [id, alert] = alerts[0];
  assert.match(id, /^refusal_sweep_failed_/);
  assert.equal(alert.kind, "REFUSAL_SWEEP_FAILED");
  assert.match(alert.body, /would go unnoticed|not running/i);
});

test("the alert names no token, no claim and no internal path", async () => {
  // A page is read by a human on a phone. It must not carry anything a person should not see, and it must
  // not become a second place where a capability matrix can be inferred from an error shape.
  const fake = new FakeFirestore(seeded([counterRow("admin_1", "kyc.document.read", CURRENT, 9)]));
  const { lib } = await loadBackendWithFakeFirestore(fake);
  await lib.alertRepeatedRefusals.run({});

  const [, alert] = rowsAfter(fake)[0];
  const serialised = JSON.stringify(alert);
  for (const forbidden of ["idToken", "refreshToken", "adminRoles", "capability_refusal_counts", "sensitive_access_ledger"]) {
    assert.ok(!serialised.includes(forbidden), `alert must not contain ${forbidden}`);
  }
});

test("the alert cannot be written to a client-readable collection", async () => {
  // `sms_admin_alerts` is `allow read, write: if false` in firestore.rules, which is why a page belongs
  // there and not in a collection the console reads. Pinned as a source fact so a later move is visible.
  const { readFileSync } = await import("node:fs");
  const rules = readFileSync(new URL("../../../firestore.rules", import.meta.url), "utf8");
  const start = rules.indexOf("match /sms_admin_alerts/");
  assert.ok(start > -1, "the rules must still mention the collection this monitor writes to");
  // Slice from the match opening to its own closing brace. Slicing at the FIRST `}` would cut inside the
  // wildcard `{alertId}` and match nothing -- which is how this assertion failed the first time.
  const block = rules.slice(start, start + 200);
  assert.match(block, /allow read, write: if false/, "sms_admin_alerts must stay server-only");
});

test("an empty collection is a quiet run, not an error", async () => {
  const fake = new FakeFirestore({});
  const { lib } = await loadBackendWithFakeFirestore(fake);
  await lib.alertRepeatedRefusals.run({});
  assert.equal(rowsAfter(fake).length, 0);
});

test("the monitor is published as a SCHEDULE, not a callable", async () => {
  // A scheduled function must not be reachable from a client, or anyone could invoke it and watch what it
  // reports. Asserted on the SOURCE, because that is where the trigger is declared: the compiled object's
  // shape is an implementation detail of firebase-functions, but `pubsub.schedule(...).onRun(...)` is the
  // fact that decides whether a client can call it.
  const { readFileSync } = await import("node:fs");
  const source = readFileSync(new URL("../../src/index.ts", import.meta.url), "utf8");
  const start = source.indexOf("export const alertRepeatedRefusals");
  assert.ok(start > -1, "the monitor must exist in the entry point");
  const declaration = source.slice(start, source.indexOf("\n", source.indexOf("onRun", start)));
  assert.match(declaration, /functions\.pubsub\.schedule\(/, "must be a scheduled function");
  assert.match(declaration, /onRun\(/, "must be a run handler, not an https.onCall");
  assert.ok(!declaration.includes("https.onCall"), "a callable version would be client-invocable");
});

/* ================================================================================================
 * The page is written to `sms_admin_alerts`. Is it READ by anyone, and does the right person see it?
 * ==============================================================================================*/

test("an operator's overview actually RETURNS the repeated-refusal alerts", async () => {
  // `check_alert_kinds` compares the kinds written against the kinds fetched, as a source fact. This goes
  // one step further and drives the real callable, because the source comparison cannot tell whether the
  // fetched kinds survive to the caller -- a filter, a projection or an early return would satisfy the
  // static check while an operator still saw nothing.
  //
  // The regression this exists for: `REPEATED_REFUSAL` and `REFUSAL_SWEEP_FAILED` were written and never
  // fetched at all. The monitor worked, the document was written, no screen showed it, and nothing failed.
  const fake = new FakeFirestore({
    sms_admin_alerts: {
      a1: { kind: "REPEATED_REFUSAL", severity: "warning", title: "9 refused actions", body: "x", createdAt: Date.now(), acknowledgedAt: null },
      a2: { kind: "REFUSAL_SWEEP_FAILED", severity: "warning", title: "not running", body: "y", createdAt: Date.now(), acknowledgedAt: null },
    },
  });
  const { lib } = await loadBackendWithFakeFirestore(fake);
  const nowSeconds = Math.floor(Date.now() / 1000);
  const operator = {
    auth: { uid: "auditor_1", token: { admin: true, firebase: { sign_in_second_factor: "phone" }, uid: "auditor_1", adminRoles: ["read_only_auditor"], auth_time: nowSeconds } },
  };

  const overview = await lib.getSmsMessagingOverview.run({}, operator);
  const alerts = overview.alerts ?? overview.recentAlerts ?? [];
  const kinds = alerts.map((a) => a.kind);

  assert.ok(kinds.includes("REPEATED_REFUSAL"), `the insider-signal page must reach an operator; got ${JSON.stringify(kinds)}`);
  assert.ok(kinds.includes("REFUSAL_SWEEP_FAILED"), "the monitor's own failure must reach an operator");
});

test("a non-administrator cannot read the alerts at all", async () => {
  // The other half. These pages name an administrator who was refused and the capabilities they tried, so
  // an ordinary session must not be able to enumerate them.
  const fake = new FakeFirestore({
    sms_admin_alerts: {
      a1: { kind: "REPEATED_REFUSAL", severity: "warning", title: "t", body: "b", createdAt: Date.now() },
    },
  });
  const { lib } = await loadBackendWithFakeFirestore(fake);
  const worker = { auth: { uid: "worker_1", token: { uid: "worker_1", auth_time: Math.floor(Date.now() / 1000) } } };
  await assert.rejects(
    lib.getSmsMessagingOverview.run({}, worker),
    (error) => error.code === "permission-denied",
    "an ordinary session must be refused the operator overview"
  );
});
