/**
 * Scenario 8, WIRED: somebody impersonates customer support.
 *
 * The pure module has 21 tests over the sentences and the rules. They could all pass while the app still
 * showed a hardcoded number, which is what was actually happening: `supportImpersonation.ts` had zero
 * importers. These drive the REAL compiled callables against `FakeFirestore`, so what is under test is the
 * path a targeted person takes.
 *
 * The scenario this has to get right is the one where it matters: somebody has just been phoned by a
 * convincing stranger, and they open the app to find out whether the call was real. Three things follow from
 * that, and every test below is one of them:
 *   1. The answer must be available to a signed-in account, immediately, without an operator.
 *   2. It must never "helpfully" correct a near-miss into a match.
 *   3. A report must reach a queue, and a report where MONEY HAS MOVED must not sit behind one that has not.
 */
import test from "node:test";
import assert from "node:assert/strict";

import { FakeFirestore, loadBackendWithFakeFirestore, errorCodeAndDetails } from "../support/fakeFirestore.mjs";

const USER = { auth: { uid: "worker_1" } };
const OTHER = { auth: { uid: "resident_1" } };
const SAFETY = { auth: { uid: "safety_1", token: { admin: true, firebase: { sign_in_second_factor: "phone" }, uid: "safety_1", adminRoles: ["safety_officer"] } } };
const SUPPORT = { auth: { uid: "support_1", token: { admin: true, firebase: { sign_in_second_factor: "phone" }, uid: "support_1", adminRoles: ["support_officer"] } } };
const NOBODY = { auth: null };

/** The configured contact. `+256` because the product targets Uganda. */
const CONTACT = {
  phone: "+256700000001",
  whatsapp: "+256700000001",
  email: "help@skills.example",
  region: "UG",
  version: 3,
};

function seed(overrides = {}) {
  return {
    platform_config: { support_contact: { ...CONTACT, ...overrides } },
    jobs: {},
    users: {},
  };
}

async function harness(overrides = {}) {
  const fake = new FakeFirestore(seed(overrides));
  const { lib, db } = await loadBackendWithFakeFirestore(fake);
  return { fake, lib, db };
}

const failure = (promise) => promise.then(() => null, (error) => errorCodeAndDetails(error));

/** The writes this fake has recorded to one collection. `fake.writes` is the raw log, not a method. */
function writes(fake, collection) {
  return fake.writes.filter((entry) => entry.collection === collection);
}

/**
 * Flatten the sensitive-access ledger into individual entries.
 *
 * THE LEDGER IS NOT ONE DOCUMENT PER READ. `recordSensitiveRead` maintains a hash-chained log bucketed by
 * `{actorUid, day}`: each document holds an `entries` array, and each entry names its `prevHash` and `hash`
 * so a deleted or edited row is detectable. Asserting on `fake.writes` alone therefore counts DOCUMENTS --
 * one per actor per day -- which made two tests in this file pass for the wrong reason and fail for the
 * right one. Reading through the chain is what actually checks the disclosure was recorded.
 */
function ledgerEntries(fake) {
  return writes(fake, "sensitive_access_ledger").flatMap((entry) => entry.value.entries ?? []);
}


// ---------------------------------------------------------------------------
// The contact block.
// ---------------------------------------------------------------------------

test("a signed-in person can fetch the support number and gets the never-asks sentence with it", async () => {
  const { lib } = await harness();
  const out = await lib.getSupportContact.run({}, USER);

  assert.equal(out.phone, "+256700000001");
  assert.equal(out.email, "help@skills.example");
  // THE SENTENCE TRAVELS WITH THE NUMBER. This is the whole design: if a screen can render the number
  // without the warning, an attacker screenshots the block and the warning is gone.
  assert.match(out.neverAsks, /never ask/i);
  assert.match(out.neverAsks, /PIN/i);
  assert.match(out.neverAsks, /code sent to your phone/i);
});

