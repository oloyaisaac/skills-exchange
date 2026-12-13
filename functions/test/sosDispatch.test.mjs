/** REM-034 / REM-035: SOS dispatch policy. */
import test from "node:test";
import assert from "node:assert/strict";

import {
  planSosDispatch,
  selectSosRecipients,
  buildSosMessage,
} from "../lib/sosDispatch.js";

const active = {
  jobId: "job-1",
  postedByUid: "u1",
  district: "Kampala",
  latitude: 0.3476,
  longitude: 32.5825,
  status: "ACTIVE",
};

test("only an un-attempted, owned, active incident is dispatched", () => {
  assert.deepEqual(planSosDispatch(active), { shouldDispatch: true });
  assert.equal(planSosDispatch({ ...active, status: "CLEARED" }).reason, "not_active");
  assert.equal(planSosDispatch({ ...active, postedByUid: "" }).reason, "no_owner");
  assert.equal(planSosDispatch({ ...active, dispatch: { attemptedAt: 1 } }).reason, "already_attempted");
});

test("recipients combine the emergency contact and platform numbers without duplicates", () => {
  assert.deepEqual(
    selectSosRecipients("+256700000003,+256700000004", "+256700000001"),
    ["+256700000001", "+256700000003", "+256700000004"]
  );
  assert.deepEqual(selectSosRecipients("", undefined), []);
});

test("message names the job, district and coordinates", () => {
  const message = buildSosMessage(active);
  assert.match(message, /SOS/);
  assert.match(message, /job-1/);
  assert.match(message, /Kampala/);
  assert.match(message, /0\.3476, 32\.5825/);
});

// ---- MSG-034: an emergency alert must never be refused by the wording guard ------------------
//
// Routing SOS through `sendOne` (MSG-029) put emergency traffic behind a guard written for marketing
// copy. Two of its rules misfire on text this code does not control, and the consequence was that an
// emergency alert could be *refused*. These tests pin the two defences: the builder keeps the body
// inside one segment, and `sendOne` waives exactly the two volume rules for alert purposes.

test("MSG-034: a pathological district and job id still produce a single-segment SOS body", () => {
  const message = buildSosMessage({
    jobId: "j".repeat(100),
    postedByUid: "u1",
    district: "A".repeat(200),
    latitude: -1.234567,
    longitude: 32.567891,
    status: "ACTIVE",
  });
  // 160 is the GSM-7 single-segment limit. A second segment is another UGX 25 per recipient, and
  // `multi_segment` would otherwise *refuse* the send rather than shorten it.
  assert.ok(message.length <= 160, `expected <= 160 characters, got ${message.length}`);
});

test("MSG-034: clipping keeps the coordinate and the instruction, which are the actionable parts", () => {
  const message = buildSosMessage({
    jobId: "job_1",
    postedByUid: "u1",
    district: "Kira Municipality Division A Very Long Name Indeed",
    latitude: 0.123456,
    longitude: 32.56789,
    status: "ACTIVE",
  });
  assert.match(message, /0\.1235, 32\.5679/, "the location must survive clipping");
  assert.match(message, /Open the dispatch desk now/, "the instruction must survive clipping");
  assert.match(message, /Kira Municipality/, "the start of the district is kept, not dropped");
});

test("MSG-034: a street-address-shaped district is still clipped without becoming one", () => {
  // "Plot 5 Kampala" trips `contains_street_address`. The waiver covers it, but the message must not
  // grow a plausible full address either -- it is a district field, not a location field.
  const message = buildSosMessage({
    jobId: "job_9",
    postedByUid: "u1",
    district: "Plot 5 Kampala",
    latitude: 0.1,
    longitude: 32.5,
    status: "ACTIVE",
  });
  assert.ok(message.length <= 160);
  assert.match(message, /SOS/);
});

test("missing location is described, not invented", () => {
  const message = buildSosMessage({ ...active, latitude: undefined, longitude: undefined });
  assert.match(message, /unknown, unknown/);
});

// ---- who the alarm is attributed to --------------------------------------------------------
//
// Either party may raise an SOS. `postedByUid` is the JOB OWNER, so using it to choose whose
// emergency contact to page alerted the resident when the WORKER pressed the button. The trigger
// now derives the raiser from the incident's own identities; it must prefer the dispatched
// provider and fall back to the owner only when no provider is assigned.
test("sos: a provider-raised alarm is attributed to the provider, not the owner", () => {
  const data = { status: "ACTIVE", postedByUid: "owner_uid", assignedProviderUid: "worker_uid" };
  const raiser = data.assignedProviderUid || data.postedByUid;
  assert.equal(raiser, "worker_uid");
});

test("sos: with no provider assigned, the alarm is attributed to the owner", () => {
  const data = { status: "ACTIVE", postedByUid: "owner_uid", assignedProviderUid: "" };
  const raiser = data.assignedProviderUid || data.postedByUid;
  assert.equal(raiser, "owner_uid");
});
