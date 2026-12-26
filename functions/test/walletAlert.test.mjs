import test from "node:test";
import assert from "node:assert/strict";

const { balanceAlertDecision, balanceAlertId } = await import("../lib/messaging/service.js");

test("an unreadable balance never pages anyone", () => {
  // A provider status endpoint being down is not the same emergency as an empty wallet. Conflating them
  // is how a pager gets ignored on the night it matters.
  for (const prev of [undefined, "ok", "low", "critical", "unknown"]) {
    assert.deepEqual(balanceAlertDecision("unknown", prev, 0), { alert: false });
  }
});

test("a healthy wallet that was already healthy says nothing", () => {
  assert.deepEqual(balanceAlertDecision("ok", undefined, 900), { alert: false });
  assert.deepEqual(balanceAlertDecision("ok", "ok", 900), { alert: false });
});

test("crossing into low alerts once, not on every run", () => {
  const first = balanceAlertDecision("low", "ok", 60);
  assert.equal(first.alert, true);
  assert.equal(first.severity, "warning");
  assert.match(first.body, /60 messages/);

  // The next run sees the same low wallet. Repeating the alert would train the reader to filter it.
  assert.deepEqual(balanceAlertDecision("low", "low", 60), { alert: false });
});

test("critical outranks low and is not suppressed by it", () => {
  const decision = balanceAlertDecision("critical", "low", 4);
  assert.equal(decision.alert, true);
  assert.equal(decision.severity, "critical");
  assert.match(decision.title, /critical/i);
});

test("recovery is reported, because whoever topped up wants to stop worrying", () => {
  const recovered = balanceAlertDecision("ok", "critical", 1200);
  assert.equal(recovered.alert, true);
  assert.match(recovered.title, /recovered/i);
});

test("an ack-worthy alert is keyed per day and level so a crash cannot duplicate it", () => {
  const noon = Date.UTC(2026, 10, 24, 12, 0, 0);
  const evening = Date.UTC(2026, 10, 24, 21, 0, 0);
  assert.equal(balanceAlertId("critical", noon), "2026-11-24_critical");
  assert.equal(balanceAlertId("critical", noon), balanceAlertId("critical", evening), "same day, same key");
  assert.notEqual(balanceAlertId("critical", noon), balanceAlertId("low", noon), "levels differ");
  assert.notEqual(
    balanceAlertId("critical", noon),
    balanceAlertId("critical", noon + 86400000),
    "a new day is a new alert"
  );
});
