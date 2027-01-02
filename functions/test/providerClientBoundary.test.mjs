import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Source-contract regressions, not a Firestore-rules interpreter or emulator evidence. The separate
// rules-test actor matrix must execute before deployment. These keep the client payload and the
// default-deny boundary from drifting while that environment is unavailable.
const rules = readFileSync(new URL("../../firestore.rules", import.meta.url), "utf8");
const provider = rules.slice(rules.indexOf("match /providers/{providerId}"), rules.indexOf("// --- MODULE 1")).replace(/\/\/[^\n]*/g, "");
const source = readFileSync(new URL("../../app/src/main/java/com/example/data/remote/FirebaseService.kt", import.meta.url), "utf8");
const sync = source.slice(source.indexOf("    suspend fun syncProviderToFirestore("), source.indexOf("    suspend fun syncDisputeToFirestore("));
const ruleTests = readFileSync(new URL("../../rules-test/firestore.rules.test.mjs", import.meta.url), "utf8");
const allowed = ["id", "name", "tagline", "category", "neighborhood", "hourlyRate", "bio", "skillsCsv"].sort();
const fields = name => [...provider.match(new RegExp(`function ${name}\\(\\)[\\s\\S]*?hasOnly\\(\\s*\\[([^\\]]*)\\]`))[1].matchAll(/'([^']+)'/g)].map(m => m[1]).sort();

test("FULL-039: provider create has no privileged client bypass", () => {
  const create = provider.match(/allow create:\s*if\s*([^;]+);/)[1].replace(/\s+/g, " ");
  assert.ok(!create.includes("||"));
  assert.ok(create.includes("isAuthenticated() && request.auth.uid == providerId"));
  assert.ok(create.includes("isProviderSelfCreatable()"));
  // FULL-039 CI follow-up: a stale must-succeed fixture hid beside the new deny matrix. This is
  // source alignment only; the actual emulator remains required to prove the denial.
  const fixture = ruleTests.match(/test\("an admin client must suspend through the authoritative callable[\s\S]*?(?=\ntest\()/)?.[0];
  assert.ok(fixture, "the admin direct-suspension rules regression must exist");
  assert.match(fixture, /await assertFails\(/);
  assert.doesNotMatch(fixture, /assertSucceeds\(/);
});

test("FULL-039: provider update is owner and catalogue-only even for an administrator", () => {
  const update = provider.match(/allow update:\s*if\s*([^;]+);/)[1].replace(/\s+/g, " ");
  assert.ok(!update.includes("||"));
  assert.ok(update.includes("isAuthenticated() && request.auth.uid == providerId"));
  assert.ok(update.includes("isProviderSelfEditable()"));
});

test("FULL-039: provider create and diff update permit only the actual catalogue fields", () => {
  assert.deepEqual(fields("isProviderSelfCreatable"), allowed);
  assert.deepEqual(fields("isProviderSelfEditable"), allowed);
  assert.ok(provider.includes("request.resource.data.diff(resource.data).affectedKeys().hasOnly("));
  assert.ok(provider.includes("request.resource.data.keys().hasOnly("));
  // Match the concrete SDK merge payload tested by the emulator to the same catalogue contract.
  const fixture = ruleTests.match(/test\("a merged catalogue sync leaves the server-owned fields untouched"[\s\S]*?setDoc\(doc\(db, "providers", WORKER\), \{([\s\S]*?)\}, \{ merge: true \}\)/)?.[1];
  assert.ok(fixture, "the owner catalogue merge regression must exist");
  const keys = [...fixture.replace(/\/\/[^\n]*/g, "").matchAll(/^\s*([A-Za-z][A-Za-z0-9]*):/gm)].map(m => m[1]).sort();
  assert.deepEqual(keys, allowed, "real rules fixture must not carry a retired trust field");
});

test("FULL-039: provider deletion cannot erase safety/trust decisions from any client", () => {
  assert.match(provider, /allow delete:\s*if false;/);
});

test("FULL-039: Android provider mirror is owner-bound and omits all trust/reputation/decision fields", () => {
  const keys = [...sync.matchAll(/"([^"]+)"\s+to\s+/g)].map(m => m[1]).sort();
  assert.deepEqual(keys, allowed);
  assert.ok(sync.includes("val ownerUid = auth?.currentUser?.uid ?: return false"));
  assert.ok(sync.includes("if (provider.id != ownerUid) return false"));
  assert.ok(sync.indexOf("if (provider.id != ownerUid)") < sync.indexOf("val providerData"));
  assert.ok(sync.includes(".document(ownerUid)"));
  assert.ok(sync.includes("SetOptions.merge()"));
  assert.ok(sync.includes("throw cancelled"));
});

test("FULL-039: provider payload id cannot differ from the document owner", () => {
  for (const name of ["isProviderSelfEditable", "isProviderSelfCreatable"]) {
    const body = provider.slice(provider.indexOf(`function ${name}()`));
    assert.ok(body.slice(0, body.indexOf("\n      }")).includes("request.resource.data.get('id', providerId) == providerId"));
  }
});
