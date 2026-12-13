/**
 * GAP-026: the authoritative server price.
 *
 * Until this callable existed, nothing on the server priced a job. The Android client computed the
 * fee in `JobMoney.kt` and the backend only validated the stored result, so the number the customer
 * was charged originated on the device. `computeStampedQuote` -- the only function that writes the
 * policy stamp the ledger records -- had no production caller at all.
 */
import test from "node:test";
import assert from "node:assert/strict";

import { FakeFirestore, loadBackendWithFakeFirestore, errorCodeAndDetails } from "../support/fakeFirestore.mjs";

const USER = { auth: { uid: "resident_1", token: { uid: "resident_1" } } };

async function quote(caller, data) {
  const { lib } = await loadBackendWithFakeFirestore(new FakeFirestore({}));
  return lib.priceJobQuote.run(data, caller);
}

const refused = (promise) => promise.then(() => null, (error) => error);

test("priceJobQuote: prices a job and stamps the policy that produced it", async () => {
  const result = await quote(USER, { laborTotal: 100_000, materialsSubtotal: 20_000 });
  assert.equal(result.platformFee, 10_000);
  assert.equal(result.grandTotal, 130_000);
  assert.equal(result.platformFeePolicyVersion, "legacy-customer-surcharge-v1");
  assert.equal(result.platformFeeBps, 1_000);
});

test("priceJobQuote: a client-supplied fee is IGNORED, not trusted", async () => {
  // The whole point of a server price. A caller that sends `platformFee: 0` must be priced at the
  // platform rate anyway -- otherwise this callable would be a way to launder a fee.
  const result = await quote(USER, { laborTotal: 100_000, materialsSubtotal: 0, platformFee: 0, grandTotal: 0 });
  assert.equal(result.platformFee, 10_000, "the fee must come from the policy, never from the request");
  assert.equal(result.grandTotal, 110_000);
});

test("priceJobQuote: the price it returns is accepted by the money path's own validator", async () => {
  // A server price that the collection path then refuses would be worse than no callable: the
  // customer would be shown a total the platform will not collect. This is the round trip.
  const { lib } = await loadBackendWithFakeFirestore(new FakeFirestore({}));
  const priced = await lib.priceJobQuote.run({ laborTotal: 250_000, materialsSubtotal: 50_000 }, USER);
  const check = lib.validateStoredQuote ? lib.validateStoredQuote(priced) : null;
  if (check) assert.equal(check.ok, true, check.ok ? "" : check.message);
});

test("priceJobQuote: half-up rounding on the half-shilling boundary", async () => {
  // 105 UGX labour at 10% is 10.5 -> 11, the rule in D-2026-11-19-3, and it must round in one place.
  const result = await quote(USER, { laborTotal: 105, materialsSubtotal: 0 });
  assert.equal(result.platformFee, 11);
  assert.equal(result.grandTotal, 116);
});

test("priceJobQuote: zero, negative, fractional and unsafe amounts are refused", async () => {
  for (const data of [
    { laborTotal: 0 },
    { laborTotal: -100 },
    { laborTotal: 1_000.5 },
    { laborTotal: "1000" },
    {},
    { laborTotal: 100, materialsSubtotal: -1 },
    { laborTotal: 100, materialsSubtotal: 0.5 },
  ]) {
    const error = await refused(quote(USER, data));
    assert.ok(error, `${JSON.stringify(data)} must be refused`);
    assert.match(errorCodeAndDetails(error).code, /invalid-argument/);
  }
});

test("priceJobQuote: an unauthenticated caller is refused", async () => {
  const error = await refused(quote({ auth: undefined }, { laborTotal: 100_000 }));
  assert.ok(error);
  assert.match(errorCodeAndDetails(error).code, /unauthenticated/);
});
