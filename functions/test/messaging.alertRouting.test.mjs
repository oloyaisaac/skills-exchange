import assert from "node:assert/strict";
import test from "node:test";
import { alertIdempotencyKey, districtAlertAllowed } from "../lib/messaging/alertRouting.js";
test("legacy district SMS is fail-closed without both explicit job and deployment consent", () => {
  assert.equal(districtAlertAllowed({}, {}), false, "missing consent and config are off");
  assert.equal(districtAlertAllowed({ dispatchEnabled: true }, {}), false, "the deployment gate must be explicit");
  assert.equal(districtAlertAllowed({}, { SMS_DISTRICT_ALERT_ENABLED: "true" }), false, "deployment config cannot replace job-owner consent");
  assert.equal(districtAlertAllowed({ dispatchEnabled: false }, { SMS_DISTRICT_ALERT_ENABLED: "true" }), false);
  assert.equal(districtAlertAllowed({ dispatchEnabled: "true" }, { SMS_DISTRICT_ALERT_ENABLED: "true" }), false);
  assert.equal(districtAlertAllowed({ dispatchEnabled: true }, { SMS_DISTRICT_ALERT_ENABLED: "false" }), false);
  assert.equal(districtAlertAllowed({ dispatchEnabled: true }, { SMS_DISTRICT_ALERT_ENABLED: "yes" }), false);
  assert.equal(districtAlertAllowed({ dispatchEnabled: true }, { SMS_DISTRICT_ALERT_ENABLED: " TRUE " }), true);
});
test("the same event, recipient and purpose retain the key across retry minutes", () => {
  assert.equal(alertIdempotencyKey("+256770000000","security_alert","incident_a"),alertIdempotencyKey("+256770000000","security_alert","incident_a"));
});
test("two simultaneous emergencies NEVER share a provider key", () => {
  assert.notEqual(alertIdempotencyKey("+256770000000","security_alert","incident_a"),alertIdempotencyKey("+256770000000","security_alert","incident_b"));
});
test("recipient and purpose independently distinguish sends", () => {
  const key=alertIdempotencyKey("+256770000000","security_alert","incident_a");
  assert.notEqual(key,alertIdempotencyKey("+256770000001","security_alert","incident_a"));
  assert.notEqual(key,alertIdempotencyKey("+256770000000","job_district_alert","incident_a"));
});
test("provider keys are bounded and never disclose phone numbers", () => {
  const key=alertIdempotencyKey("+256770000000","a".repeat(1000),"b".repeat(2000));
  assert.match(key,/^alert_[a-f0-9]{64}$/);
  assert.ok(key.length<=128);
  assert.ok(!key.includes("256770000000"));
});
test("an alert without a business identity must not be submitted", () => {
  assert.throws(()=>alertIdempotencyKey("+256770000000","security_alert"," "));
});
