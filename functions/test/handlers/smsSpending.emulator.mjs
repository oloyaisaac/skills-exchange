import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import admin from "firebase-admin";
import { firestoreStore, sendOne, applyDeliveryObservation } from "../../lib/messaging/service.js";
import { claimSosDispatch } from "../../lib/sosDispatchClaim.js";
import { DEFAULT_COST_LIMITS, dayKey } from "../../lib/messaging/deliveryTracking.js";
import { startBudgetedOtp } from "../../lib/messaging/otpAccounting.js";

// No default credentials, production project or actual SMS transport is permitted in these tests.
assert.ok(process.env.FIRESTORE_EMULATOR_HOST,"Run this suite through the Firestore emulator");
const projectId=process.env.GCLOUD_PROJECT??process.env.GOOGLE_CLOUD_PROJECT??"demo-skills-exchange";
assert.ok(projectId.startsWith("demo-"),"Only a demo project may run SMS spending acceptance tests");
const app=admin.initializeApp({projectId},`sms-spending-${randomUUID()}`);
const db=app.firestore();
test.after(()=>app.delete());
async function fixture(t, month, budget=300000, providerCost=25) {
  const now=Date.UTC(2100,month,1,12), day=dayKey(now), monthKey=day.slice(0,7);
  // Reset only this suite's artificial future windows and global circuit in the demo emulator.
  for(const path of [`sms_cost_daily/${day}`,`sms_cost_month/${monthKey}`,`sms_spend_windows/day_${day}`,`sms_spend_windows/month_${monthKey}`,"sms_spend_windows/control"]) await db.doc(path).delete();
  let calls=0;
  const touched=new Set();
  t.after(async()=>{for(const path of touched) await db.doc(path).delete();});
  const store=firestoreStore({doc:path=>db.doc(path),collection:name=>db.collection(name),
    runTransaction:operation=>db.runTransaction(tx=>operation({get:ref=>tx.get(ref),set:(ref,data,options)=>{touched.add(ref.path);return options?tx.set(ref,data,options):tx.set(ref,data);}}))}), provider={name:"ugatext",send:async()=>{calls++;return {providerMessageId:`ugt_test_${randomUUID()}`,status:"queued",segments:1,cost:providerCost,currency:"UGX",sandbox:false};}};
  const prefix=randomUUID();
  const limits={...DEFAULT_COST_LIMITS,monthlyBudgetUgx:budget,maxSmsPerDay:0,maxSmsPerWorkerPerDay:0,maxSmsPerClientPerDay:0,maxSmsPerJob:0,minWalletBalanceUgx:0};
  const counters={monthSpendUgx:0,todayCount:0,workerTodayCount:0,clientTodayCount:0,jobCount:0};
  const send=(id,purpose="job_alert")=>sendOne({store,provider,limits,now,counters,
    message:{id:`${prefix}_${id}`,notificationId:`${prefix}_${id}`,purpose,to:"+256772123456",body:"Test opportunity. Open the app."}});
  return {store,send,now,day,monthKey,limits,counters,calls:()=>calls};
}
test("Firestore transactions reserve the last SMS budget slot once across competing sends",async t=>{
  const f=await fixture(t,0,25);const results=await Promise.all([f.send("a"),f.send("b")]);
  assert.equal(results.filter(x=>x.ok).length,1);assert.equal(f.calls(),1);
  assert.equal((await db.doc(`sms_cost_month/${f.monthKey}`).get()).get("costUgx"),25);
  assert.equal((await db.doc(`sms_spend_windows/month_${f.monthKey}`).get()).get("heldUgx"),0);
});
test("Firestore retries cannot send or account for one logical SMS event twice",async t=>{
  const f=await fixture(t,1);await Promise.all([f.send("same"),f.send("same")]);await f.send("same");
  assert.equal(f.calls(),1);assert.equal((await db.doc(`sms_cost_daily/${f.day}`).get()).get("messages"),1);
  assert.equal((await db.doc(`sms_cost_month/${f.monthKey}`).get()).get("costUgx"),25);
});
test("Firestore receipt status, dedupe marker and delivery totals survive concurrent callbacks atomically",async t=>{
  const f=await fixture(t,2);const sent=await f.send("a");const eventKey=`evt_${randomUUID()}`;
  const observation={providerMessageId:sent.record.providerMessageId,eventId:eventKey,status:"delivered",occurredAt:f.now+1000};
  const observe=()=>applyDeliveryObservation({store:f.store,eventKey,observation,now:f.now+1000});
  const results=await Promise.all([observe(),observe()]);assert.equal(results.filter(x=>x.applied).length,1);
  assert.equal((await db.doc(`sms_cost_daily/${f.day}`).get()).get("delivered"),1);
  assert.equal((await db.doc(`sms_messages/${sent.record.id}`).get()).get("status"),"delivered");
});

