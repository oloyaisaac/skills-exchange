import test from "node:test";
import assert from "node:assert/strict";
import { FakeFirestore } from "./support/fakeFirestore.mjs";
import { firestoreStore } from "../lib/messaging/service.js";
import { startBudgetedOtp } from "../lib/messaging/otpAccounting.js";
import { DEFAULT_COST_LIMITS } from "../lib/messaging/deliveryTracking.js";
import { OtpProviderError, parseStartResponse } from "../lib/messaging/otpProvider.js";
const now=Date.UTC(2026,10,24,10), phone="+256772123456";
function fixture() {
  const db=new FakeFirestore();const store=firestoreStore(db);let calls=0;
  const service={testMode:false,start:async()=>{calls++;return {verificationId:"v_test",expiresAt:now+300000,resendAfter:now+60000,testMode:false,costUgx:25};}};
  const start=(id,extra={})=>startBudgetedOtp({store,service,phone,messageId:id,now,limits:DEFAULT_COST_LIMITS,
    counters:{monthSpendUgx:0,todayCount:0,workerTodayCount:0,clientTodayCount:0,jobCount:0},...extra});
  return {db,store,service,start,calls:()=>calls};
}
const held=f=>f.db.rows("sms_spend_windows").get("month_2026-11")?.heldUgx??0;
test("OTP start reserves and accounts shared-wallet spend without inventing an SMS provider id",async()=>{
  const f=fixture();await f.start("otp_a");const record=f.db.rows("sms_messages").get("otp_a");
  assert.equal(f.db.rows("sms_cost_month").get("2026-11").costUgx,25);assert.equal(held(f),0);
  assert.equal(record.providerMessageId,undefined);assert.equal(record.purpose,"otp");assert.equal(record.costConfirmed,true);
});
test("concurrent OTP starts cannot overrun the shared monetary cap",async()=>{
  const f=fixture();const limits={...DEFAULT_COST_LIMITS,monthlyBudgetUgx:25};
  const results=await Promise.allSettled([f.start("otp_a",{limits}),f.start("otp_b",{limits})]);
  assert.equal(results.filter(x=>x.status==="fulfilled").length,1);assert.equal(f.calls(),1);
});
test("an uncertain Verify start keeps its hold and never repeats the same request",async()=>{
  const f=fixture();let calls=0;f.service.start=async()=>{calls++;throw new OtpProviderError("TIMEOUT","lost response");};
  await assert.rejects(f.start("otp_a"));await assert.rejects(f.start("otp_a"));assert.equal(calls,1);assert.equal(held(f),25);
});
test("a proven Verify rejection releases budget without inventing spend",async()=>{
  const f=fixture();f.service.start=async()=>{throw new OtpProviderError("AUTH","service disabled");};
  await assert.rejects(f.start("otp_a"));assert.equal(held(f),0);assert.equal(f.db.rows("sms_cost_month").size,0);
});
test("missing provider charge is not converted into a verified free OTP",async()=>{
  const f=fixture();const challenge=parseStartResponse(200,JSON.stringify({success:true,verification_id:"v_test"}),now);
  assert.equal(challenge.costConfirmed,false);
  f.service.start=async()=>challenge;await f.start("otp_a");assert.equal(held(f),25);
  assert.equal(f.db.rows("sms_cost_month").size,0);assert.equal(f.db.rows("sms_messages").get("otp_a").costConfirmed,false);
});
test("sandbox Verify releases capacity, while a malformed live charge preserves uncertainty",async()=>{
  const f=fixture();f.service.start=async()=>({verificationId:"v_test",expiresAt:now+300000,resendAfter:now+60000,testMode:true,costUgx:25});
  await f.start("otp_a");assert.equal(held(f),0);assert.equal(f.db.rows("sms_cost_month").size,0);
  f.service.start=async()=>({verificationId:"v_test",expiresAt:now+300000,resendAfter:now+60000,testMode:false,costUgx:-1});
  await assert.rejects(f.start("otp_b"),/invalid charge/);assert.equal(held(f),25);
});

test("an open spending circuit blocks Verify starts before provider HTTP",async()=>{
  const f=fixture();await f.store.set("sms_spend_windows/control",{open:true,reason:"provider_cost_exceeded_reservation",openedAt:now});
  await assert.rejects(f.start("otp_circuit"),error=>error instanceof OtpProviderError && error.kind==="PHONE_RATE_LIMITED");
  assert.equal(f.calls(),0);assert.equal(held(f),0);assert.equal(f.db.rows("sms_messages").size,0);
});
