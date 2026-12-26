import test from "node:test";
import assert from "node:assert/strict";

import {
  buildSupportTicketContent,
  buildSupportTicketReply,
  canSupportOperatorTransition,
  isValidSupportRequestId,
  makeSupportTicketReference,
  normaliseSupportTicketReference,
  statusAfterCustomerReply,
  supportActionDocumentId,
  supportIdempotencyDocumentId,
  supportSequenceDocumentId,
} from "../lib/supportTickets.js";

const NOW = Date.UTC(2026, 10, 24, 12, 0, 0);

test("REM-132: a support ticket has a separate, readable reference and valid subject/body", () => {
  const result = buildSupportTicketContent({
    subject: "Please correct my account name",
    description: "My profile shows the wrong spelling and I need help correcting it.",
  });
  assert.equal(result.ok, true);
  assert.equal(result.content.subject, "Please correct my account name");
  assert.match(result.content.message, /wrong spelling/);
  const reference = makeSupportTicketReference(NOW, 0);
  assert.match(reference, /^SUP-261124-[2-9A-HJ-NP-Z]{3,}$/);
  assert.equal(normaliseSupportTicketReference(reference.toLowerCase()), reference);
  assert.equal(normaliseSupportTicketReference("BUG-261124-222"), null);
  assert.equal(normaliseSupportTicketReference("SUP-261124-100"), null);
});

test("REM-132: malformed, empty and over-long ticket content is refused", () => {
  for (const input of [
    {},
    { subject: "help", description: "Too short" },
    { subject: "x".repeat(121), description: "A".repeat(25) },
    { subject: "Valid subject", description: "A".repeat(4_001) },
    { subject: 42, description: "A sufficiently long description of this issue." },
  ]) {
    const result = buildSupportTicketContent(input);
    assert.equal(result.ok, false);
    assert.ok(result.problems.length > 0);
  }
});

test("REM-132: support text is redacted by the server before it can be stored", () => {
  const result = buildSupportTicketContent({
    subject: "Password reset request",
    description: "The error included Authorization: Bearer abcdefghijklmnopqrstuvwxyz012345 and then failed.",
  });
  assert.equal(result.ok, true);
  assert.doesNotMatch(result.content.message, /abcdefghijklmnopqrstuvwxyz012345/);
  assert.match(result.content.message, /redacted-token/);
});

test("REM-132: replies are bounded, sanitised, and require non-empty text", () => {
  assert.deepEqual(buildSupportTicketReply("  "), {
    ok: false,
    problems: ["Write a reply before sending it."],
  });
  assert.equal(buildSupportTicketReply("Thank you, the correction is now visible.").ok, true);
  assert.equal(buildSupportTicketReply("x".repeat(2_001)).ok, false);
});

test("REM-132: closed tickets are terminal for customers and operators", () => {
  assert.equal(statusAfterCustomerReply("OPEN"), "OPEN");
  assert.equal(statusAfterCustomerReply("WAITING_FOR_USER"), "OPEN");
  assert.equal(statusAfterCustomerReply("CLOSED"), null);
  assert.equal(statusAfterCustomerReply("FUTURE_STATUS"), null);
  assert.equal(canSupportOperatorTransition("OPEN", "IN_PROGRESS"), true);
  assert.equal(canSupportOperatorTransition("WAITING_FOR_USER", "CLOSED"), true);
  assert.equal(canSupportOperatorTransition("CLOSED", "OPEN"), false);
  assert.equal(canSupportOperatorTransition("CLOSED", "IN_PROGRESS"), false);
  assert.equal(canSupportOperatorTransition("OPEN", "UNKNOWN"), false);
});

test("REM-132: idempotency keys are validated and are private, stable, and actor-scoped", () => {
  const request = "request_key_123456";
  assert.equal(isValidSupportRequestId(request), true);
  assert.equal(isValidSupportRequestId("short"), false);
  assert.equal(isValidSupportRequestId("bad/key/with/slash"), false);
  const key = supportIdempotencyDocumentId("owner_uid_1", request);
  assert.equal(key, supportIdempotencyDocumentId("owner_uid_1", request));
  assert.notEqual(key, supportIdempotencyDocumentId("owner_uid_2", request));
  assert.match(key, /^[a-f0-9]{64}$/);
  assert.equal(supportActionDocumentId("owner_uid_1", request, "CUSTOMER"), `customer_${key}`);
  assert.notEqual(
    supportActionDocumentId("owner_uid_1", request, "CUSTOMER"),
    supportActionDocumentId("owner_uid_1", request, "OPERATOR")
  );
});

test("REM-132: support references use a UTC daily sequence bucket", () => {
  assert.equal(supportSequenceDocumentId(NOW), "261124");
  assert.throws(() => supportSequenceDocumentId(-1), /non-negative safe integer/);
});
