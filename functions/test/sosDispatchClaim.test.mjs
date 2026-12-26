import test from "node:test";
import assert from "node:assert/strict";
import { FakeFirestore } from "./support/fakeFirestore.mjs";
import { firestoreStore } from "../lib/messaging/service.js";
import { claimSosDispatch } from "../lib/sosDispatchClaim.js";
const NOW = Date.UTC(2026,10,24,12);
const incident = (jobId, extra={}) => ({status:"ACTIVE",postedByUid:"owner",assignedProviderUid:"forged-worker",jobId,raisedAt:0,...extra});
const job = {postedByUid:"owner",assignedProviderUid:"worker"};
const setup = (incidents,jobs,extra={}) => {const db=new FakeFirestore({sosIncidents:incidents,jobs,...extra});return {db,store:firestoreStore(db)};};

test("one SOS incident has one durable claim under parallel trigger invocations",async()=>{
  const f=setup({a:incident("j",{postedByUid:null})},{j:job});
  const results=await Promise.all(Array.from({length:8},()=>claimSosDispatch(f.store,"a",NOW)));
  assert.equal(results.filter(x=>x.allowed).length,1);assert.equal(f.db.rows("sos_dispatch_claims").size,1);
  assert.equal((await f.db.doc("users/owner/sosRateLimits/sos").get()).get("count"),1);
  assert.equal((await f.db.doc("sosIncidents/a").get()).get("dispatch").status,"ATTEMPTING");
});

test("different SOS IDs for one job cannot mutually suppress every alarm or both page",async()=>{
  const f=setup({a:incident("j"),b:incident("j")},{j:job});
  const results=await Promise.all(["a","b"].map(id=>claimSosDispatch(f.store,id,NOW)));
  assert.equal(results.filter(x=>x.allowed).length,1);
  const states=[...f.db.rows("sosIncidents").values()].map(x=>x.dispatch);
  assert.equal(states.filter(x=>x.status==="ATTEMPTING").length,1);
  assert.equal(states.filter(x=>x.suppressed==="DUPLICATE").length,1);
});

test("concurrent distinct jobs share canonical participant throttles, never client copied identities",async()=>{
  const f=setup(Object.fromEntries([0,1,2,3,4].map(i=>[`s${i}`,incident(`j${i}`,{postedByUid:`forged-owner${i}`})])),Object.fromEntries([0,1,2,3,4].map(i=>[`j${i}`,job])));
  const results=await Promise.all([0,1,2,3,4].map(i=>claimSosDispatch(f.store,`s${i}`,NOW)));
  assert.equal(results.filter(x=>x.allowed).length,3);
  for(const result of results.filter(x=>x.allowed)) {assert.equal(result.data.postedByUid,"owner");assert.equal(result.data.assignedProviderUid,"worker");}
  assert.equal((await f.db.doc("users/owner/sosRateLimits/sos").get()).get("count"),3);
  assert.equal((await f.db.doc("users/worker/sosRateLimits/sos").get()).get("count"),3);
  assert.equal((await f.db.doc("users/forged-worker/sosRateLimits/sos").get()).exists,false);
  for (const row of f.db.rows("sosIncidents").values()) if(row.dispatch.status==="ATTEMPTING") {
    assert.equal(row.postedByUid,"owner");assert.equal(row.jobOwnerUid,"owner");assert.equal(row.assignedProviderUid,"worker");
  }
});

test("acknowledging an SOS does not allow a concurrent duplicate to re-page",async()=>{
  const f=setup({a:incident("j"),b:incident("j")},{j:job});await claimSosDispatch(f.store,"a",NOW);
  await f.db.doc("sosIncidents/a").set({status:"ACKNOWLEDGED"},{merge:true});
  assert.equal((await claimSosDispatch(f.store,"b",NOW+100)).allowed,false);
  assert.equal((await f.db.doc("sosIncidents/b").get()).get("dispatch").suppressed,"DUPLICATE");
});

test("cleared incidents allow a new raise without resetting the actor rate window",async()=>{
  const f=setup({a:incident("j"),b:incident("j")},{j:job});await claimSosDispatch(f.store,"a",NOW);
  await f.db.doc("sosIncidents/a").set({status:"CLEARED"},{merge:true});
  assert.equal((await claimSosDispatch(f.store,"b",NOW+100)).allowed,true);
  assert.equal((await f.db.doc("users/owner/sosRateLimits/sos").get()).get("count"),2);
});

test("failed SOS claim transactions leave no partial throttle, anchor or attempted marker",async()=>{
  const f=setup({a:incident("j")},{j:job});const run=f.db.runTransaction.bind(f.db);
  f.db.runTransaction=operation=>run(async tx=>{await operation(tx);throw new Error("commit failed");});
  await assert.rejects(claimSosDispatch(f.store,"a",NOW),/commit failed/);
  assert.equal(f.db.rows("sos_dispatch_claims").size,0);assert.equal(f.db.rows("sos_dispatch_jobs").size,0);
  assert.equal((await f.db.doc("users/owner/sosRateLimits/sos").get()).exists,false);
  assert.equal((await f.db.doc("sosIncidents/a").get()).get("dispatch"),undefined);
  f.db.runTransaction=run;assert.equal((await claimSosDispatch(f.store,"a",NOW)).allowed,true);
});

test("missing jobs cannot choose arbitrary emergency profiles through copied incident identities",async()=>{
  const f=setup({a:incident("missing")},{});assert.equal((await claimSosDispatch(f.store,"a",NOW)).allowed,false);
  assert.equal((await f.db.doc("sosIncidents/a").get()).get("dispatch").suppressed,"INVALID_JOB");
  assert.equal(f.db.rows("sos_dispatch_claims").size,0);
});

test("corrupt canonical throttles fail closed without claiming dispatch",async()=>{
  const f=setup({a:incident("j")},{j:job});await f.db.doc("users/worker/sosRateLimits/sos").set({count:-1,windowStart:NOW});
  await assert.rejects(claimSosDispatch(f.store,"a",NOW),/Invalid SOS rate/);
  assert.equal(f.db.rows("sos_dispatch_claims").size,0);
  assert.equal((await f.db.doc("users/owner/sosRateLimits/sos").get()).exists,false);
});
