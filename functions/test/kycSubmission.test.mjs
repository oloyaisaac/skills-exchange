import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MAX_KYC_PHOTOS, validateKycSubmission } from "../lib/kycSubmission.js";
const NOW = Date.UTC(2026, 10, 24, 10);
const payload = extra => ({ photos: ["users/worker/guarantors/kyc_test.jpg"], dateOfBirth: "1990-01-01", adultConfirmed: true, ...extra });
const invalid = error => error.code === "invalid-argument";

test("FULL-036: exact evidence produces a stable fingerprint, not caller-owned status/identity", () => {
  const first = validateKycSubmission("worker", payload(), NOW);
  assert.deepEqual(first, validateKycSubmission("worker", payload(), NOW + 1));
  assert.match(first.fingerprint, /^[a-f0-9]{64}$/);
  assert.equal(first.adultConfirmed, true);
  assert.equal(first.status, undefined);
  for (const field of ["workerId", "status", "kycStatus", "submittedAt", "reviewedBy", "isActivated"]) {
    assert.throws(() => validateKycSubmission("worker", payload({ [field]: "forged" }), NOW), invalid);
  }
});

test("FULL-036: foreign, public, traversal, nested, duplicate or oversized paths fail closed", () => {
  for (const photos of [[], ["users/other/guarantors/a.jpg"], ["https://example.invalid/a.jpg"],
    ["users/worker/guarantors/../a.jpg"], ["users/worker/guarantors/nested/a.jpg"],
    ["users/worker/kyc/a.jpg"], ["users/worker/guarantors/"], ["users/worker/guarantors/a\n.jpg"],
    ["users/worker/guarantors/a.jpg", "users/worker/guarantors/a.jpg"], [null],
    Array.from({ length: MAX_KYC_PHOTOS + 1 }, (_, i) => `users/worker/guarantors/${i}.jpg`)]) {
    assert.throws(() => validateKycSubmission("worker", payload({ photos }), NOW), invalid);
  }
  for (const uid of ["", "..", "users/worker", "worker\n", "a".repeat(129)]) {
    assert.throws(() => validateKycSubmission(uid, payload(), NOW), invalid);
  }
});

test("FULL-036: age evidence is checked with server time and strict types", () => {
  for (const extra of [{ adultConfirmed: false }, { adultConfirmed: "true" }, { dateOfBirth: "2015-01-01" },
    { dateOfBirth: "1990-02-30" }, { dateOfBirth: null }, { dateOfBirth: "3000-01-01" }]) {
    assert.throws(() => validateKycSubmission("worker", payload(extra), NOW), invalid);
  }
  for (const raw of [null, [], true, "evidence"]) assert.throws(() => validateKycSubmission("worker", raw, NOW), invalid);
});

test("FULL-036 Android wiring: typed callable replaces rejected direct write and does not promise no server write after timeout", () => {
  const source = readFileSync(new URL("../../app/src/main/java/com/example/data/remote/FirebaseService.kt", import.meta.url), "utf8");
  const section = source.slice(source.indexOf("    suspend fun submitWorkerKycApplication("), source.indexOf("    suspend fun uploadKycDocument("));
  assert.match(section, /getHttpsCallable\("submitWorkerKyc"\)/);
  assert.match(section, /CallableContracts.payload/);
  for (const field of ["photos", "dateOfBirth", "adultConfirmed"]) assert.ok(section.includes(`"${field}" to`));
  assert.doesNotMatch(section, /collection\("worker_kyc"\)/);
  assert.match(section, /CancellationException/);
  const ui = readFileSync(new URL("../../app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt", import.meta.url), "utf8");
  assert.ok(ui.includes("We could not confirm submission."));
});


test("FULL-037: Android fetches authoritative state before upload and passes revision through repository", () => {
  const root = new URL("../../", import.meta.url);
  const read = path => readFileSync(new URL(path, root), "utf8");
  const vm = read("app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt");
  const flow = vm.slice(vm.indexOf("    fun submitKycDocuments("), vm.indexOf("    fun resetKycSubmissionState("));
  assert.ok(flow.indexOf("getMyKycSubmissionState()") < flow.indexOf("uploadKycVerificationPhoto(uri)"));
  assert.match(flow, /current == null/);
  assert.match(flow, /current.exists && current.status != "CHANGES_REQUIRED"/);
  assert.match(flow, /submitWorkerKycApplication\(paths, dateOfBirth, adultConfirmed, expectedRevision\)/);
  const repository = read("app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt");
  assert.ok(repository.includes("firebaseService.submitWorkerKycApplication(photoPaths, dateOfBirth, adultConfirmed, expectedRevision)"));
  const service = read("app/src/main/java/com/example/data/remote/FirebaseService.kt");
  assert.ok(service.includes('getHttpsCallable("resubmitWorkerKyc")'));
  assert.ok(service.includes('"expectedRevision" to expectedRevision'));
  assert.ok(service.includes('receipt["success"] == true && receipt["status"] == "SUBMITTED"'));
  assert.ok(read("app/src/main/java/com/example/ui/components/AccountCenterSheets.kt").includes('idStatus in setOf("NOT_STARTED", "NOT_APPLIED", "UNVERIFIED", "CHANGES_REQUIRED")'));
});
