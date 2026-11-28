import assert from "node:assert/strict";
import { runEvidenceProviderUploadLifecycleCertification } from "../src/notifications/notification-oncall-p158-evidence-provider-upload-lifecycle.mjs";
import { createEvidenceProviderRuntime, createFakeEvidenceProviderAdapter } from "../src/notifications/notification-oncall-p155-evidence-provider-runtime.mjs";
const resolver={async resolve(){return "sandbox-secret";}};
function makeRuntime(adapter){
 const runtime=createEvidenceProviderRuntime({secretResolver:resolver,adapterFactory:async()=>adapter,timeoutMs:1000,retries:0});
 runtime.register({providerCode:"p158-sandbox",credentialReference:"secret://test/p158/evidence",configuration:{sandbox:true},enabled:true});
 return runtime;
}
const fake=createFakeEvidenceProviderAdapter();
const runtime=makeRuntime(fake);
const prefix="certification/p158/run-suite/";
const tests=[
 ["production mode is rejected",async()=>assert.rejects(()=>runEvidenceProviderUploadLifecycleCertification({runtime,namespacePrefix:prefix}),/SANDBOX_MODE_REQUIRED/)],
 ["non-isolated namespace is rejected",async()=>assert.rejects(()=>runEvidenceProviderUploadLifecycleCertification({runtime,sandboxMode:true,namespacePrefix:"evidence/"}),/P158_ISOLATED_NAMESPACE_REQUIRED/)],
 ["upload retrieval integrity and idempotent deletion pass",async()=>{
   const result=await runEvidenceProviderUploadLifecycleCertification({runtime,sandboxMode:true,namespacePrefix:prefix,runId:"p158-run-0001"});
   assert.equal(result.status,"certified");assert.equal(result.passed,8);assert.equal(result.total,8);
   assert.equal(fake.calls.upload,1);assert.equal(fake.calls.retrieve,1);assert.equal(fake.calls.delete,2);
 }],
 ["runtime refuses empty upload bytes",async()=>await assert.rejects(()=>runtime.upload({objectKey:"x",bytes:Buffer.alloc(0)}),/INVALID_UPLOAD_REQUEST/)],
 ["runtime refuses oversized upload",async()=>await assert.rejects(()=>runtime.upload({objectKey:"x",bytes:Buffer.alloc(25*1024*1024+1)}),/INVALID_UPLOAD_REQUEST/)],
 ["unconfigured runtime cannot upload",async()=>{
   const disabled=createEvidenceProviderRuntime({secretResolver:resolver,adapterFactory:async()=>fake});
   const result=await disabled.upload({objectKey:"x",bytes:Buffer.from("x")});
   assert.equal(result.configured,false);assert.equal(result.uploaded,false);
 }],
 ["upload receipt must confirm exact object key",async()=>{
   const bad={...fake,async upload(){return {uploaded:true,objectKey:"other",sizeBytes:1};}};
   const r=makeRuntime(bad);
   const result=await r.upload({objectKey:"expected",bytes:Buffer.from("x")});
   assert.equal(result.uploaded,true);assert.equal(result.objectKey,null);assert.equal(result.errorCode,"UPLOAD_NOT_CONFIRMED");
 }],
 ["upload operation is capability-advertised",async()=>assert.equal(runtime.capabilities().upload,true)]
];
for(const [name,fn] of tests){await fn();console.log("PASS",name);}
console.log(`P158 provider upload lifecycle contract: ${tests.length}/${tests.length} PASS`);
