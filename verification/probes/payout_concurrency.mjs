// R04 diagnostic of the currently unsafe payout path. Offline injected fakes only; no provider
// or Firestore contact. Run with Node 22: node verification/probes/payout_concurrency.mjs
import assert from 'node:assert/strict';
import { initiatePayout } from '../../functions/src/momoDisbursement.ts';
const env = { MOMO_ENVIRONMENT: 'sandbox', MOMO_BASE_URL: 'https://sandbox.momodeveloper.mtn.com',
  MTN_SUBSCRIPTION_KEY: 'test', MTN_API_USER: 'test', MTN_API_KEY: 'test' };
const input = { jobId: 'job', clientUid: 'owner', amountUgx: 100, expectedAmountUgx: 100,
  workerMomoNumber: '+256700000001', payeeWorkerId: 'worker', payeeResolvedServerSide: true,
  payoutId: 'PAYOUT-job', env };
let references = [], persisted = [], sequence = 0, release;
const barrier = new Promise(resolve => { release = resolve; });
const deps = {
  outboundEnabled: true, // Probe the unsafe underlying algorithm; real backend blocks it.
  findPendingPayout: async () => null,
  getJob: async () => ({ postedByUid: 'owner', status: 'COMPLETED', escrowStatus: 'FUNDS_LOCKED_IN_ESCROW',
    laborTotal: 100, assignedWorkerId: 'worker' }),
  acquireToken: async () => ({ ok: true, token: 'test' }),
  now: () => 1234, randomUuid: () => `reference-${++sequence}`,
  requestPayout: async (_config, _token, ref) => {
    references.push(ref);
    if (references.length === 2) release();
    await barrier;
    return { statusCode: 202 };
  },
  persistPayout: async record => { persisted.push(record); },
};
const outcomes = await Promise.all([initiatePayout(input, deps), initiatePayout(input, deps)]);
assert.equal(references.length, 2);
assert.equal(new Set(references).size, 2);
assert.equal(outcomes.filter(x => x.ok).length, 2);
assert.equal(new Set(persisted.map(x => x.payoutId)).size, 1);
const timeoutRecords = [];
const timeout = await initiatePayout(input, { ...deps, requestPayout: async () =>
  ({ networkError: true, timeout: true, error: 'simulated timeout' }),
  persistPayout: async record => { timeoutRecords.push(record); } });
assert.equal(timeout.ok, false);
assert.equal(timeoutRecords[0].status, 'PAYOUT_FAILED');
console.log(JSON.stringify({ concurrentProviderCalls: references.length, distinctReferences: new Set(references).size,
  payoutDocumentIds: [...new Set(persisted.map(x => x.payoutId))], timeoutStoredStatus: timeoutRecords[0].status }));
