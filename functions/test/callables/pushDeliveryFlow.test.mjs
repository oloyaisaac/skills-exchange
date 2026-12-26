import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { FakeFirestore, loadBackendWithFakeFirestore } from "../support/fakeFirestore.mjs";
import { privatePushEnvelope, registrationEvidence } from "../../lib/pushDelivery.js";
import { assessReachability } from "../../lib/messaging/notificationPolicy.js";
const TOKEN="fcm_token_0123456789abcdefghijklmnop";
const A={auth:{uid:"account_a",token:{}}};
const B={auth:{uid:"account_b",token:{}}};
async function fixture(seed={}) {
  const fake=new FakeFirestore(seed);const loaded=await loadBackendWithFakeFirestore(fake);return {...loaded,fake};
}
test("registering the same token on another account removes its previous owner atomically",async()=>{
  const {lib,fake}=await fixture();
  await lib.registerPushToken.run({token:TOKEN},A);
  await lib.registerPushToken.run({token:TOKEN,uid:"account_a"},B);
  assert.equal(fake.rows("users/account_a/push_tokens").size,0);
  assert.equal(fake.rows("users/account_b/push_tokens").size,1);
  const previousOwner = await lib.clearMyPushTokens.run({token:TOKEN,uid:"account_b"},A);
  assert.deepEqual(previousOwner,{cleared:true,count:0},"a transferred token is no longer owned by the previous account");
  assert.equal(fake.rows("users/account_b/push_tokens").size,1,"previous owner cannot clear the new owner's token");
  assert.deepEqual(await lib.clearMyPushTokens.run({token:TOKEN},B),{cleared:true,count:1});
  assert.equal(fake.rows("users/account_b/push_tokens").size,0);
  assert.deepEqual(await lib.clearMyPushTokens.run({token:TOKEN},B),{cleared:true,count:0},"repeating clear does not invent another deleted registration");
});
test("same-account registration preserves createdAt and refreshes server evidence",async()=>{
  const {lib,fake}=await fixture({"users/account_a/push_tokens":{[encodeURIComponent(TOKEN)]:{token:TOKEN,createdAt:123,updatedAt:123}}});
  await lib.registerPushToken.run({token:TOKEN},A);
  const record=fake.rows("users/account_a/push_tokens").get(encodeURIComponent(TOKEN));
  assert.equal(record.createdAt,123);assert.ok(record.updatedAt>123);
});
test("token registration query saturation refuses rather than partially transferring ownership",async()=>{
  const seed=Object.fromEntries(Array.from({length:51},(_,i)=>[`users/user_${i}/push_tokens`,{[TOKEN]:{token:TOKEN}}]));
  const {lib,fake}=await fixture(seed);
  await assert.rejects(lib.registerPushToken.run({token:TOKEN},A),e=>e.code==="resource-exhausted");
  assert.equal(fake.rows("users/account_a/push_tokens").size,0);
  assert.equal(fake.rows("users/user_0/push_tokens").size,1);
});
async function invalidToken(token) {
  const {lib,fake}=await fixture();
  await assert.rejects(lib.registerPushToken.run({token},A),e=>e.code==="invalid-argument");
  assert.equal(fake.writes.length,0);
}
test("short token never registers",()=>invalidToken("short"));
test("oversized token never registers",()=>invalidToken("x".repeat(1025)));
test("token containing a slash never registers",()=>invalidToken("token_with_slash_123456789/"));
test("token containing spaces never registers",()=>invalidToken("token with spaces 123456789"));
test("a private push uses data-only account-bound routing and a bounded TTL",()=>{
  const envelope=privatePushEnvelope({uid:"account_a",title:"Notice",body:"Open the app",data:{recipientUid:"attacker",jobId:"job_1"},now:1000});
  assert.equal(envelope.data.recipientUid,"account_a");
  assert.equal(envelope.notification,undefined);assert.equal(envelope.android.ttl,3600000);
});
test("an offer push cannot outlive its exact deadline",()=>{
  const make=expiresAt=>privatePushEnvelope({uid:"a",title:"Offer",body:"Open the app",data:{expiresAt:String(expiresAt)},now:1000});
  assert.equal(make(25000).android.ttl,24000);
  assert.equal(make(1000),null);assert.equal(make(999),null);
});
test("real registration rows, not unwritten profile flags, determine push reachability",()=>{
  const now=Date.now();const evidence=registrationEvidence([{token:TOKEN,notificationsAllowed:true,updatedAt:now}],now);
  assert.equal(assessReachability({...evidence,now}),"push_reliable");
  assert.equal(assessReachability({...registrationEvidence([],now),now}),"unknown");
  assert.equal(registrationEvidence([{token:TOKEN,notificationsAllowed:true,updatedAt:now+1}],now).hasPushToken,false);
});
test("private topics are not a delivery fallback and pending taps have unique intent identities",()=>{
  const source=readFileSync("src/index.ts","utf8");
  assert.ok(!source.includes('topic: `user_${userId}`'));
  const android=readFileSync("../app/src/main/java/com/example/data/remote/SkillsExchangeMessagingService.kt","utf8");
  assert.ok(android.includes('notificationData["recipientUid"] != currentUid'));
  assert.ok(android.includes('data = android.net.Uri.parse('));
});
const active=extra=>({candidateUids:["account_a","account_b"],status:"ACTIVE",deadline:Date.now()+60000,...extra});
test("only a candidate can record viewing this precise opportunity",async()=>{
  const {lib,fake}=await fixture({dispatch_attempts:{dispatch_job_1_1:active()}});
  await assert.rejects(lib.recordOpportunityViewed.run({jobId:"job_1",attemptNumber:1},{}),e=>e.code==="unauthenticated");
  await assert.rejects(lib.recordOpportunityViewed.run({jobId:"job_1",attemptNumber:1},{auth:{uid:"stranger"}}),e=>e.code==="permission-denied");
  await lib.recordOpportunityViewed.run({jobId:"job_1",attemptNumber:1,uid:"account_b"},A);
  await lib.recordOpportunityViewed.run({jobId:"job_1",attemptNumber:1},A);
  const attempt=fake.rows("dispatch_attempts").get("dispatch_job_1_1");
  assert.deepEqual(attempt.viewedUids,["account_a"]);
  assert.equal(attempt.status,"ACTIVE");assert.equal(attempt.winnerUid,undefined);
});
test("expired/closed offers cannot acquire new presentation acknowledgements",async()=>{
  const {lib,fake}=await fixture({dispatch_attempts:{dispatch_job_1_1:active({deadline:Date.now()-1})}});
  const result=await lib.recordOpportunityViewed.run({jobId:"job_1",attemptNumber:1},A);
  assert.equal(result.recorded,false);assert.equal(fake.writes.length,0);
});

test("a token with denied/unknown notification permission is not assumed reachable",()=>{
  const now=Date.now();
  assert.equal(registrationEvidence([{token:TOKEN,updatedAt:now,notificationsAllowed:false}],now).hasPushToken,false);
  assert.equal(registrationEvidence([{token:TOKEN,updatedAt:now}],now).hasPushToken,false);
});
