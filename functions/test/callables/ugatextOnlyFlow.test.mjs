import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { FakeFirestore, loadBackendWithFakeFirestore } from "../support/fakeFirestore.mjs";

const originalFetch = globalThis.fetch;
const envKeys = ["UGATEXT_CLIENT_ID", "UGATEXT_CLIENT_SECRET", "UGATEXT_SENDER_ID", "UGATEXT_OTP_ENABLED", "UGATEXT_OTP_TEST_MODE"];
const originalEnv = Object.fromEntries(envKeys.map(key => [key, process.env[key]]));
let restoreAuth = () => {};
afterEach(() => {
  globalThis.fetch = originalFetch;
  restoreAuth(); restoreAuth = () => {};
  for (const key of envKeys) originalEnv[key] === undefined ? delete process.env[key] : process.env[key] = originalEnv[key];
});
const PHONE = "+256772123456";
const OWNER = {auth:{uid:"owner",token:{}}};
const OTHER = {auth:{uid:"other",token:{}}};
const configure = () => Object.assign(process.env, {UGATEXT_CLIENT_ID:"client-id-12345",UGATEXT_CLIENT_SECRET:"s".repeat(32),UGATEXT_SENDER_ID:"SKILLS",UGATEXT_OTP_ENABLED:"true"});
async function fixture(seed = {}) {
  const fake = new FakeFirestore(seed);
  const loaded = await loadBackendWithFakeFirestore(fake);
  return {...loaded, fake};
}
function mockAuth(admin, account = {uid:"owner",phoneNumber:PHONE,disabled:false}) {
  const descriptor = Object.getOwnPropertyDescriptor(admin,"auth");
  const issued=[];
  const auth = {getUser:async uid=>({...account,uid}),getUserByPhoneNumber:async()=>account,
    createCustomToken:async uid=>{issued.push(uid);return "fake-custom-token";}};
  Object.defineProperty(admin,"auth",{configurable:true,get:()=>()=>auth});
  restoreAuth = () => descriptor ? Object.defineProperty(admin,"auth",descriptor) : delete admin.auth;
  return issued;
}
function capture(response = {success:true,verification_id:"v_session",expires_at:new Date(Date.now()+300000).toISOString()}) {
  const calls=[];
  globalThis.fetch=async (url,init)=>{
    calls.push({url:String(url),...init});
    assert.ok(String(url).startsWith("https://ugatext.com/api/v1/"));
    return new Response(JSON.stringify(response),{status:200,headers:{"content-type":"application/json"}});
  };
  return calls;
}
const challenge = extra => ({requestId:"v_session",otpProvider:"ugatext",otpTestMode:false,purpose:"reauth",requestedByUid:"owner",sentAt:Date.now(),attempts:0,verified:false,...extra});

