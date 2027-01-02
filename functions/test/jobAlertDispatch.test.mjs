/**
 * N10: new-job SMS alerts could never reach a worker.
 *
 * The `onJobCreated` trigger filtered the provider catalogue on `kycStatus == "APPROVED"` and then
 * read `momoNumber`. `syncProviderToFirestore` writes neither field, so the query matched zero
 * documents on every job and the dispatch loop never ran once. A missing-field equality in Firestore
 * does not error — it returns nothing — which is why the defect was invisible: the trigger logged
 * "dispatched to 0 workers" and exited successfully.
 *
 * These tests pin the routing and the wording, which is where all three defects lived.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
  buildJobSmsMessage,
  districtDispatchTopic,
  formatJobAmountUgx,
  jobDistrict,
  selectSmsRecipients,
  isSameDistrict,
  DEFAULT_DISTRICT,
  JOB_CURRENCY,
} from "../lib/jobAlertDispatch.js";

const INDEX_SOURCE = readFileSync(new URL("../src/index.ts", import.meta.url), "utf8");

const job = (overrides = {}) => ({
  district: "Kawempe",
  title: "Fix the kitchen tap",
  budget: 50000,
  ...overrides,
});

test("the trigger gates the legacy SMS loop through explicit job consent and deployment opt-in", () => {
  assert.match(INDEX_SOURCE, /const districtSmsAllowed = districtAlertAllowed\(job, process\.env as Record<string, string \| undefined>\)/);
  assert.match(INDEX_SOURCE, /if \(districtSmsAllowed\) \{/);
  assert.match(INDEX_SOURCE, /if \(districtSmsAllowed\) \{\s*console\.warn\(`No worker could be alerted/);
  assert.doesNotMatch(INDEX_SOURCE, /job\.dispatchEnabled !== true/);
});

test("N10: a real provider row is now a recipient", () => {
  // The exact shape the Android client syncs: no kycStatus, no momoNumber.
  const synced = { neighborhood: "Kawempe", isActivated: true };
  const { topics } = selectSmsRecipients(job(), [synced]);

  assert.equal(topics.length, 1);
  assert.equal(topics[0], districtDispatchTopic("Kawempe"));
});

test("N10: the old filter premise is impossible - synced rows carry no kycStatus", () => {
  // If `selectSmsRecipients` had kept the `kycStatus == "APPROVED"` filter it would reproduce the
  // silent zero-recipient bug, because the field is never written. A row without it still routes.
  const rows = [{ neighborhood: "Kawempe", isActivated: true }, { neighborhood: "Kawempe" }];
  assert.equal(selectSmsRecipients(job(), rows).topics.length, 1);
});

test("N10: a suspended worker is not woken", () => {
  // `setWorkerActivationStatus(false)` is a suspension; the alert must respect it.
  const rows = [{ neighborhood: "Kawempe", isActivated: false }];
  assert.deepEqual(selectSmsRecipients(job(), rows).topics, []);
});

test("N10: only the job's own district is addressed", () => {
  const rows = [
    { neighborhood: "Kawempe", isActivated: true },
    { neighborhood: "Kampala", isActivated: true },
  ];
  const { topics } = selectSmsRecipients(job(), rows);
  assert.deepEqual(topics, [districtDispatchTopic("Kawempe")]);
});

test("N10: a job with no district falls back to the same default the trigger used", () => {
  assert.equal(jobDistrict({}), DEFAULT_DISTRICT);
  assert.equal(jobDistrict({ district: "   " }), DEFAULT_DISTRICT);
  assert.equal(jobDistrict({ district: 42 }), DEFAULT_DISTRICT);
  // And the topic for it is well formed rather than empty.
  assert.equal(districtDispatchTopic(DEFAULT_DISTRICT), "district_sunnyside");
});

test("N10: duplicate rows collapse to a single broadcast", () => {
  // Ten workers in one district must mean one topic send, not ten.
  const rows = Array.from({ length: 10 }, () => ({ neighborhood: "Kawempe", isActivated: true }));
  assert.equal(selectSmsRecipients(job(), rows).topics.length, 1);
});

test("N10: the amount is UGX, never dollars", () => {
  const message = buildJobSmsMessage(job({ budget: 50000 }));
  assert.ok(message.includes("UGX 50,000"), message);
  assert.ok(!message.includes("$"), `a Ugandan worker must not be quoted dollars: ${message}`);
});

test("N10: fractional and malformed budgets do not render as NaN or negatives", () => {
  assert.equal(formatJobAmountUgx(50000.4), "UGX 50,000");
  assert.equal(formatJobAmountUgx(50000.6), "UGX 50,001");
  assert.equal(formatJobAmountUgx(undefined), "UGX 0");
  assert.equal(formatJobAmountUgx("not a number"), "UGX 0");
  assert.equal(formatJobAmountUgx(Number.NaN), "UGX 0");
  assert.equal(formatJobAmountUgx(-5), "UGX 0");
  assert.equal(formatJobAmountUgx(Number.POSITIVE_INFINITY), "UGX 0");
});

test("N10: the platform currency is assumed when the job omits it", () => {
  assert.equal(JOB_CURRENCY, "UGX");
  assert.ok(buildJobSmsMessage(job({ currency: undefined })).includes("UGX 50,000"));
  assert.ok(buildJobSmsMessage(job({ currency: "UGX" })).includes("UGX 50,000"));
});

test("N10: a job in another currency is quoted in its own, not mislabelled", () => {
  // Single-currency in practice, but a data defect must not be silently relabelled as shillings.
  assert.ok(buildJobSmsMessage(job({ currency: "KES", budget: 1000 })).includes("KES 1000"));
});

test("N10: the resident's exact address is never broadcast", () => {
  // Jobs carry streetAddress and landmarkDirections. Sending them to every worker in the district
  // would hand out a resident's home address to strangers.
  const message = buildJobSmsMessage(
    job({ streetAddress: "Plot 14, Namirembe Road", landmarkDirections: "Behind the blue gate" })
  );
  assert.ok(!message.includes("Plot 14"));
  assert.ok(!message.includes("blue gate"));
});

test("N10: the message still says what a worker needs to act", () => {
  const message = buildJobSmsMessage(job());
  assert.ok(message.includes("Kawempe"), "district");
  assert.ok(message.includes("Fix the kitchen tap"), "title");
  assert.ok(message.includes("YES"), "how to respond");
});

test("N10: a blank title does not produce a blank alert", () => {
  assert.ok(buildJobSmsMessage(job({ title: "" })).includes("Urgent Home Repair"));
});

test("N10: the payout number is never used as an SMS recipient", () => {
  // A MoMo account is not consent to receive marketing SMS, and the catalogue deliberately does
  // not carry one. Only an explicit `dispatchPhone` opt-in may be messaged.
  const rows = [{ neighborhood: "Kawempe", isActivated: true, momoNumber: "+256772198420" }];
  assert.deepEqual(selectSmsRecipients(job(), rows).phones, []);
});

test("N10: an explicit opt-in number is used, deduplicated, and capped", () => {
  const rows = [
    { neighborhood: "Kawempe", dispatchPhone: "+256700111111" },
    { neighborhood: "Kawempe", dispatchPhone: "+256700111111" },
    { neighborhood: "Kawempe", dispatchPhone: "+256700222222" },
  ];
  assert.deepEqual(selectSmsRecipients(job(), rows).phones, [
    "+256700111111",
    "+256700222222",
  ]);
});

test("N10: topics are safe as provider topic names", () => {
  // FCM topic names accept only letters, digits and . _ - ; a slash or space makes the send throw.
  const topic = districtDispatchTopic("Kawempe / Bwaise North");
  assert.match(topic, /^[A-Za-z0-9._-]+$/);
  assert.equal(districtDispatchTopic(""), "district_unknown");
});

test("N10: an empty catalogue produces no recipients rather than throwing", () => {
  assert.deepEqual(selectSmsRecipients(job(), []), { topics: [], phones: [] });
});

// ---- the two sides of the alert match are written by different code -------------------------
//
// A job's `district` comes from a picker list ("Nakawa"). A provider's `neighborhood` comes from
// `LocationHelper.resolveNeighborhoodName`, which appends a literal " District" ("Nakawa District").
// Exact equality therefore never matched, so every job alerted nobody.
test("alerts: a geocoded neighbourhood matches the picker's district name", () => {
  assert.equal(isSameDistrict("Nakawa District", "Nakawa"), true);
  assert.equal(isSameDistrict("Sunnyside District", "Sunnyside"), true);
  assert.equal(isSameDistrict("Kampala Central District", "Kampala Central"), true);
});

test("alerts: case and padding do not decide whether help is dispatched", () => {
  assert.equal(isSameDistrict(" nakawa  district ", "NAKAWA"), true);
  assert.equal(isSameDistrict("Nakawa", "nakawa"), true);
});

test("alerts: genuinely different districts still do not match", () => {
  assert.equal(isSameDistrict("Kawempe District", "Nakawa"), false);
  assert.equal(isSameDistrict("", "Nakawa"), false);
  assert.equal(isSameDistrict("Nakawa", ""), false);
  assert.equal(isSameDistrict(undefined, "Nakawa"), false);
});

test("alerts: a provider in the geocoded spelling is actually selected", () => {
  const selected = selectSmsRecipients(
    { district: "Nakawa", budget: 50000 },
    [
      { neighborhood: "Nakawa District", isActivated: true, dispatchTopic: "nakawa" },
      { neighborhood: "Nakawa", isActivated: true },
      { neighborhood: "Kawempe District", isActivated: true },
    ]
  );
  // Both Nakawa rows contribute: one via its explicit topic, one via the derived default. What
  // matters is that the geocoded spelling was SELECTED at all -- it never was before.
  assert.equal(selected.topics.includes("nakawa"), true);
  assert.equal(selected.topics.includes("district_nakawa"), true);
  assert.equal(
    selected.topics.some((topic) => topic.includes("kawempe")),
    false,
    "the Kawempe provider must not receive a Nakawa job"
  );
});
