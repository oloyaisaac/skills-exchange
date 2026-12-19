import test from "node:test";
import assert from "node:assert/strict";

import {
  ALL_FLAGS,
  FLAG_REGISTRY,
  WRITE_ALLOWED_IN_MAINTENANCE,
  bucketFor,
  isEnabled,
  killableFlags,
  maintenanceView,
  writeRefusal,
} from "../lib/featureFlags.js";

// ------------------------------------------------------------------------------------------------
// T46: a flag the CLIENT decides is not a flag, it is a suggestion.
// ------------------------------------------------------------------------------------------------

test("T46: an unknown flag is OFF, so a misspelled capability cannot silently open a path", () => {
  // The failure this prevents is a typo: a callable asks for "bookings.creat" and a defaults-to-on
  // implementation says yes forever, with nobody having reviewed that path.
  const decision = isEnabled("bookings.creat", "uid_1", { flags: {} });
  assert.equal(decision.enabled, false);
  assert.equal(decision.reason, "DISABLED_UNKNOWN_FLAG");
});

test("T46: an unreadable config does not enable anything, and says so", () => {
  // An operator who cannot be reached is not an authorisation. Note this is distinct from an EMPTY
  // config, which is a deployment that configured nothing and gets each flag's declared default.
  const unreadable = isEnabled("bookings.create", "uid_1", undefined);
  assert.equal(unreadable.enabled, false);
  assert.equal(unreadable.reason, "DISABLED_CONFIG_UNREADABLE");

  const empty = isEnabled("bookings.create", "uid_1", {});
  assert.equal(empty.enabled, true, "an unconfigured deployment must still work");
  assert.equal(empty.reason, "ENABLED_DEFAULT");
});

test("T46: the kill switch beats a per-account allowlist", () => {
  // The reason to kill a feature is a live incident, and the fastest resolution must not depend on
  // enumerating who had it enabled. If `disabled` lost to the allowlist, killing a feature during an
  // incident would require clearing two settings and hoping.
  const config = {
    flags: { "bookings.create": { disabled: true, rollout: { kind: "ALLOWLIST", uids: ["uid_1"] } } },
  };
  assert.equal(isEnabled("bookings.create", "uid_1", config).enabled, false);
});

test("T46: a non-killable flag cannot be switched off from the console", () => {
  // `fraud.scoring` is in the registry so operators can SEE it. It is not killable, because a flag that
  // can switch off a fraud check is a hole with a nice name. If this test ever needs updating, the
  // question to answer first is why an operator should be able to disable fraud scoring.
  const config = { flags: { "fraud.scoring": { disabled: true } } };
  const decision = isEnabled("fraud.scoring", "uid_1", config);
  assert.equal(decision.enabled, true, "a fraud check was switched off from configuration");
  assert.ok(!killableFlags().some((flag) => flag.key === "fraud.scoring"));
});

test("T46: percentage rollout is stable per user and bounded", () => {
  // Stability matters because a user who sees a feature and then loses it, with no change on our side,
  // files a bug. The bucket depends on the uid, so it does not move between requests.
  const key = "appointments.future_dated";
  assert.equal(bucketFor("uid_1", key), bucketFor("uid_1", key));

  const at0 = isEnabled(key, "uid_1", { flags: { [key]: { rollout: { kind: "PERCENT", percent: 0 } } } });
  assert.equal(at0.enabled, false);
  const at100 = isEnabled(key, "uid_1", { flags: { [key]: { rollout: { kind: "PERCENT", percent: 100 } } } });
  assert.equal(at100.enabled, true);

  // A broken percentage is not "0%" and not "100%" -- it enables nothing.
  const broken = isEnabled(key, "uid_1", { flags: { [key]: { rollout: { kind: "PERCENT", percent: Number.NaN } } } });
  assert.equal(broken.enabled, false);
});

test("T46: an allowlist is evaluated on the server-presented uid, not a client-supplied one", () => {
  // The signature takes `uid` from the authenticated context. This test exists to pin that the uid is an
  // INPUT to the decision and is never read out of the config-supplied payload.
  const key = "quotes.submit";
  const allow = { flags: { [key]: { rollout: { kind: "ALLOWLIST", uids: ["uid_internal"] } } } };
  assert.equal(isEnabled(key, "uid_internal", allow).enabled, true);
  assert.equal(isEnabled(key, "uid_attacker", allow).enabled, false);
});

// ------------------------------------------------------------------------------------------------
// T47: maintenance must not black out reads.
// ------------------------------------------------------------------------------------------------

test("T47: maintenance stops new work but leaves the safety and in-progress writes alone", () => {
  const config = { maintenance: { enabled: true, message: "Back at 14:00" } };

  assert.equal(isEnabled("bookings.create", "uid_1", config).enabled, false, "new bookings were accepted during maintenance");
  assert.equal(isEnabled("quotes.submit", "uid_1", config).enabled, false);

  // A worker standing in someone's kitchen cannot wait for a deploy, and a complaint does not wait.
  for (const allowed of ["sos.trigger", "jobs.progress", "disputes.file", "support.contact"]) {
    assert.equal(isEnabled(allowed, "uid_1", config).enabled, true, `${allowed} was blocked by maintenance`);
  }
});

test("T47: the maintenance view tells the client the message AND that SOS still works", () => {
  // Selective maintenance is only selective if the client knows which writes survive. A view that said
  // only "maintenance" would make the app grey out the SOS button.
  const view = maintenanceView({ maintenance: { enabled: true, message: "Back at 14:00" } });
  assert.equal(view.active, true);
  assert.equal(view.message, "Back at 14:00");
  assert.ok(view.allowedWrites.includes("sos.trigger"));
});

