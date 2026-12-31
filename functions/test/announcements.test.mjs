import test from "node:test";
import assert from "node:assert/strict";

import {
  announcementIdempotencyKey,
  MAX_ANNOUNCEMENT_DAYS,
  MAX_LIVE_ANNOUNCEMENTS,
  affectsPerson,
  announcementsFor,
  canAcknowledge,
  canWithdraw,
  isExpired,
  isLive,
  isScheduled,
  lifecycleLabel,
  validateAnnouncementDraft,
} from "../lib/announcements.js";

const NOW = 1_700_000_000_000;
const DAY = 86_400_000;

function draft(over = {}) {
  return {
    title: "Water points closed tomorrow",
    body: "The district water points are closed for repair tomorrow from 8am until 6pm.",
    priority: "IMPORTANT",
    audience: "EVERYONE",
    startsAt: NOW,
    endsAt: NOW + 2 * DAY,
    ...over,
  };
}

function record(over = {}) {
  return {
    announcementId: "ann-1",
    title: "Water points closed tomorrow",
    body: "The district water points are closed for repair tomorrow from 8am until 6pm.",
    priority: "IMPORTANT",
    audience: "EVERYONE",
    district: "",
    startsAt: NOW,
    endsAt: NOW + 2 * DAY,
    publishedBy: "admin-1",
    publishedAt: NOW,
    withdrawnAt: 0,
    withdrawnBy: "",
    withdrawalReason: "",
    ...over,
  };
}

const person = { uid: "u1", isWorker: false, isCustomer: true, district: "Kampala" };

// --- draft validation ------------------------------------------------------------------------------

test("a well-formed draft is accepted and trimmed", () => {
  const result = validateAnnouncementDraft(draft({ title: "  Water points  ", body: `  ${draft().body}  ` }), NOW);
  assert.equal(result.ok, true, result.ok ? "" : result.problems.join(" | "));
  assert.equal(result.announcement.title, "Water points");
  assert.equal(result.announcement.body, draft().body);
});

test("a body that says nothing is refused: 'update' is not an announcement", () => {
  const result = validateAnnouncementDraft(draft({ body: "Update" }), NOW);
  assert.equal(result.ok, false);
  assert.match(result.problems.join(" "), /tells the reader nothing/);
});

test("an announcement with no end date is refused, because it would become furniture", () => {
  const result = validateAnnouncementDraft(draft({ endsAt: undefined }), NOW);
  assert.equal(result.ok, false);
  assert.match(result.problems.join(" "), /end time is required/);
});

test("an end before the start is refused", () => {
  const result = validateAnnouncementDraft(draft({ startsAt: NOW + DAY, endsAt: NOW }), NOW);
  assert.equal(result.ok, false);
  assert.match(result.problems.join(" "), /end time must be after/);
});

test(`an announcement longer than ${MAX_ANNOUNCEMENT_DAYS} days is refused`, () => {
  const result = validateAnnouncementDraft(
    draft({ endsAt: NOW + (MAX_ANNOUNCEMENT_DAYS + 1) * DAY }),
    NOW
  );
  assert.equal(result.ok, false);
  assert.match(result.problems.join(" "), /at most 90 days/);
});

test("an end that has already passed is refused: nobody would see it", () => {
  const result = validateAnnouncementDraft(draft({ startsAt: NOW - 5 * DAY, endsAt: NOW - DAY }), NOW);
  assert.equal(result.ok, false);
  assert.match(result.problems.join(" "), /already passed/);
});

test("a DISTRICT announcement must name its district", () => {
  const result = validateAnnouncementDraft(draft({ audience: "DISTRICT" }), NOW);
  assert.equal(result.ok, false);
  assert.match(result.problems.join(" "), /must name its district/);
});

test("a district on a non-district announcement is refused rather than silently kept", () => {
  // Keeping it would let a later edit widen the audience without anyone noticing.
  const result = validateAnnouncementDraft(draft({ district: "Kampala" }), NOW);
  assert.equal(result.ok, false);
  assert.match(result.problems.join(" "), /Only a DISTRICT announcement/);
});

test("unknown priority and audience are refused, not coerced", () => {
  const result = validateAnnouncementDraft(draft({ priority: "URGENT", audience: "ALL" }), NOW);
  assert.equal(result.ok, false);
  assert.match(result.problems.join(" "), /Priority must be one of/);
  assert.match(result.problems.join(" "), /Audience must be one of/);
});

test("ISO date strings are accepted, since a console sends strings", () => {
  const result = validateAnnouncementDraft(
    draft({ startsAt: "2026-01-01T00:00:00Z", endsAt: "2026-01-03T00:00:00Z" }),
    Date.parse("2025-12-01T00:00:00Z")
  );
  assert.equal(result.ok, true, result.ok ? "" : result.problems.join(" | "));
});

