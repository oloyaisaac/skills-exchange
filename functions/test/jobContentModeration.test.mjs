import test from "node:test";
import assert from "node:assert/strict";

const { moderationVerdict, MODERATED_FIELDS } = await import("../lib/jobContentModeration.js");

const NOW = 1_800_000_000_000;

test("GAP-009: a clean job is left completely untouched", () => {
  const v = moderationVerdict({ title: "Fix my leaking tap", description: "Kitchen sink drips." }, NOW);
  assert.equal(v.refused, false);
  assert.equal(v.patch, null, "an allowed job must not be written to at all");
});

test("GAP-009: a prohibited term in the TITLE is refused", () => {
  const v = moderationVerdict({ title: "Selling a pistol", description: "Barely used." }, NOW);
  assert.equal(v.refused, true);
  assert.equal(v.category, "weapons");
  assert.equal(v.matchedTerm, "pistol");
});

test("GAP-009: a prohibited term only in the DESCRIPTION is still refused", () => {
  // The benign version is usually in the title; the prohibited part is what the description was
  // trying not to lead with. Scanning only the title passes this.
  const v = moderationVerdict({ title: "General errands", description: "Also need a machete delivered." }, NOW);
  assert.equal(v.refused, true);
  assert.equal(v.category, "weapons");
});

test("GAP-009: the accent the RULES cannot catch IS caught here -- this is why the trigger exists", () => {
  for (const spelling of ["pístol", "pistól", "PÍSTOL"]) {
    const v = moderationVerdict({ title: `selling a ${spelling}`, description: "" }, NOW);
    assert.equal(v.refused, true, `${spelling} must be refused by the backstop`);
    assert.equal(v.category, "weapons");
  }
});

test("GAP-009: a term glued to another word does NOT match, in either layer", () => {
  // The false positives that get a filter disabled.
  assert.equal(moderationVerdict({ title: "grenadefree paint finish" }, NOW).refused, false);
  assert.equal(moderationVerdict({ title: "pistolwhip fitness class" }, NOW).refused, false);
  // ...and a real hit inside a sentence is still found.
  assert.equal(moderationVerdict({ title: "Bring a pistol." }, NOW).refused, true);
});

test("GAP-009: an ALREADY-refused job is not re-decided, so a retry is idempotent", () => {
  // Triggers are retried, and an operator may have refused it for their own reason; overwriting that
  // reason with ours would lose why a person decided it.
  const v = moderationVerdict(
    {
      title: "Selling a pistol",
      moderationStatus: "REFUSED",
      moderationCategory: "weapons",
      moderationReason: "operator: reported by 3 users",
    },
    NOW
  );
  assert.equal(v.refused, true);
  assert.equal(v.patch, null, "a decided job must not be rewritten");
  assert.equal(v.category, "weapons");
});

test("GAP-009: the patch marks the job invisible and records who decided", () => {
  const v = moderationVerdict({ title: "Cocaine delivery" }, NOW);
  assert.equal(v.patch.moderationStatus, "REFUSED");
  assert.equal(v.patch.moderationCategory, "drugs");
  assert.equal(v.patch.isVisible, false, "a refused job must not be visible on the board");
  assert.equal(v.patch.moderationDecidedBy, "policy");
  assert.equal(v.patch.moderationDecidedAt, NOW);
});

test("GAP-009: a missing or untidy document is allowed, not crashed on", () => {
  for (const doc of [null, undefined, {}, { title: "" }, { title: 42 }, { description: null }]) {
    assert.equal(moderationVerdict(doc, NOW).refused, false, JSON.stringify(doc));
  }
});

test("GAP-009: every moderated field is actually consulted", () => {
  // Guards against an edit that adds a field to MODERATED_FIELDS but forgets to read it.
  for (const field of MODERATED_FIELDS) {
    const v = moderationVerdict({ [field]: "selling a rifle" }, NOW);
    assert.equal(v.refused, true, `field ${field} is not being scanned`);
  }
});
