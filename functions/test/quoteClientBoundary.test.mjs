// FULL-039: SOURCE contracts only, not Firestore-rules evaluation or a connected quote workflow.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const rawRules = readFileSync(new URL("../../firestore.rules", import.meta.url), "utf8");
const rules = rawRules.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/\/\/[^\n]*/g, " ");
const start = rules.indexOf("match /job_quotes/{quoteId}");
assert.ok(start >= 0);
const quote = rules.slice(start, rules.indexOf("match /notifications/", start));
const permission = action => quote.match(new RegExp(`allow ${action}:\\s*if\\s*([^;]+);`))?.[1].trim();
const fixtures = readFileSync(new URL("../../rules-test/firestore.rules.test.mjs", import.meta.url), "utf8");

test("FULL-039: no client may rewrite a stored quote, including legacy or role-scoped administrators", () => {
  assert.equal(permission("update"), "false");
  assert.doesNotMatch(quote, /allow\s+(?:write|[^:;]*,)[^:;]*:/);
});

test("FULL-039: no client may erase a quote, including its freshly authenticated author", () => {
  assert.equal(permission("delete"), "false");
  assert.doesNotMatch(permission("delete"), /canMonitorJobs|hasFreshAuth/);
});

test("FULL-039: quote read and legacy create gates remain present without invented decision endpoints", () => {
  const read = permission("read");
  for (const condition of ["isAuthenticated()", "resource.data.workerId == request.auth.uid", "isAdmin()", "postedByUid == request.auth.uid"]) {
    assert.ok(read.includes(condition), condition);
  }
  const create = permission("create");
  for (const condition of ["isAuthenticated()", "isWorkerKycApproved()", "request.resource.data.workerId == request.auth.uid", "hasLicenceForTrade(", "totalQuoteMinor > 0"]) {
    assert.ok(create.includes(condition), condition);
  }
  assert.doesNotMatch(create, /canMonitorJobs\(\)/);
});

test("FULL-039: quote emulator fixtures require denial, not retired override or fresh-owner deletion success", () => {
  for (const title of [
    "N8: an admin client cannot resolve a quote through an unaudited direct update",
    "N8: a worker cannot erase a stored quote even with fresh auth",
  ]) {
    const at = fixtures.indexOf(`test("${title}"`);
    assert.ok(at >= 0, title);
    const block = fixtures.slice(at, fixtures.indexOf("\ntest(", at + 1));
    assert.match(block, /await assertFails\(/);
    assert.doesNotMatch(block, /assertSucceeds\(/);
  }
});

const createGate = permission("create");
const shape = quote.match(/function isPendingQuoteSubmission\(\)\s*\{([\s\S]*?)\n\s*\}/)?.[1] ?? "";

test("FULL-039: quote creation invokes an explicit pending-submission schema", () => {
  assert.ok(createGate.includes("isPendingQuoteSubmission()"));
  const keys = [...(shape.match(/keys\(\)\.hasOnly\(\s*\[([^\]]*)\]/)?.[1] ?? "").matchAll(/'([^']+)'/g)].map(m => m[1]).sort();
  assert.deepEqual(keys, ["id", "jobId", "workerId", "workerName", "proposedRate", "proposedHours", "totalQuoteMinor", "notes", "status", "submittedAt", "respondedAt", "platformFeePolicyVersion", "platformFeeBps"].sort());
});

test("FULL-039: a client cannot create accepted, rejected, withdrawn or implicitly pending quote state", () => {
  assert.ok(shape.includes("request.resource.data.status == 'PENDING'"));
  assert.doesNotMatch(shape, /get\('status'/, "status must be explicit, not fabricated when missing");
  assert.ok(shape.includes("request.resource.data.get('respondedAt', 0) == 0"));
});

test("FULL-039: an optional quote payload id must match its stored document id", () => {
  assert.ok(shape.includes("request.resource.data.get('id', quoteId) == quoteId"));
});

test("FULL-039: newly stored quote money is integral and all numeric fields are bounded", () => {
  assert.ok(shape.includes("request.resource.data.totalQuoteMinor is int"));
  for (const field of ["totalQuoteMinor", "proposedRate", "proposedHours"]) {
    assert.ok(shape.includes(`request.resource.data.${field} <= 9007199254740991`), field);
    assert.ok(createGate.includes(`request.resource.data.${field} > 0`), field);
  }
});

test("FULL-039: optional quote display and timestamp fields cannot carry arbitrary structures", () => {
  for (const field of ["workerName", "notes"]) assert.ok(shape.includes(`request.resource.data.get('${field}', '') is string`));
  for (const field of ["respondedAt", "submittedAt"]) assert.ok(shape.includes(`request.resource.data.get('${field}', 0) is int`));
  assert.ok(shape.includes("request.resource.data.get('submittedAt', 0) >= 0"));
  assert.ok(shape.includes("request.resource.data.get('submittedAt', 0) <= 9007199254740991"));
});
