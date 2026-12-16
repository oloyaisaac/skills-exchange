import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { validateQuoteProposal } from "../lib/quoteWorkflow.js";
const proposal = extra => ({ jobId: "job", proposedRate: 25000, proposedHours: 2, notes: "Labour only", ...extra });

test("FULL-021 proposal: decimal multiplication is exact and only a whole-UGX agreed total is collectable", () => {
  for (const [rate, hours, total] of [[12.5, 2, 25], [0.1, 10, 1], [1e-7, 1e7, 1], [25000, 2, 50000]]) {
    const result = validateQuoteProposal(proposal({ proposedRate: rate, proposedHours: hours }));
    assert.equal(result.laborTotal, total); assert.equal(result.totalQuoteMinor, total * 100);
  }
  for (const [rate, hours] of [[0.1, 0.2], [1.125, 1], [90071992547410, 1], [Number.MIN_VALUE, 1]]) {
    assert.throws(() => validateQuoteProposal(proposal({ proposedRate: rate, proposedHours: hours })), e => e.code === "invalid-argument");
  }
});

test("FULL-021 proposal: strict identity, shape, notes and numeric types reject before writes", () => {
  for (const data of [null, [], true, "quote", proposal({ jobId: ".." }), proposal({ jobId: "a/b" }),
    proposal({ jobId: "a\n" }), proposal({ jobId: "x".repeat(129) }), proposal({ notes: [] }), proposal({ notes: "x".repeat(501) }),
    proposal({ workerId: "forged" }), proposal({ proposedRate: "25000" }), proposal({ proposedHours: false }),
    proposal({ proposedRate: Infinity }), proposal({ proposedRate: -1 }), proposal({ proposedHours: 0 })]) {
    assert.throws(() => validateQuoteProposal(data), e => e.code === "invalid-argument");
  }
});

test("FULL-021 Android boundary: production mutations use server receipts, not legacy Room helpers", () => {
  const source = readFileSync(new URL("../../app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt", import.meta.url), "utf8");
  const submit = source.slice(source.indexOf("    suspend fun submitQuote("), source.indexOf("    internal suspend fun submitQuoteInternal("));
  const respond = source.slice(source.indexOf("    suspend fun respondToQuote("), source.indexOf("    internal suspend fun respondToQuoteInternal("));
  assert.match(submit, /submitConnectedQuote\(/); assert.match(respond, /respondToConnectedQuote\(/);
  for (const method of [submit, respond]) {
    assert.match(method, /QuoteWorkflowDecoder.decision/); assert.match(method, /CancellationException/);
    assert.doesNotMatch(method, /return (?:submitQuoteInternal|respondToQuoteInternal)\(/);
    assert.doesNotMatch(method, /db\.|insertQuote\(|updateJobAssignment\(/);
  }
  assert.match(respond, /shownTerms == null/);
  assert.match(submit, /may already have saved it/); assert.match(respond, /may already have committed/);
});

test("FULL-021 shared readback: comparison screen gates decisions on confirmed server state, not cached Room quotes", () => {
  const source = readFileSync(new URL("../../app/src/main/java/com/example/ui/screens/MainScreen.kt", import.meta.url), "utf8");
  const comparison = source.slice(source.indexOf("    if (isQuoteComparisonOpen"), source.indexOf("    if (isChatOpen"));
  assert.match(comparison, /observeConnectedQuoteState/); assert.match(comparison, /sharedQuoteRead.confirmed/);
  assert.doesNotMatch(comparison, /getQuotesForJob\(/); assert.doesNotMatch(comparison, /saved on this device/);
  assert.match(comparison, /Acceptance does not mean payment or funding/);
});
