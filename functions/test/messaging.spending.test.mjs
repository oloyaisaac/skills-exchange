import test from "node:test";
import assert from "node:assert/strict";
import { FakeFirestore } from "./support/fakeFirestore.mjs";
import { sendOne, firestoreStore, recordCost, applyDeliveryObservation } from "../lib/messaging/service.js";
import { DEFAULT_COST_LIMITS, securityLimitsFromEnv } from "../lib/messaging/deliveryTracking.js";
import { SmsProviderError } from "../lib/messaging/smsProvider.js";
import { estimateSmsCost } from "../lib/messaging/spending.js";

const NOW = Date.UTC(2026,10,24,10);
const counters = {monthSpendUgx:0,todayCount:0,workerTodayCount:0,clientTodayCount:0,jobCount:0};
const limits = {...DEFAULT_COST_LIMITS, minWalletBalanceUgx:0};
const request = (id, extra={}) => ({id,notificationId:id,purpose:"job_alert",to:"+256772123456",body:"New job. Open Skills Exchange.",workerUid:"w",clientId:"c",jobId:"j",...extra});
function fixture(seed={}) {
  const db=new FakeFirestore(seed), store=firestoreStore(db);
  let calls=0;
  const provider={name:"ugatext",async send(){calls++;await new Promise(setImmediate);return {providerMessageId:`ugt_${calls}`,status:"queued",segments:1,cost:25,currency:"UGX",sandbox:false};}};
  const send=(id,settings={})=>sendOne({store,provider,limits,counters,now:NOW,message:request(id),...settings});
  return {db,store,provider,send,get calls(){return calls;}};
}
const daily=f=>f.db.rows("sms_cost_daily").get("2026-11-24");
const month=f=>f.db.rows("sms_cost_month").get("2026-11");
const held=f=>f.db.rows("sms_spend_windows").get("month_2026-11")?.heldUgx??0;
const closedTransaction=()=>Object.assign(new Error("3 INVALID_ARGUMENT: Transaction is invalid or closed."),{code:3});

test("the Firestore adapter restarts only the exact closed-transaction read before commit",async()=>{
  const f=fixture(),run=f.db.runTransaction.bind(f.db);let attempts=0;
  f.db.runTransaction=operation=>{
    attempts++;
    return run(tx=>operation({
      get:ref=>attempts===1?Promise.reject(closedTransaction()):tx.get(ref),
      set:(...args)=>tx.set(...args),
    }));
  };
  const result=await f.store.atomic(async tx=>{
    const current=await tx.get("sms_spend_windows/probe");
    await tx.set("sms_spend_windows/probe",{used:Number(current?.used??0)+1});
    return Number(current?.used??0);
  });
  assert.equal(result,0);assert.equal(attempts,2);
  assert.equal(f.db.rows("sms_spend_windows").get("probe").used,1);
});

test("the Firestore adapter does not retry unrelated read errors or closed-transaction commit errors",async()=>{
  const f=fixture(),run=f.db.runTransaction.bind(f.db);let attempts=0;
  const unrelated=Object.assign(new Error("Invalid query"),{code:3});
  f.db.runTransaction=operation=>{
    attempts++;
    return run(tx=>operation({get:()=>Promise.reject(unrelated),set:(...args)=>tx.set(...args)}));
  };
  await assert.rejects(f.store.atomic(tx=>tx.get("sms_spend_windows/probe")),error=>error===unrelated);
  assert.equal(attempts,1);

  const commitFailure=closedTransaction();attempts=0;
  f.db.runTransaction=operation=>{
    attempts++;
    return run(async tx=>{await operation(tx);throw commitFailure;});
  };
  await assert.rejects(f.store.atomic(tx=>tx.get("sms_spend_windows/probe")),error=>error===commitFailure);
  assert.equal(attempts,1);
});

