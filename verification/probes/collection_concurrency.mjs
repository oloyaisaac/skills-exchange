/**
 * R04 orchestration probe, not a substitute for the Firestore transaction test. Run with Node 22:
 *   node verification/probes/collection_concurrency.mjs
 * Two callers race before the fake store contains a pending record. A safe implementation must
 * reserve atomically before issuing RequestToPay and make at most one provider call. No network,
 * provider or Firestore is used here. This probe does not establish the whole production design.
 */
import assert from 'node:assert/strict';
import { initiateCollection } from '../../functions/src/momoCollection.ts';

let providerCalls = 0;
let pending = null;
let reserved = null;
let reference = 0;
const records = [];
const deps = {
  randomUuid: () => `reference-${++reference}`,
  now: () => 1000,
  getJob: async () => ({ postedByUid: 'u', status: 'REQUESTED', escrowStatus: 'QUOTE_PENDING',
    grandTotal: 100, momoPhoneNumber: '+256700000001' }),
  findPendingCollection: async () => pending,
  acquireToken: async () => ({ ok: true, token: 'test-token' }),
  requestToPay: async () => {
    providerCalls++;
    await new Promise(resolve => setTimeout(resolve, 25));
    return { statusCode: 202 };
  },
  reserveCollection: async (input, transactionId, providerReferenceId) => {
    if (reserved) return { ok: false, error: { code: 'duplicate_request', message: 'Already reserved', transactionId: reserved } };
    reserved = transactionId;
    const record = { transactionId, providerReferenceId, jobId: input.jobId, status: 'PENDING' };
    records.push(record); pending = record;
    return { ok: true, amountUgx: 100, payerMsisdn: '256700000001' };
  },
};
const env = {
  MOMO_ENVIRONMENT: 'sandbox', MOMO_BASE_URL: 'https://sandbox.momodeveloper.mtn.com',
  MTN_SUBSCRIPTION_KEY: 'test', MTN_API_USER: 'test', MTN_API_KEY: 'test',
};
const input = { jobId: 'job', callerUid: 'u', env };
await Promise.all([initiateCollection(input, deps), initiateCollection(input, deps)]);
console.log(JSON.stringify({ providerCalls, transactionIds: records.map(record => record.transactionId) }));
assert.equal(providerCalls, 1, 'Concurrent attempts must not issue multiple provider calls');
