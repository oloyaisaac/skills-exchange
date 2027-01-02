// REM-144 — "A dispute has no human-readable reference, so 'quote your reference' is impossible".
//
// The acceptance criterion is specific: a dispute must produce a reference an operator can take down
// over the phone. `caseReference.ts` registers `DISPUTE -> "DSP"` in an exhaustive compile-time map and
// is wired at `functions/src/index.ts:17653`. It had no dedicated test file: the alphabet, the UTC day
// bucket, the sequence rollover, the prefix rules and the normaliser were reached only indirectly through
// `disputeWorkflow` and `supportTickets`, which left two throw branches and the whole normaliser
// under-exercised (measured branch coverage 65.22%).
//
// NO PRODUCTION CODE WAS CHANGED FOR THIS FILE. Every assertion describes behaviour that already exists.

import test from "node:test";
import assert from "node:assert/strict";

import {
  CASE_REFERENCE_ALPHABET,
  CASE_REFERENCE_KINDS,
  CASE_REFERENCE_MAX_SUFFIX_LENGTH,
  CASE_REFERENCE_RULES,
  caseReferenceDay,
  makeCaseReference,
  makeCaseReferenceFor,
  normalizeCaseReference,
} from "../lib/caseReference.js";

// 2026-11-24T12:00:00Z — the date the existing dispute and support suites use.
const NOW = Date.UTC(2026, 10, 24, 12, 0, 0);

test("REM-144: a dispute reference is dictatable — no character can be confused over a phone", () => {
  const reference = makeCaseReferenceFor("DISPUTE", NOW, 0);

  // The DSP prefix is what an operator recognises as a dispute rather than a bug or a ticket.
  assert.match(reference, /^DSP-261124-/);
  // The alphabet must exclude the pairs people hear wrongly: zero/oh and one/ell/eye.
  for (const ambiguous of ["0", "O", "1", "I", "L"]) {
    assert.equal(CASE_REFERENCE_ALPHABET.includes(ambiguous), false, `${ambiguous} must not be in the alphabet`);
  }
  // The day bucket is UTC, so the same receipt renders identically on every device.
  assert.equal(caseReferenceDay(NOW), "261124");
});

test("REM-144: the day bucket is UTC and zero-padded, not local time", () => {
  // 2026-01-05T23:30:00Z is still the 5th in UTC even where local time has rolled over.
  assert.equal(caseReferenceDay(Date.UTC(2026, 0, 5, 23, 30, 0)), "260105");
  assert.equal(caseReferenceDay(Date.UTC(2026, 0, 6, 0, 0, 0)), "260106");
  assert.equal(caseReferenceDay(0), "700101");
});

test("REM-144: an unusable clock value throws instead of minting a nonsense reference", () => {
  // A reference is the only handle a person has on their own case. A silent fallback would mint a
  // duplicate or an unquotable one, so the formatter refuses at the boundary.
  for (const bad of [-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, "1700000000000", null, undefined]) {
    assert.throws(() => caseReferenceDay(bad), /non-negative safe integer/, `caseReferenceDay(${String(bad)})`);
  }
  // Beyond the representable date range the Date object is invalid, and that must throw too rather
  // than emit "NaNNaNNaN" into a reference.
  assert.throws(() => caseReferenceDay(Number.MAX_SAFE_INTEGER), /outside the supported date range/);
});

test("REM-144: the prefix is validated, so a malformed one cannot reach a reference", () => {
  assert.match(makeCaseReference("  dsp  ", NOW, 0), /^DSP-261124-/);
  for (const bad of ["", "D", "DSPX", "D5P", "D-P", "DSP1"]) {
    assert.throws(() => makeCaseReference(bad, NOW, 0), /two or three ASCII letters/, `prefix ${JSON.stringify(bad)}`);
  }
});

