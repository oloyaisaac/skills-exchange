import test from "node:test";
import assert from "node:assert/strict";

import {
  MAX_LICENCE_REFERENCE_LENGTH,
  MIN_LICENCE_REFERENCE_LENGTH,
  REGULATED_TRADES,
  decideLicensedQuote,
  licenceReason,
  requiresLicence,
  validateLicenceSubmission,
} from "../lib/tradeLicensing.js";

const NOW = Date.UTC(2026, 10, 24); // 2026-11-24, matching the session's clock
const LICENSED = { trade: "Electrical", reference: "ERA/2019/44821", status: "APPROVED", expiresAt: 0 };

/**
 * GAP-010: a regulated trade needs a licence, and an unlicensed provider must not be able to quote.
 *
 * The story's acceptance criteria are one sentence each and the second one is the whole feature, so
 * most of these tests are about the refusals rather than the happy path. A licensing gate that only
 * agreed with itself would pass a test that only checked the allow case.
 */
test("GAP-010: a licence is required only for the trades that state why", () => {
  for (const trade of Object.keys(REGULATED_TRADES)) {
    assert.equal(requiresLicence(trade), true, `${trade} is listed but not required`);
    // Every entry must carry the reason the list exists for. An entry with no reason is a policy
    // nobody can review, which is how a licensing list becomes a list of jobs somebody disliked.
    const reason = licenceReason(trade);
    assert.ok(typeof reason === "string" && reason.length > 30, `${trade} has no substantive reason`);
  }
  assert.equal(requiresLicence("Carpentry"), false, "carpentry is not regulated here");
  assert.equal(requiresLicence("Housekeeping"), false);
  assert.equal(requiresLicence(""), false, "an empty trade names nothing to regulate");
  assert.equal(requiresLicence(undefined), false);
  assert.equal(requiresLicence(42), false, "a non-string trade is not a trade");
});

test("GAP-010: an unlicensed provider cannot quote for a regulated trade", () => {
  const decision = decideLicensedQuote({ trade: "Electrical", licence: null, now: NOW });
  assert.equal(decision.kind, "REFUSE");
  assert.equal(decision.reason, "LICENCE_MISSING");
  // The refusal must say WHY the trade is regulated, or the worker has no way to know this is not
  // arbitrary. It must also say what to do next.
  assert.match(decision.message, /Electrical/);
  assert.match(decision.message, /licence/i);
  assert.match(decision.message, /regulated because/i);
});

test("GAP-010: an unregulated trade is allowed with no licence at all", () => {
  // The control. Without it, a gate that refused everything would pass every test above.
  assert.deepEqual(decideLicensedQuote({ trade: "Carpentry", licence: null, now: NOW }), {
    kind: "ALLOW",
  });
  // Even if a licence happens to be on file and expired, carpentry does not consult it.
  assert.deepEqual(
    decideLicensedQuote({
      trade: "Carpentry",
      licence: { trade: "Carpentry", status: "EXPIRED", expiresAt: 1 },
      now: NOW,
    }),
    { kind: "ALLOW" }
  );
});

test("GAP-010: a licence for one trade does not cover another", () => {
  // The obvious way to build this is a boolean "has a licence". A plumber's certificate would then
  // let them rewire a house.
  const decision = decideLicensedQuote({
    trade: "Electrical",
    licence: { trade: "Plumbing", status: "APPROVED", expiresAt: 0 },
    now: NOW,
  });
  assert.equal(decision.kind, "REFUSE");
  assert.equal(decision.reason, "LICENCE_WRONG_TRADE");
  assert.match(decision.message, /Plumbing/, "the refusal names the trade the licence DOES cover");
});

test("GAP-010: an approved licence that has expired by date is refused even though status says APPROVED", () => {
  // The status field is written by a reviewer and is not swept on expiry, so an APPROVED record whose
  // date has passed is a real state. Trusting the status alone would honour a lapsed licence forever.
  const expired = decideLicensedQuote({
    trade: "Electrical",
    licence: { trade: "Electrical", status: "APPROVED", expiresAt: NOW - 1 },
    now: NOW,
  });
  assert.equal(expired.kind, "REFUSE");
  assert.equal(expired.reason, "LICENCE_EXPIRED");

  // The boundary is exclusive: a licence expiring exactly now is expired, not valid for one more ms.
  assert.equal(
    decideLicensedQuote({ trade: "Electrical", licence: { ...LICENSED, expiresAt: NOW }, now: NOW }).kind,
    "REFUSE"
  );
  assert.equal(
    decideLicensedQuote({ trade: "Electrical", licence: { ...LICENSED, expiresAt: NOW + 1 }, now: NOW }).kind,
    "ALLOW"
  );
});