test("transactional send holds capacity and writes uncertainty before provider HTTP",async()=>{
  const f=fixture();
  f.provider.send=async()=>{assert.equal(held(f),25);assert.equal(f.db.rows("sms_messages").get("a").status,"unknown");return {providerMessageId:"ugt_a",status:"queued",segments:1,cost:25,currency:"UGX",sandbox:false};};
  assert.equal((await f.send("a")).ok,true);
  assert.equal(held(f),0);assert.equal(month(f).costUgx,25);
});
test("concurrent attempts for one event make one provider call",async()=>{
  const f=fixture();await Promise.all([f.send("a"),f.send("a")]);
  assert.equal(f.calls,1);assert.equal(daily(f).messages,1);assert.equal(month(f).costUgx,25);
});
test("concurrent events cannot over-reserve the remaining monthly budget",async()=>{
  const f=fixture();const results=await Promise.all([f.send("a",{limits:{...limits,monthlyBudgetUgx:25}}),f.send("b",{limits:{...limits,monthlyBudgetUgx:25}})]);
  assert.equal(results.filter(x=>x.ok).length,1);assert.equal(f.calls,1);assert.equal(month(f).costUgx,25);assert.equal(held(f),0);
  assert.ok([...f.db.rows("sms_admin_alerts").values()].some(x=>x.reason==="monthly_budget_exhausted"));
});
async function scopeRace(name, maximum, first, second) {
  const f=fixture();const selected={...limits,[name]:maximum};
  const results=await Promise.all([f.send("a",{limits:selected,message:request("a",first)}),f.send("b",{limits:selected,message:request("b",second)})]);
  assert.equal(results.filter(x=>x.ok).length,1);assert.equal(f.calls,1);assert.equal(daily(f).messages,1);
}
test("daily caps include concurrent in-flight sends",()=>scopeRace("maxSmsPerDay",1,{workerUid:"a",jobId:"a"},{workerUid:"b",jobId:"b"}));
test("worker caps span concurrent jobs and destinations",()=>scopeRace("maxSmsPerWorkerPerDay",1,{jobId:"a"},{jobId:"b",to:"+256752123456"}));
test("recipient caps span distinct worker identities",()=>scopeRace("maxSmsPerWorkerPerDay",1,{workerUid:"a"},{workerUid:"b"}));
test("client caps span concurrent workers and jobs",()=>scopeRace("maxSmsPerClientPerDay",1,{workerUid:"a",jobId:"a"},{workerUid:"b",jobId:"b"}));
test("job caps span concurrent workers and clients",()=>scopeRace("maxSmsPerJob",1,{workerUid:"a",clientId:"a"},{workerUid:"b",clientId:"b"}));
test("a timeout retains its budget hold and is never blindly resent",async()=>{
  const f=fixture();let calls=0;f.provider.send=async()=>{calls++;throw new SmsProviderError("TIMEOUT","unresolved");};
  const first=await f.send("a");assert.equal(first.record.status,"unknown");assert.equal(held(f),25);
  const retry=await f.send("a",{now:NOW+2*86400000});assert.equal(retry.ok,false);assert.equal(calls,1);assert.equal(held(f),25);
  assert.equal((await f.send("b",{limits:{...limits,monthlyBudgetUgx:25}})).refusal,"monthly_budget_exhausted");
});
test("proven rejection releases holds without recording provider spend",async()=>{
  const f=fixture();f.provider.send=async()=>{throw new SmsProviderError("INVALID_NUMBER","rejected");};
  const refused=await f.send("a");assert.equal(refused.record.status,"failed");assert.equal(held(f),0);assert.equal(month(f),undefined);
  f.provider.send=async()=>({providerMessageId:"ugt_b",status:"queued",segments:1,cost:25,currency:"UGX",sandbox:false});
  assert.equal((await f.send("b",{limits:{...limits,monthlyBudgetUgx:25}})).ok,true);
});
test("provider acceptance survives a failed ledger commit and repairs without another SMS",async()=>{
  const f=fixture();const run=f.db.runTransaction.bind(f.db);let transactions=0;
  f.db.runTransaction=async operation=>{transactions++;if(transactions===2)throw new Error("database unavailable");return run(operation);};
  await assert.rejects(f.send("a"),/database unavailable/);
  assert.equal(f.db.rows("sms_messages").get("a").providerMessageId,"ugt_1");assert.equal(held(f),25);
  f.db.runTransaction=run;
  assert.equal((await f.send("a")).ok,true);assert.equal(f.calls,1);assert.equal(held(f),0);assert.equal(month(f).costUgx,25);
  await f.send("a");assert.equal(month(f).costUgx,25);
});
test("daily and monthly accounting is atomic and idempotent across different messages",async()=>{
  const f=fixture();await f.send("a");const a=f.db.rows("sms_messages").get("a");
  await Promise.all([recordCost(f.store,a),recordCost(f.store,{...a,id:"b",cost:50}),recordCost(f.store,a)]);
  assert.equal(daily(f).costUgx,75);assert.equal(daily(f).messages,2);assert.equal(month(f).costUgx,75);
});
const delivered=(id="evt_a",cost)=>({providerMessageId:"ugt_1",status:"delivered",occurredAt:NOW+1000,eventId:id,...(cost===undefined?{}:{cost})});
const observe=(f,eventKey="evt_a",observation=delivered())=>applyDeliveryObservation({store:f.store,eventKey,observation,now:NOW+1000});
test("simultaneous duplicate delivery receipts change the ledger once",async()=>{
  const f=fixture();await f.send("a");const results=await Promise.all([observe(f),observe(f)]);
  assert.equal(results.filter(x=>x.applied).length,1);assert.equal(daily(f).delivered,1);assert.equal(daily(f).costUgx,25);
});
test("a failed webhook transaction does not consume the event or lose the receipt",async()=>{
  const f=fixture();await f.send("a");const run=f.db.runTransaction.bind(f.db);
  f.db.runTransaction=operation=>run(async tx=>{await operation(tx);throw new Error("commit refused");});
  await assert.rejects(observe(f),/commit refused/);
  assert.equal(f.db.rows("sms_webhook_events").size,0);assert.equal(f.db.rows("sms_messages").get("a").status,"queued");
  f.db.runTransaction=run;assert.equal((await observe(f)).applied,true);assert.equal(daily(f).delivered,1);
});
test("delivery cost revisions update both ledgers, only once",async()=>{
  const f=fixture();await f.send("a");await observe(f,"evt_price",delivered("evt_price",50));
  await observe(f,"evt_price",delivered("evt_price",50));assert.equal(daily(f).costUgx,50);assert.equal(month(f).costUgx,50);
});
test("sandbox acceptance releases reservations without charging either ledger",async()=>{
  const f=fixture();f.provider.send=async()=>({providerMessageId:"ugt_test",status:"queued",segments:1,cost:25,currency:"UGX",sandbox:true});
  await f.send("a");assert.equal(held(f),0);assert.equal(month(f),undefined);assert.equal(daily(f),undefined);
});
test("corrupt budget state refuses before calling a provider",async()=>{
  const f=fixture({sms_spend_windows:{"month_2026-11":{heldUgx:-1}}});
  await assert.rejects(f.send("a"),/Invalid SMS budget/);assert.equal(f.calls,0);
  const clean=fixture();await assert.rejects(clean.send("b",{estimatedCostUgx:NaN}),/Invalid SMS reservation/);assert.equal(clean.calls,0);
});
test("message estimates account for multipart Unicode and GSM extension characters",()=>{
  assert.equal(estimateSmsCost("A".repeat(160)),25);assert.equal(estimateSmsCost("A".repeat(161)),50);
  assert.equal(estimateSmsCost("^".repeat(81)),50);assert.equal(estimateSmsCost("漢".repeat(70)),25);assert.equal(estimateSmsCost("漢".repeat(71)),50);
  assert.equal(estimateSmsCost("😀".repeat(36)),50);assert.throws(()=>estimateSmsCost("text",0));
});
test("provider charges above the estimate remain real spend and create a visible exception",async()=>{
  const f=fixture();f.provider.send=async()=>({providerMessageId:"ugt_a",status:"queued",segments:2,cost:50,currency:"UGX",sandbox:false});
  await f.send("a");assert.equal(month(f).costUgx,50);assert.equal(held(f),0);
  assert.ok([...f.db.rows("sms_admin_alerts").values()].some(x=>x.reason==="provider_cost_exceeded_reservation"));
  assert.equal((await f.send("b",{limits:{...limits,monthlyBudgetUgx:50}})).ok,false);
});
test("legacy recorded spend is included in the first transactional reservation",async()=>{
  const f=fixture({sms_cost_month:{"2026-11":{costUgx:25}}});
  assert.equal((await f.send("a",{limits:{...limits,monthlyBudgetUgx:25}})).ok,false);assert.equal(f.calls,0);
});
test("security traffic shares monetary caps and has a bounded recipient threshold",()=>{
  const policy=securityLimitsFromEnv({SMS_MONTHLY_BUDGET_UGX:"100",SMS_SECURITY_MAX_PER_RECIPIENT_DAY:"3"});
  assert.equal(policy.monthlyBudgetUgx,100);assert.equal(policy.maxSmsPerWorkerPerDay,3);
  assert.equal(securityLimitsFromEnv({SMS_SECURITY_MAX_PER_RECIPIENT_DAY:"0"}).maxSmsPerWorkerPerDay,20);
});