test("REM-144: a sequence is rendered in the alphabet, padded, and never silently widened", () => {
  // Sequence 0 pads to the minimum width with the first alphabet character, matching `supportTickets`'
  // SUP rendering. The pad is PREPENDED, so sequence 1 is "223", not "333" — the suffix is base-31 over
  // the safe alphabet, not a decimal counter.
  const width = CASE_REFERENCE_ALPHABET.length;
  assert.equal(makeCaseReference("DSP", NOW, 0), "DSP-261124-222");
  assert.equal(makeCaseReference("DSP", NOW, 1), "DSP-261124-223");
  assert.equal(makeCaseReference("DSP", NOW, width - 1).split("-")[2], `22${CASE_REFERENCE_ALPHABET[width - 1]}`);

  // The suffix grows past the three-character pad only when the sequence needs a fourth character.
  assert.equal(makeCaseReference("DSP", NOW, width ** 3).split("-")[2].length, 4);

  // The maximum suffix is bounded, and the formatter must not claim to produce more than the
  // normaliser will accept — a reference that cannot be looked up is worse than none.
  const longest = makeCaseReference("DSP", NOW, Number.MAX_SAFE_INTEGER).split("-")[2];
  assert.ok(longest.length <= CASE_REFERENCE_MAX_SUFFIX_LENGTH);

  for (const bad of [-1, 1.5, Number.NaN, "7", null]) {
    assert.throws(() => makeCaseReference("DSP", NOW, bad), /non-negative safe integer/, `sequence ${String(bad)}`);
  }
});

test("REM-144: every registered case kind resolves to a readable prefix", () => {
  // The compile-time guard proves exhaustiveness, but this executes it: a kind added without a rule
  // must fail here rather than at the moment somebody files that case.
  assert.deepEqual([...CASE_REFERENCE_KINDS].sort(), ["BUG_REPORT", "DISPUTE", "IMPROVEMENT_SUGGESTION", "SUPPORT_TICKET"]);
  for (const kind of CASE_REFERENCE_KINDS) {
    assert.ok(CASE_REFERENCE_RULES[kind], `no rule for ${kind}`);
  }

  assert.match(makeCaseReferenceFor("SUPPORT_TICKET", NOW, 0), /^SUP-261124-/);
  assert.match(makeCaseReferenceFor("IMPROVEMENT_SUGGESTION", NOW, 0), /^IDE-261124-/);
  // Bug reports are category-prefixed, so the category is required rather than optional.
  assert.match(makeCaseReferenceFor("BUG_REPORT", NOW, 0, "DISPLAY"), /^DIS-261124-/);
  assert.throws(() => makeCaseReferenceFor("BUG_REPORT", NOW, 0), /requires a category/);
  assert.throws(() => makeCaseReferenceFor("BUG_REPORT", NOW, 0, "   "), /requires a category/);
});

test("REM-144: an operator's typed reference is normalised exactly, and never guessed", () => {
  const issued = makeCaseReferenceFor("DISPUTE", NOW, 7);

  // Case and surrounding whitespace are not meaningful over a phone; they are normalised.
  assert.equal(normalizeCaseReference(issued.toLowerCase()), issued);
  assert.equal(normalizeCaseReference(`  ${issued}  `), issued);
  assert.equal(normalizeCaseReference(issued, "DSP"), issued);
  assert.equal(normalizeCaseReference(issued, "dsp"), issued);

  // A different case kind must not be accepted as a dispute even if the shape matches.
  assert.equal(normalizeCaseReference(makeCaseReferenceFor("SUPPORT_TICKET", NOW, 7), "DSP"), null);
  // A reference containing a character the alphabet excludes is a mis-hearing, not a near match.
  assert.equal(normalizeCaseReference("DSP-261124-000"), null);
  assert.equal(normalizeCaseReference("DSP-261124-OOO"), null);
  // Wrong field widths are refusals, not repairs.
  assert.equal(normalizeCaseReference("DSP-2611-222"), null);
  assert.equal(normalizeCaseReference("DSP-261124-22"), null);
  // A caller-supplied expected prefix is validated too, so a malformed filter cannot widen the match.
  assert.equal(normalizeCaseReference(issued, "DSPX"), null);
  // Non-strings are refused rather than coerced.
  for (const bad of [null, undefined, 7, {}, [issued]]) {
    assert.equal(normalizeCaseReference(bad), null, `normalizeCaseReference(${String(bad)})`);
  }
});

test("REM-144: a reference is an identifier, not a capability", () => {
  // The module's own contract says references are never authorization tokens. Assert the generator
  // emits nothing that could be mistaken for one: no uid, no secret, no hash — just prefix, date and
  // a sequence over the safe alphabet.
  const reference = makeCaseReferenceFor("DISPUTE", NOW, 12345);
  assert.match(reference, /^DSP-\d{6}-[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{1,11}$/);
  // Nothing derived from the caller's identity is present, because nothing identity-bearing is passed in.
  assert.equal(reference.includes("@"), false);
});