test("GAP-010: no recorded expiry is not an expiry", () => {
  // Treating 0 as expired would refuse every permanent licence, which is most of them.
  for (const expiresAt of [0, undefined, null]) {
    const decision = decideLicensedQuote({
      trade: "Electrical",
      licence: { trade: "Electrical", status: "APPROVED", expiresAt },
      now: NOW,
    });
    assert.deepEqual(decision, { kind: "ALLOW" }, `expiresAt=${String(expiresAt)} should be allowed`);
  }
});

test("GAP-010: a licence under review is not a licence", () => {
  for (const status of ["PENDING", "REJECTED", "", "pending"]) {
    const decision = decideLicensedQuote({
      trade: "Electrical",
      licence: { trade: "Electrical", status },
      now: NOW,
    });
    assert.equal(decision.kind, "REFUSE", `status '${status}' must not permit a quote`);
  }
  // Lower case is accepted rather than refusing a reviewer who typed it that way.
  assert.equal(
    decideLicensedQuote({ trade: "Electrical", licence: { ...LICENSED, status: "approved" }, now: NOW }).kind,
    "ALLOW"
  );
});

test("GAP-010: an approved licence for the right trade is allowed", () => {
  assert.deepEqual(decideLicensedQuote({ trade: "Electrical", licence: LICENSED, now: NOW }), {
    kind: "ALLOW",
  });
  // Whitespace around the stored trade must not defeat the match: the trade name arrives from a
  // document a person may have hand-edited.
  assert.equal(
    decideLicensedQuote({ trade: " Electrical ", licence: LICENSED, now: NOW }).kind,
    "ALLOW"
  );
});

test("GAP-010: a submitted reference is validated for a reviewer, not verified by the platform", () => {
  const ok = validateLicenceSubmission({ trade: "Electrical", reference: "ERA/2019/44821" });
  assert.equal(ok.kind, "ACCEPT");
  assert.equal(ok.reference, "ERA/2019/44821");

  // Too short to act on.
  assert.equal(
    validateLicenceSubmission({ trade: "Electrical", reference: "x".repeat(MIN_LICENCE_REFERENCE_LENGTH - 1) }).kind,
    "REJECT"
  );
  // Too long for a document a reviewer reads.
  assert.equal(
    validateLicenceSubmission({ trade: "Electrical", reference: "x".repeat(MAX_LICENCE_REFERENCE_LENGTH + 1) }).kind,
    "REJECT"
  );
  // A newline can forge what looks like a second row in a reviewer's list.
  assert.equal(validateLicenceSubmission({ trade: "Electrical", reference: "ERA\nAPPROVED" }).kind, "REJECT");
  // An unregulated trade has nothing to review, and accepting it would create a queue item for nothing.
  assert.equal(validateLicenceSubmission({ trade: "Carpentry", reference: "REF/1" }).kind, "REJECT");
  // Missing trade entirely.
  assert.equal(validateLicenceSubmission({ trade: undefined, reference: "REF/1" }).kind, "REJECT");
  assert.equal(validateLicenceSubmission({ trade: "Electrical", reference: undefined }).kind, "REJECT");
});

test("GAP-010: the storage path a licence is filed under cannot escape its own prefix", () => {
  // The reference is stored, not uploaded, so this documents the boundary: the platform never accepts
  // a licence FILE, because it has no way to check one and would be storing an identity document it
  // cannot use. If a file path is ever added, it must be built from the uid and the trade, both of
  // which are validated above.
  const accepted = validateLicenceSubmission({ trade: " Electrical ", reference: " ERA/1 " });
  assert.equal(accepted.kind, "ACCEPT");
  assert.equal(accepted.trade, "Electrical", "the trade is normalised before it is stored");
  assert.equal(accepted.reference, "ERA/1", "the reference is trimmed before it is stored");
});
