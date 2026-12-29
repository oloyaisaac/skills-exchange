/**
 * Least privilege for administrators, and the migration boundary that makes it safe to ship.
 *
 * `adminRoles.ts` held a complete role matrix — eight backend roles, twenty-eight capabilities, a grant table,
 * purpose-based evidence access — and **nothing called it**. Every administrative callable used the flat
 * `admin: true` claim, so a support officer and a payment administrator held identical power, and a
 * read-only auditor could refund escrow.
 *
 * The reason it was unwired is stated in the source: there was no role on the callable path, because no
 * token has ever carried an `adminRoles` array. This wires it and pins the boundary:
 *
 *   - a token with NO roles keeps working exactly as before (the pre-migration state);
 *   - a token WITH roles is held to them;
 *   - a non-admin is still refused as a non-admin, with the same code.
 *
 * The first property is the one that matters most. A security change that silently demotes every existing
 * operator on deploy is an outage, and the pressure in that moment is to revert the whole thing.
 */
import test from "node:test";
import assert from "node:assert/strict";

import {
  ADMIN_ROLES,
  ADMIN_CAPABILITIES,
  LEGACY_ADMIN_ROLES,
  actorFromToken,
  actorCan,
  capabilitiesFor,
  authorize,
  can,
  canAccessEvidence,
  evidenceAccessFor,
  canChangeRoles,
} from "../lib/adminRoles.js";

// --- the migration boundary ---------------------------------------------------------------------

test("a bare admin claim keeps every capability, so deploy demotes nobody", () => {
  const legacyToken = { uid: "admin_1", admin: true };
  const actor = actorFromToken(legacyToken);
  assert.ok(actor, "a bare admin claim must still resolve to an actor");
  assert.deepEqual([...actor.roles].sort(), [...LEGACY_ADMIN_ROLES].sort());

  // Every capability, not merely the money ones: the legacy actor is exactly as powerful as before.
  for (const capability of ADMIN_CAPABILITIES) {
    assert.equal(actorCan(legacyToken, capability), true, `legacy admin lost "${capability}"`);
  }
});

test("a token with roles is held to them, immediately", () => {
  const support = { uid: "s1", admin: true, adminRoles: ["support_officer"] };
  assert.equal(actorCan(support, "user.read"), true);
  assert.equal(actorCan(support, "payment.refund"), false, "a support officer must not refund");
  assert.equal(actorCan(support, "dispute.decide"), false, "a support officer must not decide a dispute");

  const auditor = { uid: "a1", admin: true, adminRoles: ["read_only_auditor"] };
  assert.equal(actorCan(auditor, "audit.read"), true);
  assert.equal(actorCan(auditor, "payment.refund"), false);
  assert.equal(actorCan(auditor, "verification.review"), false);

  const finance = { uid: "f1", admin: true, adminRoles: ["payment_administrator"] };
  assert.equal(actorCan(finance, "payment.refund"), true);
  assert.equal(actorCan(finance, "kyc.document.read"), false, "a payment admin is not a KYC reviewer");
});

test("a token carrying only the admin claim is accepted when the uid comes from the context", () => {
  // The regression this pins, caught by CI rather than by this suite: `actorFromToken` required
  // `token.uid`, but the claim and the identity are not always delivered together -- the emulator
  // fixture is `{ admin: true }` with the uid on `context.auth`, and every capability check refused a
  // legitimate administrator with `permission-denied`. It looked like a role configuration problem.
  const claimOnly = { admin: true };
  assert.equal(actorFromToken(claimOnly), null, "no uid anywhere is still not an actor");
  assert.equal(actorCan(claimOnly, "payment.refund"), false);

  const actor = actorFromToken(claimOnly, "admin_1");
  assert.ok(actor, "the authenticated uid must be accepted as the identity");
  assert.equal(actor.uid, "admin_1");
  assert.equal(actorCan(claimOnly, "payment.refund", "admin_1"), true, "legacy claim keeps full grant");

  // The token's own uid wins when both are present, so an explicit identity is never overridden.
  assert.equal(actorFromToken({ uid: "from_token", admin: true }, "from_context").uid, "from_token");
});

