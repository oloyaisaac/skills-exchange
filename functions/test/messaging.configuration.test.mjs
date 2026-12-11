/**
 * MSG-028: configuration self-consistency, and the sender ID that S-1 found unconfigured.
 *
 * The defect being locked down: `UGATEXT_SENDER_ID` was read from `process.env` but declared nowhere,
 * so a deployment with perfect credentials still could not construct a provider -- and every caller
 * treated that as an ordinary state. These tests assert the two halves separately:
 *
 *   1. the helper's answer is right for every combination (pure function, exhaustively tested), and
 *   2. the *consequence* -- an inconsistent deployment is reported, a merely un-migrated one is not.
 *
 * The distinction in (2) is the whole point. If "not configured" always reported a fault, the alert
 * would fire on every un-migrated deployment and be ignored, which is the same failure it exists to
 * prevent.
 */
import test from "node:test";
import assert from "node:assert/strict";

import {
  describeConfigurationFaults,
  configurationAlertId,
  inspectConfiguration,
  isValidSenderId,
} from "../lib/messaging/configuration.js";

const GOOD_ID = "abc1234567"; // 10 chars, satisfies the >= 8 floor
const GOOD_SECRET = "s".repeat(24); // satisfies the >= 16 floor
const GOOD_SENDER = "SKILLEX";

function inspect(overrides = {}) {
  return inspectConfiguration({
    env: {},
    clientId: GOOD_ID,
    clientSecret: GOOD_SECRET,
    senderId: GOOD_SENDER,
    ...overrides,
  });
}

test("a fully configured deployment that expects UgaText is consistent", () => {
  const report = inspect({ env: { SMS_PROVIDER_EXPECTED: "ugatext" } });
  assert.equal(report.providerAvailable, true);
  assert.equal(report.inconsistent, false);
  assert.deepEqual(report.faults, []);
  assert.equal(describeConfigurationFaults(report), null);
});

test("THE S-1 DEFECT: credentials present, sender ID absent, intent declared is inconsistent", () => {
  // This is the exact shape of a deployment that sets both secrets, funds the wallet, gets the sender
  // ID approved -- and forgets to configure it. Before MSG-028 this sent nothing and said nothing.
  const report = inspect({ env: { SMS_PROVIDER_EXPECTED: "ugatext" }, senderId: "" });
  assert.equal(report.inconsistent, true);
  assert.equal(report.providerAvailable, false);
  assert.deepEqual(report.faults, ["sender_id_not_set"]);

  const description = describeConfigurationFaults(report);
  assert.ok(description.includes("UGATEXT_SENDER_ID"), "the message must name the variable to fix");
  assert.ok(description.includes("sender_id_not_set"));
});

test("the same deployment WITHOUT declared intent is a state, not a fault", () => {
  // An un-migrated deployment must keep working unchanged: this is the behaviour the current live
  // environment relies on, and conflating it with the case above is what would make the alert useless.
  const report = inspect({ senderId: "" });
  assert.equal(report.inconsistent, false);
  assert.equal(report.providerAvailable, false);
  assert.deepEqual(report.faults, ["sender_id_not_set"]);
  assert.equal(describeConfigurationFaults(report), null);
});

test("a deployment that expects Africa's Talking and cannot build UgaText is consistent", () => {
  const report = inspect({
    env: { SMS_PROVIDER_EXPECTED: "africastalking" },
    clientId: "",
    clientSecret: "",
    senderId: "",
  });
  assert.equal(report.inconsistent, false, "the un-migrated deployment is working as designed");
  assert.equal(report.expectUgaText, false);
});

test("both credentials absent is distinguished from a half-written pair", () => {
  const neither = inspect({ env: { SMS_PROVIDER_EXPECTED: "ugatext" }, clientId: "", clientSecret: "" });
  assert.deepEqual(neither.faults, ["credentials_not_set"]);

  const partial = inspect({ env: { SMS_PROVIDER_EXPECTED: "ugatext" }, clientSecret: "" });
  assert.deepEqual(partial.faults, ["credentials_partial"]);
  assert.equal(partial.inconsistent, true);

  // A secret below the floor is the same half-write, not a working credential.
  const short = inspect({ env: { SMS_PROVIDER_EXPECTED: "ugatext" }, clientSecret: "short" });
  assert.deepEqual(short.faults, ["credentials_partial"]);
});

