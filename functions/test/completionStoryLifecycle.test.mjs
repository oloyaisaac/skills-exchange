import test from "node:test";
import assert from "node:assert/strict";
import { auditCompletionStory } from "../../scripts/lib/completion_stories.mjs";
const story = (overrides = {}) => ({
  id: "FULL-999", status: "NOT_STARTED", problem: "Test problem", root_cause: "Test cause",
  verification_note: "No completion claimed", files_likely_affected: ["source.ts"],
  acceptance_criteria: ["Authorized complete workflow"], implementation: [], unit_tests: [],
  integration_tests: [], security_tests: [], test_results: [], limitations: [], depends_on: [], ...overrides,
});
test("FULL tracker: not-started story carries all independently tracked fields", () => {
  assert.deepEqual(auditCompletionStory(story()), []);
});
test("FULL tracker: legacy DONE is not silently accepted as mission completion", () => {
  assert.match(auditCompletionStory(story({ status: "DONE" })).join(), /invalid/);
});
test("FULL tracker: BLOCKED requires an actionable blocker", () => {
  assert.match(auditCompletionStory(story({ status: "BLOCKED" })).join(), /actionable blocker/);
});
test("FULL tracker: COMPLETED without integration/security/results is refused", () => {
  const failures = auditCompletionStory(story({ status: "COMPLETED" })).join();
  assert.match(failures, /integration_tests/);
  assert.match(failures, /security_tests/);
  assert.match(failures, /test_results/);
});
test("FULL tracker: external verification requires actual dated environment evidence", () => {
  assert.match(auditCompletionStory(story({ status: "VERIFIED_EXTERNALLY" })).join(), /actual environment/);
});