test("malformed retries cannot overwrite accepted or unresolved provider evidence",async()=>{
  const f=fixture();await f.send("a");const accepted=structuredClone(f.db.rows("sms_messages").get("a"));
  await f.send("a",{message:request("a",{to:"invalid"})});
  await f.send("a",{message:request("a",{body:"You have been selected. Call +256772123456."})});
  assert.deepEqual(f.db.rows("sms_messages").get("a"),accepted);assert.equal(f.calls,1);assert.equal(month(f).costUgx,25);
  const g=fixture();g.provider.send=async()=>{throw new SmsProviderError("TIMEOUT","unknown");};
  await g.send("b");const unresolved=structuredClone(g.db.rows("sms_messages").get("b"));
  await g.send("b",{message:request("b",{to:"invalid"})});
  assert.deepEqual(g.db.rows("sms_messages").get("b"),unresolved);assert.equal(held(g),25);
});

test("an indexed receipt repairs missing base accounting before applying its cost delta",async()=>{
  const f=fixture();const run=f.db.runTransaction.bind(f.db);let transactions=0;
  f.db.runTransaction=async operation=>{if(++transactions===2)throw new Error("acceptance commit failed");return run(operation);};
  await assert.rejects(f.send("a"),/acceptance commit failed/);f.db.runTransaction=run;
  // Same ordering as the production status sweeper: it can index an accepted message itself.
  await f.store.set("sms_provider_index/ugt_1",{messageId:"a"});
  await observe(f,"evt_repair",delivered("evt_repair",50));
  assert.equal(held(f),0);assert.equal(daily(f).messages,1);assert.equal(daily(f).delivered,1);
  assert.equal(daily(f).costUgx,50);assert.equal(month(f).costUgx,50);
  await f.send("a");assert.equal(f.calls,1);assert.equal(month(f).costUgx,50);
});

