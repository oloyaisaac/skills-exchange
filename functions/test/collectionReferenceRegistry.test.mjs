import test from "node:test";
import assert from "node:assert/strict";
import { collectionReferenceRegistryDocumentId } from "../lib/collectionReferenceRegistry.js";

test("FULL-003: registry document IDs are deterministic, path-safe hashes of exact aliases", () => {
  const first = collectionReferenceRegistryDocumentId("provider-reference-1");
  assert.equal(first, collectionReferenceRegistryDocumentId("provider-reference-1"));
  assert.match(first, /^v1_[a-f0-9]{64}$/);
  assert.notEqual(first, collectionReferenceRegistryDocumentId("Provider-reference-1"),
    "provider aliases are exact strings, not normalized case-insensitively");

  for (const invalid of [null, undefined, 42, "", " ", " provider-reference-1", "provider-reference-1 ", "nested/reference"]) {
    assert.throws(() => collectionReferenceRegistryDocumentId(invalid), /path-safe reference/i,
      `invalid alias ${JSON.stringify(invalid)} must not generate a registry path`);
  }
});
