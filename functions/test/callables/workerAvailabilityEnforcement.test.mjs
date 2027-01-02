/** Worker availability remains bound to server-side activation and consent controls. */
import test from "node:test";
import assert from "node:assert/strict";

import { FakeFirestore, loadBackendWithFakeFirestore, errorCodeAndDetails } from "../support/fakeFirestore.mjs";

const UID = "worker_available";
const WORKER = { auth: { uid: UID, token: {} } };

function fixture(provider) {
  const store = new FakeFirestore({ providers: { [UID]: provider } });
  return loadBackendWithFakeFirestore(store).then(({ lib }) => ({
    store,
    set: (available) => lib.setWorkerAvailability.run({ available }, WORKER),
  }));
}

test("setWorkerAvailability refuses activation-incomplete workers without writing", async () => {
  const { store, set } = await fixture({ isActivated: false, isAvailable: false });
  await assert.rejects(
    set(true),
    (error) => {
      assert.match(errorCodeAndDetails(error).code, /failed-precondition/);
      assert.match(error.message, /not active yet/i);
      return true;
    }
  );
  assert.equal(store.rows("providers").get(UID).isAvailable, false);
  assert.equal(store.writes.length, 0);
});

test("explicit availability opt-out erases stored location and temporary pause data", async () => {
  const { store, set } = await fixture({
    isActivated: false,
    isAvailable: true,
    latitude: 0.3476,
    longitude: 32.5825,
    geohash: "some-cell",
    lastLocationAt: Date.now(),
    unavailableUntil: Date.now() + 60_000,
    unavailabilitySetAt: Date.now(),
  });
  const result = await set(false);
  assert.equal(result.isAvailable, false);
  assert.equal(result.locationErased, true);

  const provider = store.rows("providers").get(UID);
  assert.equal(provider.isAvailable, false);
  for (const field of [
    "latitude", "longitude", "geohash", "lastLocationAt", "unavailableUntil", "unavailabilitySetAt",
  ]) {
    assert.equal(field in provider, false, `${field} must be erased when the worker opts out`);
  }
});