test("a stale acceptance repair cannot repost old cost after a receipt repaired the base",async()=>{
  const f=fixture();const run=f.db.runTransaction.bind(f.db);let transactions=0;
  f.db.runTransaction=async operation=>{if(++transactions===2)throw new Error("acceptance commit failed");return run(operation);};
  await assert.rejects(f.send("a"),/acceptance commit failed/);f.db.runTransaction=run;
  await f.store.set("sms_provider_index/ugt_1",{messageId:"a"});
  let attempts=0;
  f.db.runTransaction=async operation=>{
    // Retry reserves/reads queued cost 25; a receipt commits revised cost before final repair.
    if(++attempts===2){f.db.runTransaction=run;await observe(f,"evt_stale",delivered("evt_stale",50));}
    return run(operation);
  };
  await f.send("a");assert.equal(f.calls,1);assert.equal(month(f).costUgx,50);
  assert.equal(daily(f).delivered,1);assert.equal(daily(f).messages,1);assert.equal(held(f),0);
});

test("accepted SMS without a charge retains its hold until an authoritative priced receipt",async()=>{
  const f=fixture();f.provider.send=async()=>({providerMessageId:"ugt_1",status:"queued",segments:1,cost:0,costConfirmed:false,currency:"UGX",sandbox:false});
  await f.send("a");assert.equal(held(f),25);assert.equal(month(f),undefined);
  await observe(f);assert.equal(held(f),25);assert.equal(month(f),undefined);
  await observe(f,"evt_charge",delivered("evt_charge",50));
  assert.equal(held(f),0);assert.equal(month(f).costUgx,50);assert.equal(daily(f).messages,1);assert.equal(daily(f).delivered,1);
  await observe(f,"evt_charge",delivered("evt_charge",50));assert.equal(month(f).costUgx,50);
  const free=fixture();free.provider.send=f.provider.send;await free.send("a");
  await observe(free,"evt_free",delivered("evt_free",0));assert.equal(held(free),0);assert.equal(month(free).costUgx,0);
  assert.equal(free.db.rows("sms_messages").get("a").costConfirmed,true);
});

