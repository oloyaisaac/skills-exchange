import test from "node:test";
import assert from "node:assert/strict";

const { containsWholeTerm, screenForProhibitedServices, foldText, PROHIBITED_TERMS, PROHIBITED_RULES } =
  await import("../lib/prohibitedServices.js");

test("GAP-009: a whole term is caught in the middle of a sentence", () => {
  assert.equal(containsWholeTerm("bring a pistol to the site", "pistol"), true);
  assert.equal(containsWholeTerm("pistol", "pistol"), true);
});

test("GAP-009: a term glued to another word is NOT a match -- it is a different word", () => {
  // The false positives that make a filter get disabled. Both are real listings.
  assert.equal(containsWholeTerm("grenadefree paint finish", "grenade"), false);
  assert.equal(containsWholeTerm("pistolwhip fitness class", "pistol"), false);
  // NB "rifle through paperwork" is NOT in this list on purpose: `rifle` really is a standalone word
  // there, so matching it is correct. Writing the test the other way is a test that encodes the
  // author's optimism rather than the rule.
  assert.equal(containsWholeTerm("gunmetal grey gate", "gun"), false);
});

test("GAP-009: punctuation on either side IS a boundary", () => {
  // A matcher that accepts only a space as a boundary refuses these on the rules side while the
  // policy allows them -- or, written the other way round, allows them here while the policy
  // refuses them. Both are bugs; this pins the policy side.
  for (const text of ["I need a pistol?", "(pistol)", "buy pistol, thanks", "Bring a pistol.", "pistol!"]) {
    assert.equal(containsWholeTerm(text, "pistol"), true, `${text} must match`);
  }
});

test("GAP-009: an accent does not defeat the policy", () => {
  // Without NFD folding a poster types `pístol` and the policy never sees it.
  for (const spelling of ["pístol", "PÍSTOL", "pistól"]) {
    assert.equal(containsWholeTerm(`selling a ${spelling}`, "pistol"), true, `${spelling} must match`);
    assert.equal(screenForProhibitedServices({ title: `selling a ${spelling}` }).kind, "REFUSE");
  }
  assert.equal(foldText("PÍSTOL"), "pistol");
});

test("GAP-009: the deferred apostrophe defeats it, and that is a recorded limitation not a silent one", () => {
  // `bushmeat's` folds to `bushmeat's`; the `'` is not a letter so the boundary is satisfied and it
  // matches. Asserted so a future change to the boundary rule cannot quietly change this answer.
  assert.equal(containsWholeTerm("bushmeat's coming through", "bushmeat"), true);
});

test("GAP-009: title OR description is enough to refuse", () => {
  assert.equal(screenForProhibitedServices({ title: "Selling a pistol", description: "Barely used" }).kind, "REFUSE");
  assert.equal(screenForProhibitedServices({ title: "General errands", description: "also a machete" }).kind, "REFUSE");
  assert.equal(screenForProhibitedServices({ title: "Fix my leaking tap", description: "Kitchen sink" }).kind, "ALLOW");
});

test("GAP-009: an empty or untidy document is allowed, not crashed on", () => {
  for (const input of [{}, { title: "" }, { title: 42 }, { description: null }, { title: "   " }]) {
    assert.equal(screenForProhibitedServices(input).kind, "ALLOW", JSON.stringify(input));
  }
});

test("GAP-009: the decision names the category and the term, for the operator", () => {
  const decision = screenForProhibitedServices({ title: "selling a rifle" });
  assert.equal(decision.kind, "REFUSE");
  assert.equal(decision.category, "weapons");
  assert.equal(decision.matchedTerm, "rifle");
  assert.ok(decision.message.length > 0, "a refusal must say something a person can read");
});

test("GAP-009: every term in the policy is lowercase and unaccented, or it can never match", () => {
  // A term with a capital or an accent would never fire, because the haystack is folded. This is a
  // policy-integrity test, not a formatting preference.
  for (const term of PROHIBITED_TERMS) {
    assert.equal(term, foldText(term), `term "${term}" is not in folded form and can never match`);
  }
});

test("GAP-009: every rule has a category, a non-empty message and at least one term", () => {
  for (const rule of PROHIBITED_RULES) {
    assert.ok(rule.terms.length > 0, `${rule.category} has no terms`);
    assert.ok(rule.message.trim().length > 0, `${rule.category} has no message`);
  }
});

test("GAP-009: screening is deterministic -- the same input gives the same term", () => {
  const first = screenForProhibitedServices({ title: "pistol and rifle and grenade" });
  const second = screenForProhibitedServices({ title: "pistol and rifle and grenade" });
  assert.deepEqual(first, second);
});
