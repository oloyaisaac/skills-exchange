import test from "node:test";
import assert from "node:assert/strict";
import { collectSubjectExport, assertExportResponseFits, EXPORT_MAX_BYTES } from "../lib/subjectExport.js";
import { FakeFirestore } from "./support/fakeFirestore.mjs";
const rows = (count, data) => Object.fromEntries(Array.from({ length: count }, (_, i) =>
  [`row-${String(i).padStart(5, "0")}`, { ...data, sequence: i }]));

test("FULL-042: all pages beyond old notification, consent and guarantor caps are collected", async () => {
  const db = new FakeFirestore({ notifications: rows(503, { userId: "me" }),
    "users/me/consents": rows(51, { accepted: true }),
    guarantors: rows(21, { workerKycId: "me", nin: "third-party-nin", phone: "third-party-phone" }) });
  const out = await collectSubjectExport(db, "me");
  assert.equal(out.notifications.length, 503);
  assert.equal(out.consents.length, 51);
  assert.equal(out.guarantors.length, 21);
  assert.deepEqual(out.notifications.map(r => r.sequence), Array.from({ length: 503 }, (_, i) => i));
  assert.ok(db.reads.some(r => r.collection === "notifications" && r.cursor));
  assert.ok(db.reads.filter(r => r.collection).every(r => r.limit === 100));
  assert.equal(JSON.stringify(out).includes("third-party-nin"), false);
  assert.equal(JSON.stringify(out).includes("third-party-phone"), false);
});

test("FULL-042: modern and legacy own payments are projected without provider payloads or foreign payers", async () => {
  const db = new FakeFirestore({ jobs: { mine: { postedByUid: "me" }, hired: { assignedProviderUid: "me", postedByUid: "other" } },
    payouts: { mine: { workerId: "me", amount: 100, status: "PAYOUT_UNKNOWN", rawProviderBody: "private-provider-data" }, other: { workerId: "other" } },
    momo_payouts: { old: { workerId: "me", amount: 90, workerMomoNumber: "private-phone" } },
    momo_transactions: { mine: { clientUid: "me", amount: 120, status: "UNKNOWN", raw: "private-provider-data" }, other: { clientUid: "other" } },
    refunds: { mine: { jobId: "mine", amount: 20, status: "RESERVED" }, client: { jobId: "hired", amount: 30 }, other: { jobId: "other" } },
    job_quotes: { mine: { workerId: "me", status: "PENDING" }, other: { workerId: "other" } } });
  const out = await collectSubjectExport(db, "me");
  assert.deepEqual(out.payouts.map(r => r.id), ["mine"]);
  assert.deepEqual(out.legacyPayouts.map(r => r.id), ["old"]);
  assert.deepEqual(out.collections.map(r => r.id), ["mine"]);
  assert.deepEqual(out.refunds.map(r => r.id), ["mine"]);
  assert.deepEqual(out.quotes.map(r => r.id), ["mine"]);
  assert.equal(out.collections[0].status, "UNKNOWN", "must not turn provider uncertainty into payment success");
  assert.equal(JSON.stringify(out).includes("private-provider-data"), false);
  assert.equal(JSON.stringify(out).includes("private-phone"), false);
});

test("FULL-042: nested chat is complete for discovered participants, with path-bound message IDs and no foreign threads", async () => {
  const db = new FakeFirestore({ jobs: { owned: { postedByUid: "me", assignedProviderUid: "me" }, assigned: { assignedProviderUid: "me" }, foreign: { postedByUid: "other" } },
    "jobs/owned/messages": rows(205, { senderId: "other", text: "visible thread", timestamp: 10, phone: "private-phone" }),
    "jobs/assigned/messages": { "row-00000": { senderId: "me", text: "own thread", timestamp: 11 } },
    "jobs/foreign/messages": { secret: { text: "private-thread" } } });
  const out = await collectSubjectExport(db, "me");
  assert.equal(out.chatMessages.length, 206);
  assert.equal(new Set(out.chatMessages.map(r => `${r.jobId}/${r.id}`)).size, 206);
  assert.equal(out.chatMessages.filter(r => r.jobId === "owned").length, 205);
  assert.equal(JSON.stringify(out).includes("private-thread"), false);
  assert.equal(JSON.stringify(out).includes("private-phone"), false);
});