test("provider overrun opens a durable circuit blocking new normal and security SMS",async()=>{
  const f=fixture();let calls=0;
  f.provider.send=async()=>{calls++;return {providerMessageId:"ugt_1",status:"queued",segments:2,cost:50,currency:"UGX",sandbox:false};};
  await f.send("a");assert.equal(f.db.rows("sms_spend_windows").get("control").open,true);
  assert.equal((await f.send("b")).refusal,"sms_spending_circuit_open");
  assert.equal((await f.send("c",{message:request("c",{purpose:"security_alert"}),limits:securityLimitsFromEnv({})})).refusal,"sms_spending_circuit_open");
  await f.send("a");assert.equal(calls,1,"accepted sends remain repairable without a second HTTP call");
  assert.equal(month(f).costUgx,50);assert.equal(held(f),0);
});

test("late provider price revisions open the same circuit and alert acknowledgement cannot reset it",async()=>{
  const f=fixture();await f.send("a");await observe(f,"evt_overrun",delivered("evt_overrun",75));
  assert.equal(month(f).costUgx,75);assert.equal(daily(f).costUgx,75);
  const [alertId]=[...f.db.rows("sms_admin_alerts").keys()].filter(id=>id.startsWith("sms_cost_overrun_"));
  assert.ok(alertId);await f.store.set(`sms_admin_alerts/${alertId}`,{acknowledgedAt:NOW+1000},true);
  assert.equal((await f.send("b")).refusal,"sms_spending_circuit_open");assert.equal(f.calls,1);
  await observe(f,"evt_overrun",delivered("evt_overrun",75));assert.equal(month(f).costUgx,75);
});

test("concurrent wallet-floor checks subtract reservations not just the stale balance snapshot",async()=>{
  const f=fixture();const settings={limits:{...limits,minWalletBalanceUgx:5000},counters:{...counters,walletBalanceUgx:5025}};
  const results=await Promise.all([f.send("a",settings),f.send("b",settings)]);
  assert.equal(results.filter(x=>x.ok).length,1);assert.equal(results.find(x=>!x.ok).refusal,"wallet_below_minimum");
  assert.equal(f.calls,1);assert.equal(held(f),0);
});

test("corrupt circuit data fails closed before any provider request",async()=>{
  const f=fixture({sms_spend_windows:{control:{open:"false"}}});
  await assert.rejects(f.send("a"),/Invalid SMS spending circuit/);assert.equal(f.calls,0);
});