test("a non-admin is null, not an actor with no roles", () => {
  // The distinction is load-bearing: `null` keeps the existing `permission-denied` for a non-admin, while
  // an empty-role actor would produce the "you hold: none" message meant for a misconfigured operator.
  assert.equal(actorFromToken({ uid: "u1" }), null);
  assert.equal(actorFromToken({ uid: "u1", admin: false }), null);
  assert.equal(actorFromToken(null), null);
  assert.equal(actorFromToken({ admin: true }), null, "an admin claim without a uid is unusable");
  assert.equal(actorCan({ uid: "u", admin: true, adminRoles: ["support_officer"] }, "payment.refund"), false);
});

test("an empty roles array means unprovisioned, not zero capabilities", () => {
  // `adminRoles: []` is what a provisioning script writes when it has not run yet. Treating it as "no
  // grants" would lock out every administrator the moment the field is created.
  const unprovisioned = { uid: "u", admin: true, adminRoles: [] };
  assert.equal(actorCan(unprovisioned, "payment.refund"), true);
});

test("revocation takes effect from the token without a deploy", () => {
  const revoked = { uid: "r1", admin: true, adminRevoked: true };
  assert.equal(actorCan(revoked, "user.read"), false);

  // And an explicit role list does not survive it.
  const revokedWithRoles = { uid: "r2", admin: true, adminRoles: ["super_admin"], adminRevoked: true };
  assert.equal(actorCan(revokedWithRoles, "role.assign"), false);
});

test("an unknown role name grants nothing and does not grant everything", () => {
  // The dangerous failure would be a typo silently falling back to the legacy full grant.
  const typo = { uid: "t1", admin: true, adminRoles: ["superadmin"] }; // missing underscore
  assert.equal(actorCan(typo, "user.read"), false);
  assert.equal(actorCan(typo, "payment.refund"), false);
});

// --- the matrix itself --------------------------------------------------------------------------

test("every role except super_admin is partial, so least privilege is real and not nominal", () => {
  // My first version asserted that NO role holds everything, and it failed: `super_admin` holds all 21,
  // which is what that role is FOR. The property worth pinning is narrower and actually interesting --
  // exactly one role is unrestricted, and every other role is missing at least one capability. If a
  // second role ever became all-powerful, the matrix would be decoration.
  const unrestricted = ADMIN_ROLES.filter(
    (role) => capabilitiesFor([role]).size === ADMIN_CAPABILITIES.length
  );
  assert.deepEqual(unrestricted, ["super_admin"], "exactly one all-powerful role");

  for (const role of ADMIN_ROLES) {
    if (role === "super_admin") continue;
    const held = capabilitiesFor([role]);
    assert.ok(
      held.size < ADMIN_CAPABILITIES.length,
      `${role} holds all ${ADMIN_CAPABILITIES.length} capabilities; only super_admin may`
    );
    assert.ok(held.size > 0, `${role} holds nothing, so it is not a role at all`);
  }
});

test("role.assign belongs to super_admin alone", () => {
  // Privilege escalation by hand-editing a document is the failure this prevents.
  for (const role of ADMIN_ROLES) {
    const held = capabilitiesFor([role]).has("role.assign");
    assert.equal(held, role === "super_admin", `${role} role.assign = ${held}`);
  }
});

test("money capabilities are not held by the roles that read data", () => {
  const money = ["payment.refund", "commission.manage"];
  for (const role of ["support_officer", "read_only_auditor", "verification_officer"]) {
    for (const capability of money) {
      assert.equal(
        capabilitiesFor([role]).has(capability),
        false,
        `${role} must not hold ${capability}`
      );
    }
  }
});

// --- the two refusals beyond capability ----------------------------------------------------------

