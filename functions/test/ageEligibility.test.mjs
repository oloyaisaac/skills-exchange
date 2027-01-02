import test from "node:test";
import assert from "node:assert/strict";

const {
  decideAgeEligibility,
  decideRegistrationAge,
  AGE_POLICY_VERSION,
  MINIMUM_WORK_AGE_YEARS,
  MAX_PLAUSIBLE_AGE_YEARS,
} = await import("../lib/ageEligibility.js");

const on = (y, m, d) => Date.UTC(y, m - 1, d);
const at = (dob, now, adultConfirmed = true) => decideAgeEligibility({ dateOfBirth: dob, now, adultConfirmed });

test("GAP-008: exactly 18 today is allowed, one day short is not", () => {
  // The boundary lesson from the first draft of this policy: "year - year" reads a 17-year-old born
  // later in the year as 18. These two cases are one day apart and must give different answers.
  assert.equal(at("2008-06-15", on(2026, 6, 15)).kind, "ALLOW");
  const dayShort = at("2008-06-16", on(2026, 6, 15));
  assert.equal(dayShort.kind, "REFUSE");
  assert.equal(dayShort.reason, "UNDERAGE");
});

test("GAP-008: the day BEFORE the birthday is refused, the day OF is allowed, in every month", () => {
  // A boundary test on one month can pass with a comparison that is wrong by a month.
  for (let month = 1; month <= 12; month += 1) {
    const dob = `2008-${String(month).padStart(2, "0")}-15`;
    const dayBefore = Date.UTC(2026, month - 1, 14);
    const birthday = Date.UTC(2026, month - 1, 15);
    assert.equal(at(dob, dayBefore).kind, "REFUSE", `month ${month}: the day before must be refused`);
    assert.equal(at(dob, birthday).kind, "ALLOW", `month ${month}: the birthday itself must be allowed`);
  }
});

test("GAP-008: a 29 February birthday is handled in non-leap years without admitting a minor early", () => {
  // 2026 is not a leap year, so there is no 29 February. Treating 28 February as the birthday makes
  // the person a day older than they are -- in the direction that admits a minor.
  const dob = "2008-02-29";
  const feb28 = at(dob, on(2026, 2, 28));
  assert.equal(feb28.kind, "REFUSE", "28 February in a non-leap year is still a day short");
  assert.equal(feb28.reason, "UNDERAGE");
  assert.equal(at(dob, on(2026, 3, 1)).kind, "ALLOW", "1 March is the first day they are 18");
  // ...and in a leap year the actual birthday works.
  assert.equal(at(dob, on(2028, 2, 29)).kind, "ALLOW");
  assert.equal(at(dob, on(2028, 2, 28)).kind, "ALLOW", "they were already 20 by then");
});

test("GAP-008: the century leap rule is applied where it can actually change an answer", () => {
  // 1900 is NOT a leap year (divisible by 100, not by 400) and 2000 IS. No birth year gives an 18th
  // birthday in a century year, so the case is constructed where the rule genuinely bites: somebody
  // born on 29 February 1880 turns 20 in 1900, and their birthday does not exist that year.
  assert.equal(at("1880-02-29", on(1900, 2, 28)).ageYears, 19, "1900 has no 29 February: still 19");
  assert.equal(at("1880-02-29", on(1900, 3, 1)).ageYears, 20, "1 March is the boundary in a non-leap century");
  // 2000 IS a leap year, so the real birthday exists and 29 February counts.
  assert.equal(at("1980-02-29", on(2000, 2, 29)).ageYears, 20);
  assert.equal(at("1980-02-29", on(2000, 2, 28)).ageYears, 19, "the day before is still 19");
});

test("GAP-008: an implausible or placeholder date is refused, not accepted", () => {
  // 1900-01-01 is the classic "field must be filled" placeholder. Accepting it as a 126-year-old
  // worker is how a bypass looks.
  const placeholder = at("1900-01-01", on(2026, 6, 15));
  assert.equal(placeholder.kind, "REFUSE");
  assert.equal(placeholder.reason, "IMPLAUSIBLE_DATE");
  // Just inside the plausibility bound is still allowed.
  assert.equal(at("1920-01-02", on(2026, 6, 15)).kind, "ALLOW");
});

test("GAP-008: a date in the future is refused", () => {
  const future = at("2030-01-01", on(2026, 6, 15));
  assert.equal(future.kind, "REFUSE");
  assert.equal(future.reason, "IMPLAUSIBLE_DATE");
});

test("GAP-008: malformed input is refused and never throws", () => {
  const cases = [
    "not-a-date", "", "   ", "15/06/2008", "2008-6-15", "2008-13-01", "2008-02-30", "2008-00-10",
    "2008-01-32", "20080615", "2008-06-15T00:00:00Z", null, undefined, 42, {}, [],
  ];
  for (const value of cases) {
    const decision = decideAgeEligibility({ dateOfBirth: value, now: on(2026, 6, 15), adultConfirmed: true });
    assert.equal(decision.kind, "REFUSE", `${JSON.stringify(value)} must be refused`);
    assert.ok(["MISSING", "MALFORMED"].includes(decision.reason), `${JSON.stringify(value)} -> ${decision.reason}`);
  }
});

