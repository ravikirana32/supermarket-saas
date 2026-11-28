import test from "node:test";import assert from "node:assert/strict";
import {mapIdentityClaims,createEvidenceRecord,transitionEvidence,conformanceCheck,buildOperationalAcceptance} from "./p203-evidence-lifecycle-lib.mjs";
const ref={id:"ref-1",objectKey:"evidence/ref-1.json",sha256:"a".repeat(64),bytes:10,mediaType:"application/json",submittedBy:"user-a",submittedAt:"2026-11-28T00:00:00Z"};
const submitter={id:"user-a",role:"evidence-contributor",tenantId:"t1"},reviewer={id:"reviewer-b",role:"evidence-reviewer",tenantId:"t1"},approver={id:"approver-c",role:"release-approver",tenantId:"t1"};
test("identity claims validate issuer audience subject expiry role",()=>assert.equal(mapIdentityClaims({iss:"i",aud:"a",sub:"u",exp:2000000000,role:"evidence-contributor"},{issuer:"i",audience:"a"}).valid,true));
test("issuer mismatch denied",()=>assert.ok(mapIdentityClaims({iss:"bad",aud:"a",sub:"u",exp:2000000000,role:"evidence-contributor"},{issuer:"i",audience:"a"}).errors.includes("ISSUER_MISMATCH")));
test("unmapped role denied",()=>assert.ok(mapIdentityClaims({iss:"i",aud:"a",sub:"u",exp:2000000000,role:"root"},{issuer:"i",audience:"a"}).errors.includes("ROLE_NOT_MAPPED")));
test("evidence record starts DRAFT",()=>assert.equal(createEvidenceRecord({id:"e1",tenantId:"t1",submittedBy:"user-a",reference:ref}).status,"DRAFT"));
test("transition requires reason",()=>assert.ok(transitionEvidence({id:"e1",status:"DRAFT",submittedBy:"user-a",reference:ref},"SUBMITTED",submitter).errors.includes("TRANSITION_REASON_REQUIRED")));
test("submit review approve lifecycle succeeds",()=>{let r={id:"e1",tenantId:"t1",status:"DRAFT",submittedBy:"user-a",reference:ref,history:[]};r=transitionEvidence(r,"SUBMITTED",submitter,{reason:"uploaded"}).record;r=transitionEvidence(r,"IN_REVIEW",reviewer,{reason:"review"}).record;r=transitionEvidence(r,"APPROVED",approver,{reason:"accepted"});assert.equal(r.valid,true);assert.equal(r.record.history.length,3);});
test("submitter cannot approve",()=>assert.ok(transitionEvidence({id:"e1",status:"IN_REVIEW",submittedBy:"user-a",reference:ref},"APPROVED",submitter,{reason:"self"}).errors.includes("SUBMITTER_CANNOT_APPROVE")));
test("reviewer cannot approve",()=>assert.ok(transitionEvidence({id:"e1",status:"IN_REVIEW",submittedBy:"user-a",reference:ref},"APPROVED",reviewer,{reason:"approve"}).errors.includes("APPROVER_ROLE_REQUIRED")));
test("revocation requires admin",()=>assert.ok(transitionEvidence({id:"e1",status:"APPROVED",submittedBy:"user-a",reference:ref},"REVOKED",reviewer,{reason:"revoke"}).errors.includes("REVOCATION_ADMIN_REQUIRED")));
test("tenant boundary enforced",()=>assert.ok(transitionEvidence({id:"e1",tenantId:"t1",status:"DRAFT",submittedBy:"user-a",reference:ref},"SUBMITTED",{...submitter,tenantId:"t2"},{reason:"submit",tenantScoped:true}).errors.includes("TENANT_SCOPE_MISMATCH")));
test("terminal state cannot be reapproved",()=>assert.ok(transitionEvidence({id:"e1",status:"REVOKED",submittedBy:"user-a",reference:ref},"APPROVED",approver,{reason:"again"}).errors.includes("TRANSITION_NOT_ALLOWED")));
test("provider conformance rejects incomplete adapter",async()=>assert.equal((await conformanceCheck({put(){}})).valid,false));
test("operational readiness fails closed without provider and identity",()=>assert.equal(buildOperationalAcceptance({}).readiness,"BLOCKED"));

test("provider conformance accepts a fully capable test adapter",async()=>{
 const store=new Map();
 const adapter={
  async health(){return {available:true,encryptionAtRest:true,immutable:true,privateAccess:true};},
  async put(x){if(store.has(x.objectKey))throw Error("exists");store.set(x.objectKey,{...x,versionId:"v1"});return {sha256:x.sha256,bytes:x.bytes,versionId:"v1"};},
  async getMetadata(k){const x=store.get(k);return x&&{sha256:x.sha256,bytes:x.bytes,versionId:x.versionId};},
  async openReadStream(k,v){return store.has(k)&&v==="v1"?{readable:true}:null;},
  async deleteOrTombstone(k){store.delete(k);return {status:"TOMBSTONED"};}
 };
 const r=await conformanceCheck(adapter);assert.equal(r.valid,true);assert.equal(r.checks.length,5);
});
