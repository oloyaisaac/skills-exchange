import test from "node:test";
import assert from "node:assert/strict";
import { restartClosedIncapacityQuery, runIncapacityTransaction } from "../lib/incapacityTransaction.js";
const closed = () => Object.assign(new Error("3 INVALID_ARGUMENT: Transaction is invalid or closed."), { code: 3 });
test("incapacity: identified closed query restarts the entire transaction and rechecks current state", async () => {
  let calls = 0;const checks = [];
  const result = await runIncapacityTransaction(async () => {
    checks.push(++calls);if (calls < 3) restartClosedIncapacityQuery(closed());return "committed once";
  });
  assert.equal(result, "committed once");assert.deepEqual(checks, [1, 2, 3]);
});
test("incapacity: repeated read failure is bounded and preserves the original error", async () => {
  const error = closed();let calls = 0;
  await assert.rejects(runIncapacityTransaction(async () => { calls++;restartClosedIncapacityQuery(error); }), e => e === error);
  assert.equal(calls, 3);
});
test("incapacity: unmarked commit failures and ambiguous timeouts are never retried", async () => {
  for (const error of [closed(), Object.assign(Error("timeout"), { code: 4 }), Error("commit failed"), Object.assign(Error("already filed"), { code: "already-exists" })]) {
    let calls = 0;
    await assert.rejects(runIncapacityTransaction(async () => { calls++;throw error; }), e => e === error);
    assert.equal(calls, 1);
  }
});
test("incapacity: only the exact invalid/closed query signature is restartable", async () => {
  for (const error of [null, undefined, {}, { code: "3", message: "Transaction is invalid or closed." },
    { code: 3, message: "Invalid query" }, { code: 14, message: "Transaction is invalid or closed." },
    { code: 3, message: "Transaction is invalid or closed. Other error" }]) {
    let calls = 0;
    await assert.rejects(runIncapacityTransaction(async () => { calls++;restartClosedIncapacityQuery(error); }), e => e === error);
    assert.equal(calls, 1);
  }
});
test("incapacity: fresh retry duplicate rejection is surfaced instead of manufactured success", async () => {
  const duplicate = Object.assign(Error("already filed"), { code: "already-exists" });let calls = 0;
  await assert.rejects(runIncapacityTransaction(async () => {
    if (++calls === 1) restartClosedIncapacityQuery(closed());throw duplicate;
  }), e => e === duplicate);
  assert.equal(calls, 2);
});
