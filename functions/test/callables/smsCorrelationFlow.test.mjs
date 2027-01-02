import test from "node:test";
import assert from "node:assert/strict";
import { FakeFirestore, loadBackendWithFakeFirestore } from "../support/fakeFirestore.mjs";
import { computeSignature } from "../../lib/messaging/webhookSignature.js";
const OPERATOR={auth:{uid:"operator",token:{admin:true, firebase: { sign_in_second_factor: "phone" },adminRoles:["safety_officer"]}}};

// This executes the business event, HTTP adapter, signed webhook and operator callable with fake
// boundaries. It proves software correlation only, NEVER live UgaText/carrier/handset delivery.
test("one SOS event correlates UgaText acceptance, signed delivery receipt and admin display",async t=>{
  const env={UGATEXT_CLIENT_ID:"test-client-1234",UGATEXT_CLIENT_SECRET:"test-secret-1234567890123456",UGATEXT_SENDER_ID:"SKILLS",
    UGATEXT_WEBHOOK_SECRET:"test-webhook-secret-123456789",SOS_DISPATCH_NUMBERS:"+256772123456"};
  for(const [key,value] of Object.entries(env)){
    const prior=process.env[key];process.env[key]=value;
    t.after(()=>prior===undefined?delete process.env[key]:process.env[key]=prior);
  }
  const fake=new FakeFirestore({jobs:{job_1:{postedByUid:"owner"}},sosIncidents:{incident_1:{status:"ACTIVE",jobId:"job_1",postedByUid:"owner",assignedProviderUid:"forged-profile",district:"Kira"}},
    users:{"forged-profile":{backupContactPhone:"+256752999888"}},
    sms_messages:{old_message:{id:"old_message",createdAt:Date.now()-8*24*60*60_000,status:"queued",providerMessageId:"ugt_old"}}});
  const {lib,admin}=await loadBackendWithFakeFirestore(fake);
  const descriptor=Object.getOwnPropertyDescriptor(admin,"messaging");
  Object.defineProperty(admin,"messaging",{configurable:true,get:()=>()=>({send:async()=>"fake-fcm"})});
  t.after(()=>descriptor?Object.defineProperty(admin,"messaging",descriptor):delete admin.messaging);
  t.mock.method(globalThis,"fetch",async(url,init)=>{
    assert.notEqual(JSON.parse(init?.body??"{}").to,"+256752999888","copied incident identity must not choose an emergency profile");
    assert.ok(String(url).startsWith("https://ugatext.com/api/v1/"));
    return new Response(JSON.stringify(String(url).endsWith("/sms/balance")
      ?{balance_ugx:5000,currency:"UGX"}
      :{success:true,message_id:"ugt_correlated",status:"queued",segments:1,cost_ugx:25}),{status:200});
  });
  const ref=fake.collection("sosIncidents").doc("incident_1");
  const initial=await ref.get();
  await lib.dispatchSosIncident({id:ref.id,data:()=>initial.data(),set:(data,options)=>ref.set(data,options)});
  const record=[...fake.rows("sms_messages").values()].find(row=>row.providerMessageId==="ugt_correlated");
  assert.equal(record.sourceEventId,"incident_1");
  assert.equal(record.providerMessageId,"ugt_correlated");
  assert.equal(record.status,"queued");
  assert.equal((await ref.get()).get("dispatch").accepted,1);
  assert.equal((await ref.get()).get("dispatch").contactSubjectUid,"owner");
  assert.equal((await ref.get()).get("dispatch").delivered,0);

  const raw=JSON.stringify({event:"sms.delivered",event_id:"evt_correlated",data:{message_id:"ugt_correlated",status:"delivered",delivered_at:new Date().toISOString()}});
  const timestamp=Math.floor(Date.now()/1000);
  const request={method:"POST",rawBody:Buffer.from(raw),headers:{"x-ugatext-signature":`t=${timestamp},v1=${computeSignature(env.UGATEXT_WEBHOOK_SECRET,timestamp,raw)}`}};
  const response={statusCode:null,body:null,status(code){this.statusCode=code;return this;},json(data){this.body=data;return this;}};
  await lib.ugatextWebhook(request,response);
  assert.equal(response.statusCode,200);
  assert.equal(response.body.applied,true);
  await lib.ugatextWebhook(request,response);
  assert.equal(response.body.duplicate,true);

  const overview=await lib.getSmsMessagingOverview.run({},OPERATOR);
  assert.equal(overview.sampleLimit,30);
  assert.ok(overview.sampleWindowStartAt >= Date.now()-7*24*60*60_000-5000);
  assert.equal(overview.recentMessages.some(row=>row.id==="old_message"),false,"the admin sample is limited to its declared recent-week window");
  const row=overview.recentMessages.find(row=>row.providerMessageId==="ugt_correlated");
  assert.equal(row.sourceEventId,"incident_1");
  assert.equal(row.status,"delivered");
  assert.equal(overview.funnel.reached,1);
  assert.equal("recipientMasked" in row,false);
  assert.equal("body" in row,false);
  assert.ok(!JSON.stringify(overview).includes(env.UGATEXT_CLIENT_SECRET));
});