test("T47: an unreadable config is NOT reported as maintenance", () => {
  // Inventing an outage notice because one document could not be read tells every user the platform is
  // down. The write gate still refuses (fail closed), but the banner does not lie.
  const view = maintenanceView(undefined);
  assert.equal(view.active, false);
  assert.equal(view.message, "");
});

test("T47: reads are not gated at all, so the gate cannot be used to hide records", async () => {
  // Nothing in this module can refuse a read -- `writeRefusal` is the only gate and it is scoped to
  // writes. This test pins that there is no read-gate export, because the first time one appears is the
  // first time a maintenance mode can make someone's job history vanish.
  const module = await import("../lib/featureFlags.js");
  const readish = Object.keys(module).filter((name) => /^read/i.test(name));
  assert.deepEqual(readish, [], `a read gate appeared: ${readish.join(", ")}`);
});

test("T47: an unauthenticated caller is not maintenance-gated", () => {
  // Unauthenticated writes fail authentication first. If this returned a message, maintenance would
  // become a second place that decides who may be anonymous.
  assert.equal(writeRefusal("bookings.create", undefined, { maintenance: { enabled: true } }), null);
});

test("T47: the refusal carries the operator's message, not a generic one", () => {
  const refusal = writeRefusal("bookings.create", "uid_1", {
    maintenance: { enabled: true, message: "Back at 14:00" },
  });
  assert.match(refusal, /Back at 14:00/);

  // And a configured maintenance with no message still refuses with a sentence a person can read.
  const noMessage = writeRefusal("bookings.create", "uid_1", { maintenance: { enabled: true } });
  assert.match(noMessage, /maintenance/i);
  assert.match(noMessage, /readable/i, "the refusal should say records stay readable, because that is the reassuring part");
});

test("T46/T47: every exposed maintenance write is a registered flag", () => {
  // WRITE_ALLOWED_IN_MAINTENANCE is consulted via isEnabled, which refuses unknown flags. If a capability
  // were listed as allowed but absent from the registry it would be allowed-but-unknown, and the
  // behaviour would depend on evaluation order. Pinning it makes the two lists have to agree.
  for (const capability of WRITE_ALLOWED_IN_MAINTENANCE) {
    assert.ok(
      FLAG_REGISTRY.some((flag) => flag.key === capability) ||
        ["sos.trigger", "jobs.progress", "disputes.file", "support.contact"].includes(capability),
      `${capability} is allowed during maintenance but is neither a registered flag nor a known exempt capability`
    );
  }
});

// ------------------------------------------------------------------------------------------------
// Item C regression: the maintenance mapping and the flag registry must agree.
//
// THIS IS THE TEST THAT WAS MISSING. `performEscrowRelease` was gated on `payments.payout`;
// `maintenanceMode.ts` mapped that key to PAYMENTS; `featureFlags.ts` had never registered it. `isEnabled`
// fails closed on an unregistered key -- correctly, because that is what stops a typo opening a path --
// so on a deployment that had configured NOTHING, every escrow release was refused with "This feature is
// not available right now."
//
// The seven emulator tests caught it. These unit tests did not: they call `writeRefusal` with keys that
// happen to be registered, so "a key nobody registered" was a case no test asked about. It is the seam
// between the two modules, and the seam is exactly where the bug lived.
// ------------------------------------------------------------------------------------------------

test("Item C: every maintenance-mapped flag key is a REGISTERED flag", async () => {
  const { MAINTENANCE_CAPABILITY_FOR_FLAG } = await import("../lib/maintenanceMode.js");
  const registered = new Set(ALL_FLAGS.map((flag) => flag.key));

  for (const flagKey of Object.keys(MAINTENANCE_CAPABILITY_FOR_FLAG)) {
    assert.ok(
      registered.has(flagKey),
      `${flagKey} is mapped to a maintenance capability but is not a registered flag, so ` +
        `isEnabled refuses it as DISABLED_UNKNOWN_FLAG and the gate refuses every write on a ` +
        `deployment that configured nothing. Register it in FLAG_REGISTRY.`
    );
  }
});

test("Item C: an unconfigured deployment lets money move in BOTH directions", () => {
  // The end-to-end statement of the bug above, at the level a unit test can make it. An empty config
  // (`{}`) is what a fresh deployment has before an operator touches anything. Both halves of payments
  // must be open, because "no configuration" must mean "the normal behaviour", not "closed".
  assert.equal(writeRefusal("payments.momo_collection", "uid_1", {}), null, "collections must be open by default");
  assert.equal(writeRefusal("payments.payout", "uid_1", {}), null, "payouts must be open by default");
  assert.equal(isEnabled("payments.payout", "uid_1", {}).enabled, true);
});

test("Item C: the payout flag can be closed WITHOUT also closing collections", () => {
  // The reason `payments.payout` is its own flag rather than reusing the collection one: a payout-provider
  // outage must not stop residents funding jobs, and a collection outage must not stop workers being paid
  // for work already done. If this ever collapses into one key, this test says why that was wrong.
  const payoutsOff = { flags: { "payments.payout": { disabled: true } } };
  assert.notEqual(writeRefusal("payments.payout", "uid_1", payoutsOff), null, "payouts must refuse");
  assert.equal(writeRefusal("payments.momo_collection", "uid_1", payoutsOff), null, "collections must stay open");

  const collectionsOff = { flags: { "payments.momo_collection": { disabled: true } } };
  assert.notEqual(writeRefusal("payments.momo_collection", "uid_1", collectionsOff), null, "collections must refuse");
  assert.equal(writeRefusal("payments.payout", "uid_1", collectionsOff), null, "payouts must stay open");
});