test("evidence access needs a capability AND a purpose AND is never self-access", () => {
  const investigator = { uid: "inv", admin: true, adminRoles: ["dispute_investigator"] };

  const ok = evidenceAccessFor(investigator, "dispute_evidence", "subject_1", "dispute_123");
  assert.equal(ok.ok, true);

  // No purpose reference: "just browsing" is the shape this refuses.
  const noPurpose = evidenceAccessFor(investigator, "dispute_evidence", "subject_1", "   ");
  assert.equal(noPurpose.ok, false);
  assert.equal(noPurpose.reason, "NO_PURPOSE");

  // Self-access: an administrator cannot audit-proof their own account.
  const self = evidenceAccessFor(investigator, "dispute_evidence", "inv", "dispute_123");
  assert.equal(self.ok, false);
  assert.equal(self.reason, "SELF_ACCESS");

  // And a role without the capability cannot reach the record even with a purpose.
  const support = { uid: "s", admin: true, adminRoles: ["support_officer"] };
  const denied = evidenceAccessFor(support, "kyc_document", "subject_1", "ticket_1");
  assert.equal(denied.ok, false);
});

test("passing a token where an actor is expected fails CLOSED, not open, and says which", () => {
  // The trap this pins: `canAccessEvidence` takes an AdminActor (`roles`), while a callable holds a token
  // (`adminRoles`). Mixing them returns NO_ROLE -- a legitimate investigator is denied, and the message
  // reads as a provisioning bug, so the caller debugs the wrong thing. `evidenceAccessFor` accepts both.
  const token = { uid: "inv", admin: true, adminRoles: ["dispute_investigator"] };
  const actor = { uid: "inv", roles: ["dispute_investigator"] };

  // The raw function refuses the token shape (fails closed, not open)...
  assert.equal(canAccessEvidence(token, "dispute_evidence", "s", "d").ok, false);
  // ...and the token-aware one grants, matching what the actor shape gets.
  assert.equal(evidenceAccessFor(token, "dispute_evidence", "s", "d").ok, true);
  assert.equal(evidenceAccessFor(actor, "dispute_evidence", "s", "d").ok, true);
  // An explicit actor is never reinterpreted as a token.
  assert.equal(evidenceAccessFor({ uid: "x", roles: [] }, "dispute_evidence", "s", "d").reason, "NO_ROLE");
});

test("nobody edits their own roles, and only super_admin confers super_admin", () => {
  // `canChangeRoles` takes an AdminActor (`roles`), not a token (`adminRoles`). Built with
  // `actorFromToken` here so the test goes through the same resolver the callables use.
  const superActor = actorFromToken({ uid: "su", admin: true, adminRoles: ["super_admin"] });
  assert.equal(canChangeRoles(superActor, "su", ["super_admin"]).reason, "SELF_EDIT");
  assert.equal(canChangeRoles(superActor, "other", ["super_admin"]).ok, true);

  // A lesser administrator cannot mint a super_admin -- and cannot reach the capability at all.
  const verification = actorFromToken({ uid: "v", admin: true, adminRoles: ["verification_officer"] });
  const escalate = canChangeRoles(verification, "other", ["super_admin"]);
  assert.equal(escalate.ok, false);

  // A bare admin claim (pre-migration) resolves to the full grant set, so it CAN confer -- which is the
  // existing behaviour and must not change underneath an operator mid-deploy.
  const legacy = actorFromToken({ uid: "l", admin: true });
  assert.equal(canChangeRoles(legacy, "other", ["super_admin"]).ok, true);
});

test("authorize reports WHY, so a refusal can be acted on", () => {
  assert.equal(authorize({ uid: "", roles: [] }, "user.read").reason, "NO_ROLE");
  assert.equal(authorize({ uid: "u", roles: [] }, "user.read").reason, "NO_ROLE");
  assert.equal(authorize({ uid: "u", roles: ["nonsense"] }, "user.read").reason, "UNKNOWN_ROLE");
  assert.equal(authorize({ uid: "u", roles: ["support_officer"] }, "payment.refund").reason, "NOT_GRANTED");
  assert.equal(can({ uid: "u", roles: ["support_officer"] }, "user.read"), true);
});
