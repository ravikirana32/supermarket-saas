import test from "node:test";
import assert from "node:assert/strict";
import {evaluateFinalRelease,REQUIRED_RUNTIME_CHECKS} from "./p230-final-release-gate.mjs";
const pass=()=>({status:"PASS",evidenceRef:"ci://run/123/artifact/evidence"});
function validEvidence(){return{
 schemaVersion:1,
 runtimeChecks:Object.fromEntries(REQUIRED_RUNTIME_CHECKS.map(k=>[k,pass()])),
 gapReview:{criticalHighOpenGaps:0,allOpenPartialDeferredReviewed:true},
 dependencyLockfile:{status:"APPROVED",commit:"a".repeat(40)},
 imageProvenance:{status:"VERIFIED",images:Object.fromEntries(["api","storefront","superadmin"].map((k,i)=>[k,`ghcr.io/example/${k}@sha256:${String(i+1).repeat(64)}`]))},
 productionApproval:{status:"APPROVED",approver:"release-owner",implementer:"delivery-engineer",approvedAt:"2026-11-28T12:00:00Z"}
};}
test("P230 blocks the current NOT_RUN evidence baseline",()=>{
 const evidence={schemaVersion:1,runtimeChecks:Object.fromEntries(REQUIRED_RUNTIME_CHECKS.map(k=>[k,{status:"NOT_RUN"}])),gapReview:{criticalHighOpenGaps:null,allOpenPartialDeferredReviewed:false},dependencyLockfile:{status:"PENDING"},imageProvenance:{status:"PENDING"},productionApproval:{status:"PENDING"}};
 const r=evaluateFinalRelease(evidence);assert.equal(r.decision,"RELEASE_BLOCKED");assert.ok(r.blockerCount>=REQUIRED_RUNTIME_CHECKS.length);
});
test("P230 approves only complete runtime evidence, reviewed gaps, immutable images and independent production approval",()=>{
 const r=evaluateFinalRelease(validEvidence());assert.equal(r.decision,"RELEASE_APPROVED",JSON.stringify(r.blockers));assert.equal(r.blockerCount,0);
});
test("P230 blocks missing evidence references and mutable images",()=>{
 const e=validEvidence();e.runtimeChecks.backendTests.evidenceRef="";e.imageProvenance.images.api="ghcr.io/example/api:latest";
 const r=evaluateFinalRelease(e);assert.ok(r.blockers.includes("RUNTIME_EVIDENCE_REFERENCE_MISSING:backendTests"));assert.ok(r.blockers.includes("IMMUTABLE_IMAGE_PROVENANCE_NOT_VERIFIED"));
});
test("P230 requires a distinct production approver",()=>{
 const e=validEvidence();e.productionApproval.approver=e.productionApproval.implementer;
 const r=evaluateFinalRelease(e);assert.ok(r.blockers.includes("PRODUCTION_APPROVAL_REQUIRES_INDEPENDENT_APPROVER"));
});
