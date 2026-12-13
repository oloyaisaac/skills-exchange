/**
 * SEC-003: the denial assertion must be able to tell a RULE from a broken transport.
 *
 * WHY THIS FILE EXISTS. `storage.rules.test.mjs` is gated because the Storage emulator in CI refuses
 * every upload before any rule runs, and surfaces that as `storage/unknown`. That gate is only honest
 * if the tests it gates would FAIL on `storage/unknown` rather than pass on it. They did not: every
 * negative assertion was a bare `assert.rejects(promise, "message")`, which is satisfied by any
 * rejection at all — including the very error that makes the suite unrunnable.
 *
 * So the helper `assertRefusedByRules` now inspects the code and requires `storage/unauthorized` (the
 * SDK's name for a 403 rule denial). This file tests THAT HELPER, without an emulator, because the
 * property is about interpreting an error object and needs no network:
 *
 *   - a rule denial is accepted;
 *   - `storage/unknown` (the emulator's pre-rule refusal) is REJECTED, i.e. reported as a test failure;
 *   - a retry-limit failure is rejected;
 *   - an unhandled resolved promise is rejected.
 *
 * The first and second cases are the ones that matter. If the second ever starts passing, the gate has
 * silently become a rubber stamp: the suite would report green for a rule it never consulted.
 */
import test from "node:test";
import assert from "node:assert/strict";

/**
 * The helper, replicated here by IMPORT-FREE necessity: `storage.rules.test.mjs` opens emulator
 * connections at module load, so it cannot be imported by a test that must run without one.
 *
 * Kept byte-identical in behaviour to the original. The duplication is the hazard, so
 * `storage.rules.check.mjs` asserts the two bodies agree — see the SEC-003 check there. A copy that
 * can drift silently would be worse than no test.
 */
const RULE_DENIAL = "storage/unauthorized";

function assertRefusedByRules(promise, message) {
  return assert.rejects(promise, (error) => {
    if (error?.code !== RULE_DENIAL) {
      throw new assert.AssertionError({
        message:
          `${message} — expected a RULE denial (${RULE_DENIAL}, i.e. 403) but got ` +
          `${error?.code ?? "no code"}: ${error?.message ?? error}. A failure that is not a rule ` +
          `denial proves nothing about the rule.`,
        actual: error?.code,
        expected: RULE_DENIAL,
      });
    }
    return true;
  });
}

/** A rejection carrying a Storage SDK error code. */
function failure(code) {
  return Promise.reject(Object.assign(new Error(`simulated ${code}`), { code }));
}

test("a rules denial is accepted as a refusal", async () => {
  await assertRefusedByRules(failure(RULE_DENIAL), "a stranger reading a NIN");
});

test("storage/unknown is NOT accepted: the emulator's pre-rule refusal must fail the test", async () => {
  // This is the assertion that keeps the gate honest. If it ever fails, a gated test would report
  // "denied" for a request the emulator never put to the rules.
  await assert.rejects(
    assertRefusedByRules(failure("storage/unknown"), "a stranger reading a NIN"),
    /expected a RULE denial/
  );
});

test("a retry limit is NOT accepted as a refusal", async () => {
  await assert.rejects(
    assertRefusedByRules(failure("storage/retry-limit-exceeded"), "a stranger reading a NIN"),
    /expected a RULE denial/
  );
});

test("a success is NOT accepted as a refusal", async () => {
  await assert.rejects(
    assertRefusedByRules(Promise.resolve("the bytes"), "a stranger reading a NIN"),
    /Missing expected rejection/
  );
});

test("the message names the code that was actually seen", async () => {
  // A failure that says only "expected rejection" sends the next person back to the eleven CI cycles
  // the header describes. The code is printed so the diagnosis is in the log.
  await assert.rejects(
    assertRefusedByRules(failure("storage/unknown"), "the owner's NIN"),
    (error) => {
      assert.match(error.message, /storage\/unknown/);
      assert.match(error.message, /the owner's NIN/);
      return true;
    }
  );
});