test("FULL-042: a full page needs an EOF probe and deleting its cursor does not restart pagination", async () => {
  const db = new FakeFirestore({ notifications: rows(200, { userId: "me" }) });
  const collection = db.collection.bind(db);
  db.collection = name => {
    const ref = collection(name);
    if (name === "notifications") {
      const where = ref.where.bind(ref);
      ref.where = (...args) => {
        const query = where(...args); const orderBy = query.orderBy.bind(query);
        query.orderBy = (...order) => {
          const ordered = orderBy(...order); const limit = ordered.limit.bind(ordered);
          ordered.limit = n => {
            const page = limit(n); const get = page.get.bind(page);
            page.get = async () => {
              const snapshot = await get();
              if (!page.cursor && snapshot.size === 100) await collection(name).doc(snapshot.docs.at(-1).id).delete();
              return snapshot;
            };
            return page;
          };
          return ordered;
        };
        return query;
      };
    }
    return ref;
  };
  const out = await collectSubjectExport(db, "me");
  assert.equal(out.notifications.length, 200);
  assert.equal(new Set(out.notifications.map(r => r.id)).size, 200);
  assert.equal(db.reads.filter(r => r.collection === "notifications").length, 3);
});

test("FULL-042: global record overflow rejects the entire export instead of returning a prefix", async () => {
  const db = new FakeFirestore({ notifications: rows(5001, { userId: "me" }) });
  await assert.rejects(collectSubjectExport(db, "me"), e => e.code === "resource-exhausted" && /No partial copy/.test(e.message));
  assert.equal(db.writes.length, 0);
});

test("FULL-042: per-job query fanout is bounded and cannot silently omit later threads", async () => {
  const db = new FakeFirestore({ jobs: rows(130, { postedByUid: "me" }) });
  await assert.rejects(collectSubjectExport(db, "me"), e => e.code === "resource-exhausted");
  assert.ok(db.reads.length <= 256);
  assert.equal(db.writes.length, 0);
});

test("FULL-042: UTF-8 response size is bounded both during collection and on the final envelope", async () => {
  const db = new FakeFirestore({ users: { me: { bio: "é".repeat(EXPORT_MAX_BYTES / 2) } } });
  await assert.rejects(collectSubjectExport(db, "me"), e => e.code === "resource-exhausted");
  assert.doesNotThrow(() => assertExportResponseFits("a".repeat(EXPORT_MAX_BYTES - 2)));
  assert.throws(() => assertExportResponseFits("a".repeat(EXPORT_MAX_BYTES - 1)), e => e.code === "resource-exhausted");
});

test("FULL-042: an unavailable page is an error, never empty data or a fabricated EOF", async () => {
  const db = new FakeFirestore();
  const collection = db.collection.bind(db);
  db.collection = name => { if (name === "notifications") throw Error("injected page unavailable"); return collection(name); };
  await assert.rejects(collectSubjectExport(db, "me"), /injected page unavailable/);
  assert.equal(db.writes.length, 0);
});

test("FULL-042: the manifest explicitly limits coverage and requires operator review", async () => {
  const out = await collectSubjectExport(new FakeFirestore(), "me");
  assert.equal(out.profile, null);
  assert.equal(out.guarantorSubmission, null);
  assert.equal(out.manifest.listedQueriesExhausted, true);
  assert.equal(out.manifest.coverage, "LISTED_QUERIES_ONLY");
  assert.equal(out.manifest.snapshotConsistent, false);
  assert.equal(out.manifest.requiresOperatorReview, true);
  assert.ok(out.manifest.omittedRecordTypes.includes("storage_file_contents"));
  assert.ok(out.manifest.omittedRecordTypes.includes("identity_and_training_records"));
  assert.deepEqual(out.manifest.counts.chatMessages, 0);
});

test("FULL-042: malformed projected values cannot smuggle nested provider payloads or coerce nonfinite money", async () => {
  for (const fields of [{ amount: { token: "private-provider-value" } }, { amount: NaN }, { provider: { response: "private-provider-value" } }]) {
    const db = new FakeFirestore({ payouts: { mine: { workerId: "me", ...fields } } });
    await assert.rejects(collectSubjectExport(db, "me"), e => e.code === "failed-precondition" && !e.message.includes("private-provider-value"));
    assert.equal(db.writes.length, 0);
  }
});