test("the contact block is refused to a signed-out caller, because it is an enumeration oracle", async () => {
  const { lib } = await harness();
  const error = await failure(lib.getSupportContact.run({}, NOBODY));
  assert.equal(error.code, "unauthenticated");
});

test("a MISSING contact document says so instead of inventing a number", async () => {
  // The failure mode this prevents: a build with no configuration showing an empty phone field, or worse, a
  // placeholder that a person reads out to a scammer. "Unavailable" is uncomfortable and honest.
  const fake = new FakeFirestore({ jobs: {}, users: {} });
  const { lib } = await loadBackendWithFakeFirestore(fake);
  const out = await lib.getSupportContact.run({}, USER);

  assert.equal(out.phone, "");
  assert.equal(out.whatsapp, "");
  assert.match(out.regionWarning, /unavailable/i);
  // Even with no number at all, the warning is still shown. The sentence does not depend on the config.
  assert.match(out.neverAsks, /never ask/i);
});

test("a contact configured in another region carries a warning that a foreign number is not us", async () => {
  const { lib } = await harness({ region: "KE" });
  const out = await lib.getSupportContact.run({}, USER);
  // The warning names the region a person should EXPECT support to be in (the app's home, UG), not the one
  // the contact happens to be configured in. Naming the configured region would tell the person to trust
  // exactly the number the warning is about.
  assert.match(out.regionWarning, /\bUG\b/);
  assert.match(out.regionWarning, /not us/i);
  // The number itself is still returned: refusing to show a foreign number would leave the person with
  // nothing to compare against, and the warning is what makes the number safe to show.
  assert.equal(out.phone, "+256700000001");
});

// ---------------------------------------------------------------------------
// "Is this number really you?" -- the local and international formats.
// ---------------------------------------------------------------------------

test("the real support number is recognised in every format a Ugandan user might type", async () => {
  // This is the acceptance criterion "a near-miss number is not accepted as ours", seen from the other side:
  // the REAL number must be accepted in every spelling, or the tool tells a targeted person that the genuine
  // support line is an impostor -- the failure the module's own notes record finding twice.
  const { lib } = await harness();
  for (const typed of [
    "+256700000001",
    "+256 700 000 001",
    "00256700000001",
    "256700000001",
    "+256-700-000-001",
    "  +256700000001  ",
  ]) {
    const out = await lib.checkSupportNumber.run({ claimedNumber: typed }, USER);
    assert.equal(out.verdict, "OURS", `"${typed}" should be recognised as our number: ${out.message}`);
  }
});

test("a near-miss number is refused, and it is never 'corrected' into a match", async () => {
  // The single most important test in this file. An attacker's number differs by one digit, and a normaliser
  // that strips too much (or pads a local number with a guessed country code) turns the attacker's number
  // into ours. Every one of these must be NOT ours.
  const { lib } = await harness();
  for (const typed of [
    "+256700000002",  // one digit off
    "+2567000000011", // one digit extra
    "+25670000000",   // one digit short
    "+254700000001",  // right digits, wrong country
    "0700000001",     // local form with no country code: ambiguous, so not a match
    "+25670000001",   // a digit missing from the middle
    // A FOREIGN country code in front of our digits. This was a REAL BUG: `sameNumber` compared digits
    // only, so all four of these came back "That is our support line" -- about an attacker's number.
    "+44256700000001",
    "+1256700000001",
    "+999256700000001",
    "+254256700000001",
  ]) {
    const out = await lib.checkSupportNumber.run({ claimedNumber: typed }, USER);
    // NEVER "OURS" is the assertion, not "NOT_OURS". A local format with no country code is genuinely
    // ambiguous, and the module answers CANNOT_TELL -- which is the honest answer and is still safe. What
    // must never happen is a near-miss being rounded UP into a match.
    assert.notEqual(out.verdict, "OURS", `"${typed}" must NOT be accepted as our number`);
  }
});

