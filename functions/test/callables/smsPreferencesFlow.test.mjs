import test from "node:test";
import assert from "node:assert/strict";
import { FakeFirestore, loadBackendWithFakeFirestore } from "../support/fakeFirestore.mjs";
import { firestoreStore, canContact, sendOne } from "../../lib/messaging/service.js";
import { DEFAULT_COST_LIMITS } from "../../lib/messaging/deliveryTracking.js";
const USER={auth:{uid:"account_a",token:{}}};
const phone="+256772123456", key="256772123456";
async function fixture(t,seed={}) {
  const fake=new FakeFirestore(seed);
  const {lib,admin}=await loadBackendWithFakeFirestore(fake);
  const descriptor=Object.getOwnPropertyDescriptor(admin,"auth");
  let account={uid:"account_a",phoneNumber:phone,disabled:false};
  Object.defineProperty(admin,"auth",{configurable:true,get:()=>()=>({getUser:async uid=>{assert.equal(uid,"account_a");return account;}})});
  t.after(()=>descriptor?Object.defineProperty(admin,"auth",descriptor):delete admin.auth);
  return {fake,lib,store:firestoreStore(fake),account:value=>account=value,change:data=>lib.updateMySmsPreference.run({sessionUid:"account_a",...data},USER)};
}
test("SMS preferences require authentication and account-switch binding",async t=>{
  const f=await fixture(t);
  await assert.rejects(f.lib.updateMySmsPreference.run({enabled:false},{}),e=>e.code==="unauthenticated");
  await assert.rejects(f.change({sessionUid:"other",enabled:false}),e=>e.code==="permission-denied");
  assert.equal(f.fake.writes.length,0);
});
test("preference payload cannot select another phone or another account",async t=>{
  const f=await fixture(t);
  const answer=await f.change({enabled:false,phoneNumber:"+256752123456",uid:"stranger"});
  assert.equal(answer.effectiveEnabled,false);
  assert.equal(f.fake.rows("sms_user_preferences").get(key).enabled,false);
  assert.equal(f.fake.rows("sms_user_preferences").has("256752123456"),false);
  assert.equal([...f.fake.rows("consent_ledger").values()][0].uid,"account_a");
});
test("an unverified or disabled account cannot write SMS preferences",async t=>{
  const f=await fixture(t);f.account({uid:"account_a",disabled:false});
  await assert.rejects(f.change({enabled:false}),e=>e.code==="failed-precondition");
  f.account({uid:"account_a",phoneNumber:phone,disabled:true});
  await assert.rejects(f.change({enabled:false}),e=>e.code==="failed-precondition");
  assert.equal(f.fake.writes.length,0);
});
test("preference reads and repeated identical changes do not fabricate consent events",async t=>{
  const f=await fixture(t);assert.equal((await f.change({})).effectiveEnabled,true);assert.equal(f.fake.writes.length,0);
  await f.change({enabled:false});await f.change({enabled:false});
  assert.equal(f.fake.rows("consent_ledger").size,1);
  await f.change({enabled:true});assert.equal(f.fake.rows("consent_ledger").size,2);
});
test("local opt-out suppresses actual job sends without blocking requested OTP or security",async t=>{
  const f=await fixture(t);await f.change({enabled:false});
  assert.equal((await canContact(f.store,phone,"job_district_alert")).allowed,false);
  assert.equal((await canContact(f.store,phone,"otp")).allowed,true);
  assert.equal((await canContact(f.store,phone,"security_alert")).allowed,true);
  let sent=false;
  const result=await sendOne({store:f.store,provider:{name:"ugatext",send:async()=>{sent=true;throw new Error("must not send");}},
    limits:DEFAULT_COST_LIMITS,counters:{monthSpendUgx:0,todayCount:0,workerTodayCount:0,clientTodayCount:0,jobCount:0},now:Date.now(),
    message:{id:"job_1",notificationId:"job_1",purpose:"job_alert",to:phone,body:"New job. Open the app."}});
  assert.equal(result.errorKind,"SUPPRESSED");assert.equal(sent,false);assert.equal(f.fake.rows("sms_spend_reservations").size,0);
});
test("enabling a local preference never erases a provider or inbound STOP",async t=>{
  const f=await fixture(t,{sms_suppressions:{[key]:{active:true,source:"inbound_sms",reason:"stop_keyword"}},sms_user_preferences:{[key]:{enabled:false}}});
  const result=await f.change({enabled:true});
  assert.deepEqual(result,{enabled:true,effectiveEnabled:false,providerSuppressed:true});
  assert.equal(f.fake.rows("sms_suppressions").get(key).active,true);
  assert.equal((await canContact(f.store,phone)).allowed,false);
});
test("an invalid preference is rejected without any state or ledger writes",async t=>{
  const f=await fixture(t);await assert.rejects(f.change({enabled:"false"}),e=>e.code==="invalid-argument");assert.equal(f.fake.writes.length,0);
});
test("a failed preference transaction cannot report success or leave a missing consent event",async t=>{
  const f=await fixture(t);const run=f.fake.runTransaction.bind(f.fake);
  f.fake.runTransaction=operation=>run(async tx=>{await operation(tx);throw new Error("commit refused");});
  await assert.rejects(f.change({enabled:false}),/commit refused/);
  assert.equal(f.fake.rows("sms_user_preferences").size,0);assert.equal(f.fake.rows("consent_ledger").size,0);
});
