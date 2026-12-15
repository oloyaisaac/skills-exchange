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
const allowed = ["id", "name", "tagline", "category", "neighborhood", "hourlyRate", "bio", "skillsCsv"].sort();
const fields = name => [...provider.match(new RegExp(`function ${name}\\(\\)[\\s\\S]*?hasOnly\\(\\s*\\[([^\\]]*)\\]`))[1].matchAll(/'([^']+)'/g)].map(m => m[1]).sort();

test("FULL-039: provider create has no privileged client bypass", () => {
  const create = provider.match(/allow create:\s*if\s*([^;]+);/)[1].replace(/\s+/g, " ");
  assert.ok(!create.includes("||"));
  assert.ok(create.includes("isAuthenticated() && request.auth.uid == providerId"));
  assert.ok(create.includes("isProviderSelfCreatable()"));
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