// --- window and withdrawal --------------------------------------------------------------------------

test("live, scheduled and expired are three different facts", () => {
  const live = record();
  const scheduled = record({ startsAt: NOW + DAY });
  const expired = record({ endsAt: NOW - DAY, startsAt: NOW - 2 * DAY });

  assert.equal(isLive(live, NOW), true);
  assert.equal(isScheduled(live, NOW), false);

  assert.equal(isLive(scheduled, NOW), false);
  assert.equal(isScheduled(scheduled, NOW), true);

  assert.equal(isLive(expired, NOW), false);
  assert.equal(isExpired(expired, NOW), true);
});

test("the end is exclusive: at endsAt exactly, it is already over", () => {
  const r = record({ endsAt: NOW + DAY });
  assert.equal(isLive(r, NOW + DAY - 1), true);
  assert.equal(isLive(r, NOW + DAY), false);
});

test("withdrawal beats every window, because withdrawal is the emergency action", () => {
  const withdrawn = record({ withdrawnAt: NOW - 1, withdrawalReason: "Wrong district, reissued." });
  assert.equal(isLive(withdrawn, NOW), false);
  assert.equal(isScheduled(withdrawn, NOW), false);
  assert.equal(isExpired(withdrawn, NOW), false);
  assert.equal(lifecycleLabel(withdrawn, NOW), "Withdrawn");
});

test("a withdrawal reason has to say something", () => {
  assert.equal(canWithdraw("").ok, false);
  assert.equal(canWithdraw("typo").ok, false);
  const ok = canWithdraw("  Wrong district — reissued as a Kampala notice.  ");
  assert.equal(ok.ok, true);
  assert.equal(ok.reason, "Wrong district — reissued as a Kampala notice.");
});

// --- audience -------------------------------------------------------------------------------------

test("audience membership is decided by the server-supplied facts", () => {
  const workers = record({ audience: "WORKERS" });
  const customers = record({ audience: "CUSTOMERS" });
  assert.equal(affectsPerson(workers, { ...person, isWorker: true }), true);
  assert.equal(affectsPerson(workers, person), false);
  assert.equal(affectsPerson(customers, person), true);
  assert.equal(affectsPerson(customers, { ...person, isWorker: true, isCustomer: false }), false);
});

test("a district notice reaches only that district, and only if one is named", () => {
  const kampala = record({ audience: "DISTRICT", district: "Kampala" });
  assert.equal(affectsPerson(kampala, person), true);
  assert.equal(affectsPerson(kampala, { ...person, district: "Gulu" }), false);
  // No district on the record: matches nobody rather than everybody.
  assert.equal(affectsPerson(record({ audience: "DISTRICT" }), person), false);
});

test("an audience the build does not understand fails CLOSED, never broadcast to everyone", () => {
  const future = record({ audience: "SUPPLIERS" });
  assert.equal(affectsPerson(future, person), false);
});

// --- the list one person sees ----------------------------------------------------------------------

test("only live announcements addressed to the person are returned", () => {
  const seen = announcementsFor(
    [
      record({ announcementId: "live" }),
      record({ announcementId: "scheduled", startsAt: NOW + DAY }),
      record({ announcementId: "expired", startsAt: NOW - 3 * DAY, endsAt: NOW - DAY }),
      record({ announcementId: "workers", audience: "WORKERS" }),
      record({ announcementId: "withdrawn", withdrawnAt: NOW - 1 }),
    ],
    person,
    [],
    NOW
  );
  assert.deepEqual(seen.map((a) => a.announcementId), ["live"]);
});

test("priority outranks recency: a CRITICAL safety notice is never pushed down", () => {
  const seen = announcementsFor(
    [
      record({ announcementId: "routine-new", priority: "ROUTINE", publishedAt: NOW }),
      record({ announcementId: "critical-old", priority: "CRITICAL", publishedAt: NOW - 10 * DAY }),
    ],
    person,
    [],
    NOW
  );
  assert.deepEqual(seen.map((a) => a.announcementId), ["critical-old", "routine-new"]);
});

test("among equal priority the newest is first", () => {
  const seen = announcementsFor(
    [
      record({ announcementId: "old", publishedAt: NOW - DAY }),
      record({ announcementId: "new", publishedAt: NOW }),
    ],
    person,
    [],
    NOW
  );
  assert.deepEqual(seen.map((a) => a.announcementId), ["new", "old"]);
});

