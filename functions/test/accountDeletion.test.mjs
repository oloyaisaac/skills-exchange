/** R06-P2-01 / R06-P2-02: account deletion ordering, Storage coverage and the fresh-auth gate. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

import {
  FRESH_AUTH_WINDOW_SECONDS,
  SINGLE_DOC_COLLECTIONS,
  QUERY_DELETIONS,
  isFreshAuth,
  storagePurgePrefixes,
  mayDeleteAuthUser,
  deletionRefusalReason,
  messagesToPurge,
  messagesHeldForModeration,
  retainedRecords,
  ERASURE_STEPS,
  ASSIGNED_JOB_FIELD,
} from "../lib/accountDeletion.js";

const NOW = 1_800_000_000_000;
const seconds = (ms) => ms / 1000;

test("deletion requires an authentication younger than five minutes", () => {
  assert.equal(FRESH_AUTH_WINDOW_SECONDS, 300);
  assert.equal(isFreshAuth(seconds(NOW), NOW), true);
  assert.equal(isFreshAuth(seconds(NOW - 4 * 60_000), NOW), true);
  // Just outside the window, in the future (clock skew), missing, or a string: refused.
  assert.equal(isFreshAuth(seconds(NOW - 5 * 60_000 - 1), NOW), false);
  assert.equal(isFreshAuth(seconds(NOW + 2 * 60_000), NOW), false);
  assert.equal(isFreshAuth(undefined, NOW), false);
  assert.equal(isFreshAuth("1800000000", NOW), false);
  assert.equal(isFreshAuth(0, NOW), false);
});

test("storage purge covers every personal prefix, including job photos", () => {
  const prefixes = storagePurgePrefixes("uid_42", ["job_a", "job_b"]);
  assert.deepEqual(prefixes, [
    "avatars/uid_42/",
    "jobs/job_a/",
    "jobs/job_b/",
    "private_docs/uid_42/",
    "public_provider_photos/uid_42/",
    "users/uid_42/",
  ]);
  // The `users/{uid}/` prefix is what holds KYC documents, certificates and guarantor portraits.
  assert.ok(prefixes.includes("users/uid_42/"));
});

test("storage purge rejects empty ids and de-duplicates job prefixes", () => {
  assert.deepEqual(storagePurgePrefixes("", ["job_a"]), []);
  assert.deepEqual(storagePurgePrefixes("uid_1", ["job_a", "job_a", "   "]), [
    "avatars/uid_1/",
    "jobs/job_a/",
    "private_docs/uid_1/",
    "public_provider_photos/uid_1/",
    "users/uid_1/",
  ]);
});

test("the auth user may only be removed when nothing is pending", () => {
  assert.equal(mayDeleteAuthUser({ storagePending: 0, firestorePending: 0 }), true);
  assert.equal(mayDeleteAuthUser({ storagePending: 0, firestorePending: 1 }), false);
  assert.equal(mayDeleteAuthUser({ storagePending: 1, firestorePending: 0 }), false);
  assert.equal(mayDeleteAuthUser({ storagePending: 3, firestorePending: 2 }), false);
});

test("an incomplete purge explains itself and keeps the account", () => {
  const reason = deletionRefusalReason({ storagePending: 2, firestorePending: 3 });
  assert.match(reason, /3 record\(s\)/);
  assert.match(reason, /2 file\(s\)/);
  assert.match(reason, /account was kept/);
  assert.equal(deletionRefusalReason({ storagePending: 0, firestorePending: 0 }), "");
});

test("every account-owned and per-user internal collection is covered by the purge", () => {
  const collections = new Set([
    ...SINGLE_DOC_COLLECTIONS,
    ...QUERY_DELETIONS.map((rule) => rule.collection),
  ]);
  for (const name of [
    "users",
    "worker_kyc",
    "worker_training",
    "providers",
    "enforcement_fences",
    "provider_directory",
    "guarantor_submissions",
    "guarantors",
    "notifications",
    "job_quotes",
    "public_provider_service_requests",
    "verified_provider_skills",
    // AUDIT-R22: the emergency log. Carries `postedByUid` plus latitude/longitude, and the raiser
    // may not be the job owner -- so deleting the job never reached it.
    "sosIncidents",
  ]) {
    assert.ok(collections.has(name), `${name} must be purged`);
  }
});

test("public provider profiles, photos, requests and contact messages are erased with either account", () => {
  assert.ok(SINGLE_DOC_COLLECTIONS.includes("provider_directory"));
  assert.ok(storagePurgePrefixes("uid_42", []).includes("public_provider_photos/uid_42/"));
  assert.ok(QUERY_DELETIONS.some((rule) => rule.collection === "public_provider_service_requests" && rule.field === "requesterUid"));
  assert.ok(QUERY_DELETIONS.some((rule) => rule.collection === "public_provider_service_requests" && rule.field === "providerUid"));
  assert.ok(QUERY_DELETIONS.some((rule) => rule.collection === "verified_provider_skills" && rule.field === "workerUid"));

  const here = dirname(fileURLToPath(import.meta.url));
  const source = readFileSync(join(here, "..", "lib", "index.js"), "utf8");
  const sourceTs = readFileSync(join(here, "..", "src", "index.ts"), "utf8");
  const purge = sourceTs.slice(sourceTs.indexOf("Public-provider contact threads are shared private conversations"));
  assert.match(purge, /where\("participantUids", "array-contains", uid\)/);
  assert.match(purge, /deletionStatus: "PURGING"/);
  const fence = sourceTs.slice(sourceTs.indexOf("const deletionLockRef = db.collection(\"account_deletion_locks\")"));
  assert.match(fence, /transaction\.create\(deletionLockRef, \{ uid, status: "PURGING", startedAt: Date\.now\(\) \}\)/);
  assert.match(fence, /PURGE_LOCK_FAILED/,
    "destructive cleanup must not start when the write fence cannot be established");
  assert.match(purge, /if \(complete\)[\s\S]*?status: "PURGED", completedAt: Date\.now\(\)/,
    "successful erasure retains a timestamped anti-resurrection fence");
  assert.match(purge, /lock completion marker could not be written[\s\S]*?firestorePending \+= 1[\s\S]*?complete = false/,
    "failure to timestamp the retained fence keeps the account for a retry");
  assert.match(purge, /thread\.ref\.collection\("messages"\)\.get\(\)/);
  assert.match(purge, /if \(messagesDeleted\) await deleteRef\(thread\.ref\)/);
  assert.match(sourceTs, /publicProfileRef\.update\([\s\S]{0,200}published: false[\s\S]{0,120}publishPhoto: false/);
  assert.match(sourceTs, /prefix\.startsWith\("public_provider_photos\/"\)[\s\S]{0,500}file\.setMetadata\([\s\S]{0,100}firebaseStorageDownloadTokens: ""/);
  assert.match(source, /This contact thread is being removed with an account/);
});

test("disputes are NOT in the deletion list, because a complaint outlives the account", () => {
  // REM-037: this list used to carry `disputes` twice -- by `reportedBy` and by `reportedUserId` -- so
  // deleting an account destroyed every complaint filed AGAINST it. A worker with complaints could close
  // their account and take the complaints with them, and the arbitration history of a job vanished with
  // whoever deleted first.
  const disputeRules = QUERY_DELETIONS.filter((rule) => rule.collection === "disputes");
  assert.deepEqual(
    disputeRules,
    [],
    "a dispute is a record about the job and the other party, not only about the departing account"
  );
  assert.match(
    ERASURE_STEPS.join(" "),
    /Redact -- not delete -- disputes/,
    "the published erasure checklist must describe the redaction step the code takes"
  );
});

test("a SOS incident is purged by its raiser, not only by job ownership", () => {
  const rule = QUERY_DELETIONS.find((r) => r.collection === "sosIncidents");
  assert.ok(rule, "sosIncidents must be covered by the purge");
  assert.equal(rule.field, "postedByUid", "the incident is keyed to whoever raised it");
});

test("the deletion callable refuses a stale session and keeps auth as the last step", () => {
  const here = dirname(fileURLToPath(import.meta.url));
  const source = readFileSync(join(here, "..", "lib", "index.js"), "utf8");
  assert.ok(source.includes("deleteMyAccount"), "deleteMyAccount callable must exist");
  assert.ok(source.includes("REAUTH_REQUIRED"), "stale sessions must be told to re-authenticate");
  assert.ok(source.includes("PURGE_INCOMPLETE"), "an incomplete purge must be reported");
  // The server must purge Storage before reporting completion, and must never delete the auth user.
  const body = source.slice(source.indexOf("deleteMyAccount"));
  assert.ok(body.includes("storagePurgePrefixes"), "Storage purge must run server-side");
  assert.equal(
    body.slice(0, body.indexOf("clearMyPushTokens")).includes("deleteUser("),
    false,
    "the deletion callable must not delete the auth user itself"
  );
});

test("every users/{uid} subcollection that holds personal data is purged on deletion", () => {
  const here = dirname(fileURLToPath(import.meta.url));
  const source = readFileSync(join(here, "..", "lib", "index.js"), "utf8");

  // The set is DERIVED from the source, not restated here. The defect this catches is an omission, and a
  // test that lists the expected names can be edited to match a wrong implementation -- which is how
  // `consents` and `guarantor_consents` stayed unpurged while every test passed.
  const declared = /USER_SUBCOLLECTIONS = \[([^\]]+)\]/.exec(source);
  assert.ok(declared, "the deletion path must declare its users/{uid} subcollection list");
  const purged = [...declared[1].matchAll(/"([\w_]+)"/g)].map((m) => m[1]);

  // Every subcollection the codebase WRITES under users/{uid} must be in the purge list, or a deleted
  // account leaves it behind. Found by scanning the source rather than by remembering.
  //
  // Scans EVERY compiled module, not just index.js. The previous version read `lib/index.js` alone, so a
  // personal-data subcollection written from any of the other ~60 modules (announcements, consents,
  // blocking, support...) would never have been seen -- and the test would have kept passing while a
  // deleted account's records stayed legible. The modules that write personal data are exactly the ones
  // most likely to be split out later.
  const libDir = join(here, "..", "lib");
  const modules = readdirSync(libDir)
    .filter((name) => name.endsWith(".js"))
    .map((name) => readFileSync(join(libDir, name), "utf8"));
  const written = new Set(
    modules.flatMap((text) =>
      [...text.matchAll(/collection\("users"\)\s*\.doc\([^)]*\)\s*\.collection\("([\w_]+)"\)/g)].map((m) => m[1])
    )
  );
  const missed = [...written].filter((name) => !purged.includes(name));
  assert.deepEqual(
    missed,
    [],
    `these users/{uid} subcollections are written but never purged on account deletion: ${missed.join(", ")}`
  );

  // And the two that were actually missing are named, so a regression is not merely "still empty".
  assert.ok(purged.includes("consents"), "consent receipts are personal data");
  assert.ok(purged.includes("guarantor_consents"), "third-party consent receipts are worse to leave behind");
  assert.ok(purged.includes("push_tokens"), "a deleted account's phone must stop receiving notifications");
  assert.ok(purged.includes("enforcement"), "the derived per-user restriction projection is removed on account deletion");
});

test("sign-out clears the device push token before the session ends", () => {
  const here = dirname(fileURLToPath(import.meta.url));
  const source = readFileSync(join(here, "..", "lib", "index.js"), "utf8");
  const body = source.slice(source.indexOf("clearMyPushTokens"));
  assert.ok(body.includes("push_tokens"), "the callable must target the push token sub-collection");
  assert.ok(body.includes("context.auth.uid"), "tokens are scoped to the authenticated uid");
});

// ---------------------------------------------------------------------------------------------
// R09-P2-01: erasure must also reach the account's own messages in jobs it did not post, and must
// say out loud what it keeps.
// ---------------------------------------------------------------------------------------------

test("erasure: only the account's own messages in a worked job are removed", () => {
  const docs = [
    { id: "m1", data: { senderId: "worker_1", text: "on my way" } },
    { id: "m2", data: { senderId: "resident_9", text: "thanks" } },
    { id: "m3", data: { senderId: "worker_1" } },
    { id: "m4", data: { senderName: "worker_1" } }, // legacy attribution is not provable
    { id: "m5", data: {} },
  ];
  assert.deepEqual(messagesToPurge(docs, "worker_1"), ["m1", "m3"]);
  assert.deepEqual(messagesToPurge(docs, ""), [], "no uid, nothing deleted");
  assert.deepEqual(messagesToPurge([], "worker_1"), []);
  assert.equal(ASSIGNED_JOB_FIELD, "assignedProviderUid", "the query the purge relies on");
});

test("erasure: the retained categories are named with a reason and a window", () => {
  const retained = retainedRecords();
  assert.ok(retained.length >= 3);
  const categories = retained.map((hold) => hold.category).join(" | ");
  assert.match(categories, /payment/);
  assert.match(categories, /identity-verification/);
  assert.match(categories, /consent/);
  for (const hold of retained) {
    assert.ok(hold.reason.length > 20);
    assert.ok(hold.retentionDays >= 365);
  }
});

test("erasure: the published procedure is the one the code follows", () => {
  assert.ok(ERASURE_STEPS.length >= 8);
  const steps = ERASURE_STEPS.join(" ");
  assert.match(steps, /fresh authentication/i);
  assert.match(steps, /Cloud Storage/);
  assert.match(steps, /chat/i);
  assert.match(steps, /Firebase Auth/);
  assert.equal(
    ERASURE_STEPS[ERASURE_STEPS.length - 1].includes("Auth"),
    true,
    "Auth is deleted last, and only when nothing is pending"
  );
});

test("erasure: every prefix a person can write documents to is purged", () => {
  const prefixes = storagePurgePrefixes("worker_1", ["job_1"]);
  // Identity documents live under users/{uid}/kyc|guarantors|certificates|verification.
  assert.ok(prefixes.includes("users/worker_1/"));
  assert.ok(prefixes.includes("avatars/worker_1/"));
  // Owner-writable in storage.rules, so it must not outlive the account even though the app does not
  // write there today.
  assert.ok(prefixes.includes("private_docs/worker_1/"));
  assert.ok(prefixes.includes("public_provider_photos/worker_1/"));
  assert.ok(prefixes.includes("jobs/job_1/"));
  // Another account's prefix is never included.
  assert.equal(prefixes.some((prefix) => prefix.includes("worker_2")), false);
  // A blank job id cannot widen the purge to the whole jobs tree.
  assert.equal(storagePurgePrefixes("worker_1", ["  "]).some((p) => p === "jobs//"), false);
});

// ---------------------------------------------------------------------------------------------
// REM-128: an erasure must not destroy the evidence of an open moderation report.
//
// Erasure and moderation pull in opposite directions. The answer cannot be that either silently
// wins: a message under an open report is what a moderator's decision is about, and it is the first
// thing someone would delete on learning they had been reported. It is kept, and the deletion notice
// names it -- a silent exception is indistinguishable from a bug.
// ---------------------------------------------------------------------------------------------

test("REM-128: a message under an open report survives the erasure", () => {
  const docs = [
    { id: "m1", data: { senderId: "worker_1" } }, // ordinary
    { id: "m2", data: { senderId: "worker_1" } }, // reported -- held
    { id: "m3", data: { senderId: "resident_9" } }, // not this account's
  ];
  assert.deepEqual(messagesToPurge(docs, "worker_1", ["m2"]), ["m1"]);
  // No hold, unchanged behaviour: the parameter is additive.
  assert.deepEqual(messagesToPurge(docs, "worker_1"), ["m1", "m2"]);
});

test("REM-128: the held messages are NAMED, not silently skipped", () => {
  const docs = [
    { id: "m1", data: { senderId: "worker_1" } },
    { id: "m2", data: { senderId: "worker_1" } },
    { id: "m3", data: { senderId: "resident_9" } },
  ];
  assert.deepEqual(messagesHeldForModeration(docs, "worker_1", ["m2"]), ["m2"]);
  // A message held for someone else's account is not reported as this user's.
  assert.deepEqual(messagesHeldForModeration(docs, "worker_1", ["m3"]), []);
  assert.deepEqual(messagesHeldForModeration(docs, "", ["m2"]), [], "no uid, nothing to report");
});

test("REM-128: held and purged are disjoint and together cover the account's own messages", () => {
  const docs = [
    { id: "a", data: { senderId: "u" } },
    { id: "b", data: { senderId: "u" } },
    { id: "c", data: { senderId: "u" } },
  ];
  const held = ["b"];
  const purged = messagesToPurge(docs, "u", held);
  const kept = messagesHeldForModeration(docs, "u", held);
  assert.deepEqual(purged.sort(), ["a", "c"]);
  assert.deepEqual(kept, ["b"]);
  assert.equal(purged.length + kept.length, 3, "every own message is either purged or named as kept");
  assert.deepEqual(purged.filter((id) => kept.includes(id)), [], "a message cannot be both");
});
