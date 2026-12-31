import test from "node:test";
import assert from "node:assert/strict";
import { FakeFirestore, loadBackendWithFakeFirestore } from "../support/fakeFirestore.mjs";

test("dispatch records UNCONFIRMED when the SMS provider outcome is uncertain", async t => {
  const env = {
    SOS_DISPATCH_NUMBERS: "+256700111222",
    UGATEXT_CLIENT_ID: "test-client-1234",
    UGATEXT_CLIENT_SECRET: "test-secret-1234567890123456",
    UGATEXT_SENDER_ID: "SKILLS",
  };
  for (const [key, value] of Object.entries(env)) {
    const previous = process.env[key];
    process.env[key] = value;
    t.after(() => previous === undefined ? delete process.env[key] : process.env[key] = previous);
  }

  const incident = {
    id: "sos_job_1", jobId: "job_1", status: "ACTIVE", postedByUid: "owner",
    assignedProviderUid: "worker", latitude: 0.3, longitude: 32.6, district: "Kampala",
  };
  const fake = new FakeFirestore({
    jobs: { job_1: { postedByUid: "owner", assignedProviderUid: "worker", district: "Kampala" } },
    sosIncidents: { sos_job_1: incident },
    users: { owner: {}, worker: {} },
  });
  const { lib, admin } = await loadBackendWithFakeFirestore(fake);
  const messagingDescriptor = Object.getOwnPropertyDescriptor(admin, "messaging");
  Object.defineProperty(admin, "messaging", {
    configurable: true,
    get: () => () => ({ send: async () => "fake-push" }),
  });
  t.after(() => messagingDescriptor
    ? Object.defineProperty(admin, "messaging", messagingDescriptor)
    : delete admin.messaging);

  t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.ok(String(url).endsWith("/sms/send"));
    assert.equal(init?.method, "POST");
    const error = new Error("provider response timed out");
    error.code = "ETIMEDOUT";
    throw error;
  });

  const ref = fake.collection("sosIncidents").doc("sos_job_1");
  await lib.dispatchSosIncident({
    id: ref.id,
    data: () => incident,
    set: (value, options) => ref.set(value, options),
  });

  const dispatch = (await ref.get()).get("dispatch");
  assert.equal(dispatch.status, "UNCONFIRMED");
  assert.equal(dispatch.recipients, 1);
  assert.equal(dispatch.accepted, 0);
  assert.equal(dispatch.uncertain, 1);
  assert.equal(dispatch.delivered, 0);
  assert.equal(dispatch.raiserAttribution, "not_recorded_legacy_client");

  const sms = [...fake.rows("sms_messages").values()].find(message => message.sourceEventId === "sos_job_1");
  assert.equal(sms.status, "unknown");
  assert.equal(sms.failureKind, "TIMEOUT");
  assert.equal(fake.rows("sms_spend_reservations").size, 1, "an uncertain send keeps its hold");
});
