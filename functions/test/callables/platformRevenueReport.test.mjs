/**
 * D-2026-11-24-48: platform revenue is reported per stream, and history is not invented.
 *
 * Before this, `platform_fees` had one writer and no reader -- the platform could not answer "how much
 * commission did we earn", which is the first question the approved policy's two-revenue-stream design
 * exists to answer.
 */
import test from "node:test";
import assert from "node:assert/strict";

import { FakeFirestore, loadBackendWithFakeFirestore, errorCodeAndDetails } from "../support/fakeFirestore.mjs";
import { Timestamp } from "firebase-admin/firestore";

const ADMIN = { auth: { uid: "admin_1", token: { uid: "admin_1", admin: true, firebase: { sign_in_second_factor: "phone" }, roles: ["admin"] } } };
const NOBODY = { auth: { uid: "resident_1", token: { uid: "resident_1" } } };

const refused = (p) => p.then(() => null, (e) => e);

test("platformRevenueReport: the two streams are reported separately, as the policy requires", async () => {
  const { lib } = await loadBackendWithFakeFirestore(new FakeFirestore({}));
  const report = await lib.getPlatformRevenueReport.run({ period: "2026-11" }, ADMIN);
  assert.equal(report.period, "2026-11");
  assert.equal(report.currency, "UGX");
  // An empty month is zeroes, not an error -- and the shape is stable so a dashboard can render it.
  assert.equal(report.commissionUgx, 0);
  assert.equal(report.maintenanceUgx, 0);
  assert.equal(report.totalPlatformRevenueUgx, 0);
  assert.equal(report.entryCount, 0);
});

test("platformRevenueReport: an invalid period is refused rather than defaulted", async () => {
  const { lib } = await loadBackendWithFakeFirestore(new FakeFirestore({}));
  for (const period of ["2026", "2026-13x", "November", "", 2026]) {
    // An empty string is REFUSED, not treated as "no period supplied". Only an ABSENT (or null) value
    // falls back to the current month. My first version of this test assumed the opposite and failed on
    // `""`, which is the stricter behaviour and the right one: a caller that sends a period and gets a
    // different month's report back has been silently misled, and a blank form field is a caller that
    // sent a period.
    //
    // `2026` (a NUMBER) is in this list because it exposed a real defect in the callable: the original
    // check tested only `typeof period === "string"`, so a numeric period fell through to the default
    // and returned the CURRENT month with no error -- a number that looked accepted and a report that
    // answered a different question. Fixed in the callable, and pinned here.
    const error = await refused(lib.getPlatformRevenueReport.run({ period }, ADMIN));
    assert.ok(error, `${JSON.stringify(period)} must be refused`);
    assert.match(errorCodeAndDetails(error).code, /invalid-argument/);
  }
  // Absent really does default, so the loop above is about malformed input and not about the field
  // being mandatory.
  const { lib: lib2 } = await loadBackendWithFakeFirestore(new FakeFirestore({}));
  const dflt = await lib2.getPlatformRevenueReport.run({}, ADMIN);
  assert.match(dflt.period, /^\d{4}-\d{2}$/);
});

test("platformRevenueReport: an unauthenticated caller is refused", async () => {
  const { lib } = await loadBackendWithFakeFirestore(new FakeFirestore({}));
  const error = await refused(lib.getPlatformRevenueReport.run({ period: "2026-11" }, { auth: undefined }));
  assert.ok(error);
  assert.match(errorCodeAndDetails(error).code, /unauthenticated/);
});

test("platformRevenueReport: a caller without payment.read is refused", async () => {
  // Revenue is financial data. The capability gate is the same one the refund lookup uses, so an
  // operator who cannot read payments cannot read the platform's income either.
  const { lib } = await loadBackendWithFakeFirestore(new FakeFirestore({}));
  const error = await refused(lib.getPlatformRevenueReport.run({ period: "2026-11" }, NOBODY));
  assert.ok(error, "a non-admin must not read platform revenue");
});

// The month window is enforced in memory (a single `>=` bound plus `orderBy`, with the upper edge
// filtered), so the boundary is the thing most likely to rot silently. A December report that includes
// a January entry overstates revenue and nothing else in the system would notice.
test("platformRevenueReport: the month window excludes adjacent months", async () => {
  // `recordedAt` is written by the server as a real Timestamp, so the fixture must be one too. A plain
  // number would still pass the in-memory filter and hide a mismatch between what production writes and
  // what the report reads.
  const at = (iso) => Timestamp.fromMillis(Date.parse(iso));
  const entry = (commissionUgx, maintenanceUgx, recordedAt) => ({
    platformFeeUgx: commissionUgx + maintenanceUgx,
    commissionUgx,
    maintenanceUgx,
    recordedAt,
  });

  const db = new FakeFirestore({
    platform_fees: {
      d_early: entry(500, 500, at("2026-11-30T23:59:59.999Z")),
      d_first: entry(500, 500, at("2026-12-01T00:00:00.000Z")),
      d_last: entry(700, 300, at("2026-12-31T23:59:59.999Z")),
      d_next: entry(900, 900, at("2027-01-01T00:00:00.000Z")),
    },
  });
  const { lib } = await loadBackendWithFakeFirestore(db);
  const out = await lib.getPlatformRevenueReport.run({ period: "2026-12" }, ADMIN);

  assert.equal(out.entryCount, 2, "only the two December entries are counted");
  assert.equal(out.commissionUgx, 1_200);
  assert.equal(out.maintenanceUgx, 800);
  assert.equal(out.totalPlatformRevenueUgx, 2_000);
  assert.equal(out.unsplitLegacyUgx, 0);
});

// A capped read is a PARTIAL month, and saying so is the difference between a report an accountant can
// use and one that quietly presents part of a month as the whole of it.
//
// This pins the BEHAVIOUR, not one expression: sabotaging the callable to measure the filtered entries
// instead of the raw page did not fail this test, because with ascending order the out-of-window rows
// sort last and never enter a full page. The assertion is still worth having -- it is the only thing
// that would catch a future ordering change turning a capped month into a "complete" one.
test("platformRevenueReport: a capped page is reported as truncated", async () => {
  const at = (iso) => Timestamp.fromMillis(Date.parse(iso));
  const entry = (recordedAt) => ({ platformFeeUgx: 10, commissionUgx: 5, maintenanceUgx: 5, recordedAt });
  const rows = {};
  for (let i = 0; i < 5_000; i += 1) {
    rows[`w${i}`] = entry(at("2026-12-01T00:00:00.000Z"));
  }
  // A 5 001st row past the window: the page is full, the filtered count is 5 000, and the month is
  // still incomplete because the cap stopped the scan before the month ended.
  rows.jan = entry(at("2027-01-01T00:00:00.000Z"));

  const { lib } = await loadBackendWithFakeFirestore(new FakeFirestore({ platform_fees: rows }));
  const out = await lib.getPlatformRevenueReport.run({ period: "2026-12" }, ADMIN);

  assert.equal(out.truncated, true, "a full page means the month may be incomplete");
  assert.equal(out.entryCount, 5_000);
});