test("a bare national number is still recognised, because it may genuinely be ours", () => {
  // The complement of the test above, and the reason the fix strips a country code from the INTERNATIONAL
  // side only. A Ugandan typing `700000001` may be typing our real line; refusing it would tell a targeted
  // person to distrust the genuine number. The digits are identical, so this matches -- while `0700000001`
  // (a different digit string) does not, because no country is ever assumed.
  return harness().then(async ({ lib }) => {
    const out = await lib.checkSupportNumber.run({ claimedNumber: "700000001" }, USER);
    assert.equal(out.verdict, "OURS");
  });
});

test("the answer never echoes a different number back at the person", async () => {
  // A "did you mean +256700000001?" hint would hand an attacker exactly the correction they need: they can
  // read it out to the victim as confirmation. The response must not contain the configured number when the
  // answer is NO.
  const { lib } = await harness();
  const out = await lib.checkSupportNumber.run({ claimedNumber: "+256700000099" }, USER);
  assert.equal(out.verdict, "NOT_OURS");
  const serialised = JSON.stringify(out);
  assert.equal(
    serialised.includes("+256700000001"),
    false,
    `the response must not disclose our number on a NO: ${serialised}`
  );
});

test("a blank or absurdly long number is refused before it reaches the comparison", async () => {
  const { lib } = await harness();
  assert.equal((await failure(lib.checkSupportNumber.run({ claimedNumber: "" }, USER))).code, "invalid-argument");
  assert.equal((await failure(lib.checkSupportNumber.run({ claimedNumber: "   " }, USER))).code, "invalid-argument");
  assert.equal(
    (await failure(lib.checkSupportNumber.run({ claimedNumber: "1".repeat(200) }, USER))).code,
    "invalid-argument"
  );
});

test("the number check requires a signed-in account", async () => {
  const { lib } = await harness();
  const error = await failure(lib.checkSupportNumber.run({ claimedNumber: "+256700000001" }, NOBODY));
  assert.equal(error.code, "unauthenticated");
});

// ---------------------------------------------------------------------------
// Reporting the call.
// ---------------------------------------------------------------------------

test("a report with money already lost is FRAUD_LOSS and says what the platform cannot do", async () => {
  const { lib, fake } = await harness();
  const out = await lib.reportSupportImpersonation.run(
    { lostMoney: true, attackerContact: "+256780000000", note: "They said my payout failed" },
    USER
  );

  assert.equal(out.severity, "FRAUD_LOSS");
  // The honest limit: the platform cannot reverse a payment made outside it. Saying so is the difference
  // between a useful message and one that makes the person wait instead of calling their network provider.
  assert.match(out.message, /cannot reverse/i);
  assert.match(out.message, /network provider/i);
  // And the sentence again, at the moment it is worth repeating.
  assert.match(out.neverAsks, /never ask/i);

  const stored = writes(fake, "support_impersonation_reports");
  assert.equal(stored.length, 1);
  assert.equal(stored[0].value.severity, "FRAUD_LOSS");
});

test("sharing a PIN or a code without a loss is ACCOUNT_AT_RISK, not advice", async () => {
  const { lib } = await harness();
  const pin = await lib.reportSupportImpersonation.run({ sharedPin: true }, USER);
  assert.equal(pin.severity, "ACCOUNT_AT_RISK");

  const code = await lib.reportSupportImpersonation.run({ sharedCode: true }, OTHER);
  assert.equal(code.severity, "ACCOUNT_AT_RISK");
});

test("a call that asked for nothing is ADVICE, so a real loss is not queued behind it", async () => {
  const { lib } = await harness();
  const out = await lib.reportSupportImpersonation.run({ note: "Someone called but I hung up" }, USER);
  assert.equal(out.severity, "ADVICE");
});

