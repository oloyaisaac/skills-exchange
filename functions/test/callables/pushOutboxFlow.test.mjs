// FULL-028: source contract for the durable push outbox wiring. The behaviour itself is tested
// against the real module in `test/pushOutbox.test.mjs`; this file only pins that the compiled entry
// point still records a non-accepted push and still runs a bounded sweep.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("FULL-028: sendUserPush records the outcome and the sweep retries it (source contract)", () => {
  const source = readFileSync(new URL("../../lib/index.js", import.meta.url), "utf8");
  // The business call sites still call one function; that function must persist a non-acceptance.
  assert.match(source, /const outcome = await deliverPushToDevices\(userId, envelope\)/);
  assert.match(source, /recordPushAttempt\)\(db, \{ uid: userId, title, body, data, outcome, now \}\)/);
  // ...and a scheduled sweep must exist and delegate to the module that owns the decision.
  assert.match(source, /pubsub\.schedule\("every 5 minutes"\)/);
  assert.match(source, /sweepPushOutbox\)\(db, async \(record\) =>/);
  // The recipient is still re-resolved from registered devices at send time, never trusted from a record.
  assert.match(source, /privatePushEnvelope\)\(\{\s*uid: record\.uid,[\s\S]*?now: Date\.now\(\),/);
  assert.ok(!source.includes("pushOutboxId"), "the id derivation stays inside pushOutbox.ts");
});