test("a malformed sender ID is reported separately from a missing one", () => {
  for (const bad of ["SK", "TOOLONGSENDER", "SKILL EX", "SKILL-EX"]) {
    const report = inspect({ env: { SMS_PROVIDER_EXPECTED: "ugatext" }, senderId: bad });
    assert.deepEqual(report.faults, ["sender_id_malformed"], `sender ${JSON.stringify(bad)}`);
    assert.equal(report.inconsistent, true);
  }
});

test("sender ID validation mirrors what UgaText will approve", () => {
  for (const good of ["ABC", "SKILLEX", "SKILLEXCHG1", "abc123"]) {
    assert.equal(isValidSenderId(good), true, good);
  }
  for (const bad of ["", "AB", "ABCDEFGHIJKL", "SKILL EX", "SKILL_EX", "  "]) {
    assert.equal(isValidSenderId(bad), false, JSON.stringify(bad));
  }
  assert.equal(isValidSenderId("  SKILLEX  "), true, "surrounding whitespace is not a malformed ID");
});

test("an unrecognised SMS_PROVIDER_EXPECTED is surfaced rather than silently ignored", () => {
  const report = inspect({ env: { SMS_PROVIDER_EXPECTED: "ugatextt" } });
  assert.deepEqual(report.faults, ["provider_unknown"]);
  // The typo means it is NOT treated as declared intent, so it does not also claim inconsistency --
  // the operator is told about the typo, which is the real problem.
  assert.equal(report.expectUgaText, false);
});

test("expected is normalised so casing and whitespace cannot disable the check", () => {
  const report = inspect({ env: { SMS_PROVIDER_EXPECTED: "  UgaText \n" } });
  assert.equal(report.expected, "ugatext");
  assert.equal(report.expectUgaText, true);
  assert.equal(report.inconsistent, false);
});

test("every fault is named in the description, so one run tells the operator everything to fix", () => {
  const report = inspect({
    env: { SMS_PROVIDER_EXPECTED: "ugatext" },
    clientId: "",
    clientSecret: "",
    senderId: "",
  });
  assert.deepEqual(report.faults, ["credentials_not_set", "sender_id_not_set"]);
  const description = describeConfigurationFaults(report);
  assert.ok(description.includes("UGATEXT_CLIENT_ID"));
  assert.ok(description.includes("UGATEXT_SENDER_ID"));
});

test("the description never contains a credential value", () => {
  const report = inspect({
    env: { SMS_PROVIDER_EXPECTED: "ugatext" },
    clientId: "supersecretclientid",
    clientSecret: "",
    senderId: GOOD_SENDER,
  });
  const description = describeConfigurationFaults(report);
  assert.ok(description, "this combination is inconsistent");
  assert.ok(
    !description.includes("supersecretclientid"),
    "a fault report must name variables, never echo their contents"
  );
});

test("the alert id is stable within a day and distinct per fault", () => {
  const morning = Date.UTC(2026, 10, 24, 6, 0, 0);
  const evening = Date.UTC(2026, 10, 24, 23, 59, 0);
  const tomorrow = Date.UTC(2026, 10, 25, 0, 1, 0);

  assert.equal(
    configurationAlertId("sender_id_not_set", morning),
    configurationAlertId("sender_id_not_set", evening),
    "a sweep every minute must write one document a day, not 1,440"
  );
  assert.notEqual(
    configurationAlertId("sender_id_not_set", morning),
    configurationAlertId("sender_id_not_set", tomorrow)
  );
  assert.notEqual(
    configurationAlertId("sender_id_not_set", morning),
    configurationAlertId("credentials_partial", morning),
    "different faults are different operator actions"
  );
});