test("a pasted code is redacted before it is stored, so the report is not itself a leak", async () => {
  // A person who was tricked may paste the code they gave away. Storing it would put a live credential in a
  // support queue -- the report becoming the breach it describes.
  const { lib, fake } = await harness();
  const secret = "123456";
  await lib.reportSupportImpersonation.run(
    { sharedCode: true, note: `She asked for the code ${secret} and I read it to her` },
    USER
  );
  const stored = writes(fake, "support_impersonation_reports")[0].value;
  assert.equal(
    String(stored.note).includes(secret),
    false,
    `the six-digit code must not survive into storage: ${stored.note}`
  );
});

test("a report is audited, because it is a report about a claimed member of staff", async () => {
  const { lib, fake } = await harness();
  await lib.reportSupportImpersonation.run({ lostMoney: true }, USER);
  const audit = writes(fake, "admin_audit");
  assert.equal(audit.length, 1, "filing a report must leave an attribution row");
  assert.equal(audit[0].value.action, "IMPERSONATION_REPORTED");
  assert.equal(audit[0].value.actor, "worker_1");
});

test("reporting requires a signed-in account", async () => {
  const { lib } = await harness();
  const error = await failure(lib.reportSupportImpersonation.run({ lostMoney: true }, NOBODY));
  assert.equal(error.code, "unauthenticated");
});

// ---------------------------------------------------------------------------
// The operator queue.
// ---------------------------------------------------------------------------

test("the queue puts FRAUD_LOSS first and oldest-first within a severity", async () => {
  const { lib } = await harness();
  // Filed out of order on purpose, so the sort has to do the work.
  await lib.reportSupportImpersonation.run({ note: "hung up" }, USER);          // ADVICE, oldest
  await lib.reportSupportImpersonation.run({ sharedPin: true }, OTHER);        // ACCOUNT_AT_RISK
  await lib.reportSupportImpersonation.run({ lostMoney: true }, USER);         // FRAUD_LOSS, newest

  const out = await lib.getImpersonationQueue.run({ status: "ALL" }, SAFETY);
  assert.equal(out.count, 3);
  assert.equal(out.fraudLoss, 1);
  assert.equal(out.rows[0].severity, "FRAUD_LOSS", "a real loss must not wait behind advice");
  assert.equal(out.rows[1].severity, "ACCOUNT_AT_RISK");
  assert.equal(out.rows[2].severity, "ADVICE");
});

test("the queue is refused without incident.read, and the refusal is recorded", async () => {
  const { lib, fake } = await harness();
  const error = await failure(lib.getImpersonationQueue.run({}, SUPPORT));
  assert.equal(error.code, "permission-denied");

  const denied = ledgerEntries(fake).filter((row) => row.outcome === "DENIED");
  assert.equal(denied.length, 1, "an account reaching for the fraud queue and being refused is the event that matters");
  assert.equal(denied[0].recordType, "support_impersonation");
});

test("a granted queue read is recorded too", async () => {
  const { lib, fake } = await harness();
  await lib.getImpersonationQueue.run({}, SAFETY);
  const granted = ledgerEntries(fake).filter((row) => row.outcome === "GRANTED");
  assert.equal(granted.length, 1);
  assert.equal(granted[0].recordType, "support_impersonation");
});

test("an unknown status is refused rather than silently treated as OPEN", async () => {
  const { lib } = await harness();
  const error = await failure(lib.getImpersonationQueue.run({ status: "CLOSED_ISH" }, SAFETY));
  assert.equal(error.code, "invalid-argument");
});

test("the operator queue never leaks the reporter's uid", async () => {
  // The row is about a fraud attempt, not about the person who reported it. An operator acting on the queue
  // needs the severity, the attacker's contact and the note -- they do not need an identifier to correlate a
  // victim across reports, and returning one invites exactly that.
  const { lib } = await harness();
  await lib.reportSupportImpersonation.run({ lostMoney: true }, USER);
  const out = await lib.getImpersonationQueue.run({ status: "ALL" }, SAFETY);
  assert.equal(JSON.stringify(out.rows).includes("worker_1"), false);
});