test("GAP-008: a 30 February does not silently become 2 March", () => {
  // `new Date("2008-02-30")` rolls over; a parser that trusts it would read a different birthday,
  // and in the year a person turns 18 that is the whole decision.
  assert.equal(at("2008-02-30", on(2026, 6, 15)).reason, "MALFORMED");
});

test("GAP-008: the affirmation alone is never enough, and its absence refuses", () => {
  // An adult date with no affirmation is still a refusal: nobody was asked, so nobody confirmed.
  for (const confirmed of [undefined, false, "true", 1, null]) {
    const decision = decideAgeEligibility({ dateOfBirth: "1990-01-01", now: on(2026, 6, 15), adultConfirmed: confirmed });
    assert.equal(decision.kind, "REFUSE", `adultConfirmed=${JSON.stringify(confirmed)}`);
    assert.equal(decision.reason, "NOT_CONFIRMED");
  }
  // ...and an affirmation with no date is also a refusal, from the other side.
  assert.equal(decideAgeEligibility({ dateOfBirth: "", now: on(2026, 6, 15), adultConfirmed: true }).reason, "MISSING");
});

test("GAP-008: a clearly adult worker is allowed and the reported age is right", () => {
  const decision = at("1990-03-20", on(2026, 6, 15));
  assert.equal(decision.kind, "ALLOW");
  assert.equal(decision.ageYears, 36, "36, not 37 -- the birthday has passed in March");
  const beforeBirthday = at("1990-12-20", on(2026, 6, 15));
  assert.equal(beforeBirthday.ageYears, 35, "birthday still to come this year");
});

test("GAP-008: the constants are what the messages claim", () => {
  assert.equal(MINIMUM_WORK_AGE_YEARS, 18);
  assert.equal(MAX_PLAUSIBLE_AGE_YEARS, 120);
});

// ================== GAP-008 AC2: the confirmation captured at registration ==================
// These cover the shape that decides whether a resident may transact at all. The failure they guard
// is asymmetric: admitting somebody who never affirmed is a safety defect, while refusing somebody
// who did is an annoyance. So every unknown resolves to a refusal, and the tests say so.

const reg = (over = {}) =>
  decideRegistrationAge({
    adultConfirmed: true,
    confirmedAt: 1_000,
    policyVersion: AGE_POLICY_VERSION,
    now: 2_000,
    ...over,
  });

test("GAP-008: a complete, current affirmation is accepted", () => {
  const decision = reg();
  assert.equal(decision.kind, "ALLOW");
  assert.equal(decision.confirmedAt, 1_000);
});

test("GAP-008: no affirmation is a refusal, and says what to do", () => {
  for (const value of [undefined, null, false, "true", 1, {}]) {
    const decision = reg({ adultConfirmed: value });
    assert.equal(decision.kind, "REFUSE", `adultConfirmed=${JSON.stringify(value)} must refuse`);
    assert.equal(decision.reason, "MISSING");
  }
});

test("GAP-008: an affirmation with no timestamp cannot be relied on", () => {
  // This is the difference between "we have a record" and "we have a claim". A boolean with no
  // recorded time is not evidence that anything was confirmed.
  for (const value of [undefined, null, 0, -1, "1000", NaN]) {
    const decision = reg({ confirmedAt: value });
    assert.equal(decision.kind, "REFUSE", `confirmedAt=${value} must refuse`);
  }
});

test("GAP-008: a timestamp in the future is a forgery or a skewed clock, and is refused", () => {
  assert.equal(reg({ confirmedAt: 2_001 }).kind, "REFUSE");
  // ...and exactly now is fine: the boundary is exclusive.
  assert.equal(reg({ confirmedAt: 2_000 }).kind, "ALLOW");
});

test("GAP-008: an affirmation against an older policy must be made again", () => {
  const decision = reg({ policyVersion: "2020-01-01" });
  assert.equal(decision.kind, "REFUSE");
  assert.equal(decision.reason, "STALE_POLICY");
  // The message tells the person what to do rather than implying they did something wrong.
  assert.match(decision.message, /confirm again/i);
});

test("GAP-008: a missing or malformed policy version is a refusal, never a pass", () => {
  for (const value of [undefined, null, "", "   ", 42, {}]) {
    assert.equal(reg({ policyVersion: value }).kind, "REFUSE", `policyVersion=${value} must refuse`);
  }
});

test("GAP-008: this function does not pretend to measure age", () => {
  // There is no date of birth at registration (AC4 forbids collecting one), so no age can be
  // computed. -1 rather than 18 or 0: a caller that needs an age must go to the KYC path, and a
  // fabricated number would let a future caller believe this measured something it did not.
  const decision = reg();
  assert.equal(decision.kind, "ALLOW");
  assert.equal(decision.ageYears, -1);
});