test("Firestore price overruns open a durable circuit; alert acknowledgement cannot reset SMS or Verify reservations",async t=>{
  const f=await fixture(t,5,300000,50);const accepted=await f.send("overrun");
  assert.equal(accepted.ok,true);assert.equal(accepted.record.cost,50);
  assert.equal((await db.doc(`sms_cost_month/${f.monthKey}`).get()).get("costUgx"),50);
  assert.equal((await db.doc(`sms_spend_windows/month_${f.monthKey}`).get()).get("heldUgx"),0);
  const controlPath="sms_spend_windows/control",control=await db.doc(controlPath).get();
  assert.equal(control.get("open"),true);assert.equal(control.get("reason"),"provider_cost_exceeded_reservation");
  const alerts=await db.collection("sms_admin_alerts").where("messageId","==",accepted.record.id).get();
  assert.equal(alerts.size,1);assert.equal(alerts.docs[0].get("acknowledgedAt"),null);
  await alerts.docs[0].ref.update({acknowledgedAt:f.now+1000});
  assert.equal((await db.doc(controlPath).get()).get("open"),true);
  assert.equal((await f.send("blocked_job")).refusal,"sms_spending_circuit_open");
  assert.equal((await f.send("blocked_security","security_alert")).refusal,"sms_spending_circuit_open");
  let otpCalls=0;
  const otpService={testMode:false,start:async()=>{otpCalls++;return {verificationId:"verify_emulator",expiresAt:f.now+300000,
    resendAfter:f.now+60000,testMode:false,costUgx:25};}};
  await assert.rejects(startBudgetedOtp({store:f.store,service:otpService,phone:"+256772123456",messageId:`otp_${randomUUID()}`,
    now:f.now+2000,limits:f.limits,counters:f.counters}),error=>error.kind==="PHONE_RATE_LIMITED");
  assert.equal(f.calls(),1);assert.equal(otpCalls,0);
});

test("Firestore SOS claims serialize duplicate jobs without suppressing every alarm",async t=>{
  const f=await fixture(t,3);const jobId=`sos_job_${randomUUID()}`;
  await f.store.set(`jobs/${jobId}`,{postedByUid:`owner_${jobId}`,assignedProviderUid:`worker_${jobId}`});
  const ids=[`a_${jobId}`,`b_${jobId}`];
  for(const id of ids) await f.store.set(`sosIncidents/${id}`,{jobId,status:"ACTIVE",postedByUid:"forged-owner",assignedProviderUid:"forged-worker",raisedAt:0});
  const results=await Promise.all(ids.map(id=>claimSosDispatch(f.store,id,f.now)));
  assert.equal(results.filter(result=>result.allowed).length,1);
  const incidents=await Promise.all(ids.map(id=>f.store.get(`sosIncidents/${id}`)));
  assert.equal(incidents.filter(row=>row.dispatch.status==="ATTEMPTING").length,1);
  assert.equal(incidents.filter(row=>row.dispatch.suppressed==="DUPLICATE").length,1);
});

test("Firestore SOS throttles serialize different jobs sharing the same participants",async t=>{
  const f=await fixture(t,4);const actor=`sos_actor_${randomUUID()}`;const ids=[];
  for(let i=0;i<5;i++){
    const id=`sos_${actor}_${i}`;ids.push(id);
    await f.store.set(`jobs/${id}`,{postedByUid:actor});
    await f.store.set(`sosIncidents/${id}`,{jobId:id,status:"ACTIVE",postedByUid:actor});
  }
  const results=await Promise.all(ids.map(id=>claimSosDispatch(f.store,id,f.now)));
  assert.equal(results.filter(result=>result.allowed).length,3);
  assert.equal((await f.store.get(`users/${actor}/sosRateLimits/sos`)).count,3);
});