test(`the list is capped at ${MAX_LIVE_ANNOUNCEMENTS}: a wall of notices is not read`, () => {
  const many = Array.from({ length: 9 }, (_, i) => record({ announcementId: `a${i}` }));
  assert.equal(announcementsFor(many, person, [], NOW).length, MAX_LIVE_ANNOUNCEMENTS);
});

test("acknowledgement is shown per person, and only CRITICAL demands one", () => {
  const seen = announcementsFor(
    [
      record({ announcementId: "crit", priority: "CRITICAL" }),
      record({ announcementId: "routine", priority: "ROUTINE" }),
    ],
    person,
    ["routine"],
    NOW
  );
  const crit = seen.find((a) => a.announcementId === "crit");
  const routine = seen.find((a) => a.announcementId === "routine");
  assert.equal(crit.mustAcknowledge, true);
  assert.equal(crit.acknowledged, false);
  assert.equal(routine.mustAcknowledge, false);
  assert.equal(routine.acknowledged, true);
});

// --- read receipts ---------------------------------------------------------------------------------

test("a receipt for something you were never shown is refused", () => {
  const workers = record({ audience: "WORKERS" });
  const result = canAcknowledge(workers, person, NOW);
  assert.equal(result.ok, false);
  assert.match(result.reason, /not addressed to you/);
});

test("a receipt for an expired or withdrawn announcement is refused", () => {
  const expired = record({ startsAt: NOW - 3 * DAY, endsAt: NOW - DAY });
  const withdrawn = record({ withdrawnAt: NOW - 1 });
  assert.equal(canAcknowledge(expired, person, NOW).ok, false);
  assert.equal(canAcknowledge(withdrawn, person, NOW).ok, false);
});

test("a receipt for a live, addressed announcement is accepted", () => {
  assert.equal(canAcknowledge(record(), person, NOW).ok, true);
});

test("lifecycle labels read as plain language for the history list", () => {
  assert.equal(lifecycleLabel(record(), NOW), "Showing now");
  assert.equal(lifecycleLabel(record({ startsAt: NOW + DAY }), NOW), "Scheduled");
  assert.equal(lifecycleLabel(record({ startsAt: NOW - 3 * DAY, endsAt: NOW - DAY }), NOW), "Finished");
});

// --- idempotency ----------------------------------------------------------------------------------
//
// A retried publish must not push every device twice. The key is derived from the content, so the test
// below is really asking: "can two different drafts ever collide, and does the same draft always agree?"

test("the same notice from the same operator produces the same key", () => {
  const draft = {
    title: "Water off in Kira",
    body: "The main is being repaired until 6pm.",
    audience: "DISTRICT",
    district: "Wakiso",
    startsAt: 1,
    endsAt: 2,
  };
  assert.equal(announcementIdempotencyKey("op-1", draft), announcementIdempotencyKey("op-1", { ...draft }));
});

test("changing any field makes it a different publication", () => {
  const base = {
    title: "Water off in Kira",
    body: "The main is being repaired until 6pm.",
    audience: "DISTRICT",
    district: "Wakiso",
    startsAt: 1,
    endsAt: 2,
  };
  const original = announcementIdempotencyKey("op-1", base);
  for (const patch of [
    { title: "Water off in Kira " },
    { body: "The main is being repaired until 7pm." },
    { audience: "EVERYONE" },
    { district: "Kampala" },
    { startsAt: 3 },
    { endsAt: 4 },
  ]) {
    assert.notEqual(announcementIdempotencyKey("op-1", { ...base, ...patch }), original, JSON.stringify(patch));
  }
  // A different operator is a different publication even with identical words: two operators sending the
  // same notice is a real event, not a duplicate.
  assert.notEqual(announcementIdempotencyKey("op-2", base), original);
});

test("the separator cannot be forged across fields", () => {
  // Without escaping, these two DIFFERENT drafts both join to the same string.
  const a = { title: "x|y", body: "b", audience: "EVERYONE", district: "", startsAt: 1, endsAt: 2 };
  const b = { title: "x", body: "y|b", audience: "EVERYONE", district: "", startsAt: 1, endsAt: 2 };
  assert.notEqual(announcementIdempotencyKey("op-1", a), announcementIdempotencyKey("op-1", b));

  // And a newline moved from the body into the district must not collide either.
  const c = { title: "t", body: "b\n", audience: "DISTRICT", district: "Kira", startsAt: 1, endsAt: 2 };
  const d = { title: "t", body: "b", audience: "DISTRICT", district: "\nKira", startsAt: 1, endsAt: 2 };
  assert.notEqual(announcementIdempotencyKey("op-1", c), announcementIdempotencyKey("op-1", d));
});