test("OTP send reaches only UgaText and persists the issuing provider",async()=>{
  configure();const {lib,fake}=await fixture();const calls=capture();
  const result=await lib.sendOtp.run({phoneNumber:PHONE},{});
  assert.equal(result.requestId,"v_session");assert.equal(calls.length,1);
  assert.ok(calls[0].url.endsWith("/verify/start"));
  assert.equal(fake.rows("otp_challenges").get(PHONE.slice(1)).otpProvider,"ugatext");
});
async function disabledOtp(enabled) {
  configure(); enabled===undefined?delete process.env.UGATEXT_OTP_ENABLED:process.env.UGATEXT_OTP_ENABLED=enabled;
  const {lib}=await fixture();const calls=capture();
  await assert.rejects(lib.sendOtp.run({phoneNumber:PHONE},{}),e=>e.code==="failed-precondition");
  assert.equal(calls.length,0);
}
test("missing OTP enablement never selects another route",()=>disabledOtp(undefined));
test("disabled OTP enablement never selects another route",()=>disabledOtp("false"));
test("missing UgaText credentials never produce an OTP success",async()=>{
  configure();delete process.env.UGATEXT_CLIENT_SECRET;
  const {lib}=await fixture();const calls=capture();
  await assert.rejects(lib.sendOtp.run({phoneNumber:PHONE},{}),e=>e.code==="failed-precondition");
  assert.equal(calls.length,0);
});
test("a lost OTP send response is unavailable, never fallback or fabricated success",async()=>{
  configure();const {lib}=await fixture();let calls=0;
  globalThis.fetch=async()=>{calls++;throw Error("response lost");};
  await assert.rejects(lib.sendOtp.run({phoneNumber:PHONE},{}),e=>e.code==="unavailable");
  assert.equal(calls,1);
});
test("reauth send requires authentication before sending SMS",async()=>{
  configure();const {lib}=await fixture();const calls=capture();
  await assert.rejects(lib.sendOtp.run({phoneNumber:PHONE,purpose:"reauth"},{}),e=>e.code==="unauthenticated");
  assert.equal(calls.length,0);
});
test("reauth send checks the canonical Auth phone, not a profile or caller uid",async()=>{
  configure();const {lib,admin}=await fixture();mockAuth(admin,{phoneNumber:"+256772000000"});const calls=capture();
  await assert.rejects(lib.sendOtp.run({phoneNumber:PHONE,purpose:"reauth",uid:"owner"},OWNER),e=>e.code==="permission-denied");
  assert.equal(calls.length,0);
});
test("reauth challenge is bound to the authenticated uid",async()=>{
  configure();const {lib,admin,fake}=await fixture();mockAuth(admin);capture();
  await lib.sendOtp.run({phoneNumber:PHONE,purpose:"reauth",uid:"other"},OWNER);
  assert.equal(fake.rows("otp_challenges").get(PHONE.slice(1)).requestedByUid,"owner");
});
async function foreignReauth(context) {
  configure();const {lib}=await fixture({otp_challenges:{[PHONE.slice(1)]:challenge()}});const calls=capture({status:"approved"});
  await assert.rejects(lib.verifyOtp.run({phoneNumber:PHONE,code:"123456",purpose:"reauth"},context),e=>["unauthenticated","permission-denied"].includes(e.code));
  assert.equal(calls.length,0);
}
test("an anonymous session cannot verify an account-bound code",()=>foreignReauth({}));
test("another account cannot verify an account-bound code",()=>foreignReauth(OTHER));
test("an account-bound code cannot be replayed as a generic sign-in",async()=>{
  configure();const {lib}=await fixture({otp_challenges:{[PHONE.slice(1)]:challenge()}});const calls=capture({status:"approved"});
  await assert.rejects(lib.verifyOtp.run({phoneNumber:PHONE,code:"123456"},{}),e=>e.code==="failed-precondition");
  assert.equal(calls.length,0);
});
test("reauth issues a Firebase session for exactly the existing uid after provider approval",async()=>{
  configure();const {lib,admin}=await fixture({otp_challenges:{[PHONE.slice(1)]:challenge()}});const issued=mockAuth(admin);const calls=capture({status:"approved"});
  const result=await lib.verifyOtp.run({phoneNumber:PHONE,code:"123456",purpose:"reauth"},OWNER);
  assert.equal(result.uid,"owner");assert.deepEqual(issued,["owner"]);assert.equal(calls.length,1);
  assert.ok(calls[0].url.endsWith("/verify/check"));
});
test("pre-migration and unidentified challenges require a new UgaText code",async()=>{
  configure();const {lib}=await fixture({otp_challenges:{[PHONE.slice(1)]:challenge({purpose:"sign_in",otpProvider:undefined})}});const calls=capture({status:"approved"});
  await assert.rejects(lib.verifyOtp.run({phoneNumber:PHONE,code:"123456"},{}),e=>e.code==="failed-precondition");
  assert.equal(calls.length,0);
});
test("no Firebase Phone Auth SMS sender or second SMS adapter remains in application code",()=>{
  const source=readFileSync("src/index.ts","utf8");
  assert.ok(!source.includes("createLegacyProvider"));
  assert.ok(!source.includes("fallbackPermitted"));
  const android=readFileSync("../app/src/main/java/com/example/data/remote/FirebaseService.kt","utf8");
  assert.ok(!android.includes("verifyPhoneNumber("));
  assert.ok(android.includes('getHttpsCallable("sendOtp")'));
  assert.ok(android.includes('getHttpsCallable("verifyOtp")'));
});

test("test-mode OTP cannot authorize a live Firebase account",async()=>{
  configure();process.env.UGATEXT_OTP_TEST_MODE="true";
  const {lib}=await fixture();const calls=capture();
  await assert.rejects(lib.sendOtp.run({phoneNumber:PHONE},{}),e=>e.code==="failed-precondition");
  assert.equal(calls.length,0);
});
test("a provider-marked sandbox challenge cannot become a live login",async()=>{
  configure();const {lib}=await fixture();capture({verification_id:"sandbox_v",mode:"sandbox"});
  await assert.rejects(lib.sendOtp.run({phoneNumber:PHONE},{}),e=>e.code==="failed-precondition");
});

test("parallel approved checks consume a verification challenge only once",async()=>{
  configure();const {lib,admin,fake}=await fixture({otp_challenges:{[PHONE.slice(1)]:challenge()}});const issued=mockAuth(admin);
  let arrive=0;let release;const barrier=new Promise(resolve=>release=resolve);
  globalThis.fetch=async()=>{arrive++;if(arrive===2)release();await barrier;return new Response(JSON.stringify({status:"approved"}),{status:200});};
  const payload={phoneNumber:PHONE,code:"123456",purpose:"reauth"};
  const results=await Promise.allSettled([lib.verifyOtp.run(payload,OWNER),lib.verifyOtp.run(payload,OWNER)]);
  assert.equal(results.filter(x=>x.status==="fulfilled").length,1);
  assert.deepEqual(issued,["owner"]);assert.equal(fake.rows("otp_challenges").get(PHONE.slice(1)).attempts,2);
});
test("a challenge replaced during provider verification cannot authorize the replacement",async()=>{
  configure();const {lib,admin,fake}=await fixture({otp_challenges:{[PHONE.slice(1)]:challenge()}});const issued=mockAuth(admin);
  globalThis.fetch=async()=>{await fake.collection("otp_challenges").doc(PHONE.slice(1)).set(challenge({requestId:"new_session"}));return new Response(JSON.stringify({status:"approved"}),{status:200});};
  await assert.rejects(lib.verifyOtp.run({phoneNumber:PHONE,code:"123456",purpose:"reauth"},OWNER),e=>e.code==="failed-precondition");
  assert.deepEqual(issued,[]);assert.equal(fake.rows("otp_challenges").get(PHONE.slice(1)).verified,false);
});
