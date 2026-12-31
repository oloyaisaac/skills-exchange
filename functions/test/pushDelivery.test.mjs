import test from "node:test";
import assert from "node:assert/strict";
import { privatePushEnvelope, registrationEvidence } from "../lib/pushDelivery.js";
import { assessReachability } from "../lib/messaging/notificationPolicy.js";
const TOKEN="fcm_token_0123456789abcdefghijklmnop";

test("push TTL is capped even when an input deadline is months away",()=>{
  const envelope=privatePushEnvelope({uid:"u",title:"Update",body:"Open app",data:{expiresAt:"9999999999999"},now:1000});
  assert.equal(envelope.android.ttl,3600000);
  assert.equal(envelope.notification,undefined);
});
test("a private envelope cannot override the authenticated recipient with caller data",()=>{
  const envelope=privatePushEnvelope({uid:"owner",title:"Server title",body:"Server body",data:{recipientUid:"other",title:"other title",body:"other body"},now:1000});
  assert.equal(envelope.data.recipientUid,"owner");
  assert.equal(envelope.data.title,"Server title");
  assert.equal(envelope.data.body,"Server body");
});
test("registration evidence selects the newest valid permitted registration, not a future or denied device",()=>{
  const evidence=registrationEvidence([
    {token:TOKEN,updatedAt:1000,notificationsAllowed:true},
    {token:TOKEN,updatedAt:2000,notificationsAllowed:true},
    {token:TOKEN,updatedAt:4000,notificationsAllowed:true},
    {token:TOKEN,updatedAt:2500,notificationsAllowed:false},
    {token:"short",updatedAt:2700,notificationsAllowed:true},
    {token:TOKEN,updatedAt:NaN,notificationsAllowed:true},
  ],3000);
  assert.equal(evidence.lastTokenRegistrationAt,2000);
  assert.equal(evidence.hasPushToken,true);
});
test("registration bookkeeping retains stale and uncertain distinctions without profile writers",()=>{
  const now=Date.now();
  const assess=age=>assessReachability({...registrationEvidence([{token:TOKEN,updatedAt:now-age,notificationsAllowed:true}],now),now});
  assert.equal(assess(4*3600000),"push_uncertain");
  assert.equal(assess(73*3600000),"push_stale");
});
test("missing permission or malformed timestamps never fabricate reachable state",()=>{
  assert.deepEqual(registrationEvidence([{token:TOKEN,updatedAt:0,notificationsAllowed:true},{token:TOKEN,updatedAt:1000}],2000),
    {hasPushToken:false,lastTokenRegistrationAt:undefined});
  assert.equal(privatePushEnvelope({uid:"u",title:"Offer",body:"Open app",data:{expiresAt:"1000"},now:1000}),null);
});
