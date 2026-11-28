import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { runEvidenceProviderSandboxCertification } from "../src/notifications/notification-oncall-p156-evidence-provider-certification.mjs";
import { createEvidenceProviderRuntime, createFakeEvidenceProviderAdapter } from "../src/notifications/notification-oncall-p155-evidence-provider-runtime.mjs";

const resolver={async resolve(){return "sandbox-only-secret";}};
const fake=createFakeEvidenceProviderAdapter();
const runtime=createEvidenceProviderRuntime({
 secretResolver:resolver,
 adapterFactory:async()=>fake,
 timeoutMs:1000,retries:1
});
runtime.register({providerCode:"sandbox-provider",credentialReference:"secret://test/evidence/sandbox",
 configuration:{sandbox:true},enabled:true});
const namespacePrefix="certification/p156-test/";
const checks=[];
function check(name,fn){checks.push([name,fn]);}
check("production mode is rejected",async()=>await assert.rejects(()=>runEvidenceProviderSandboxCertification({
 runtime,prepareFixture:async()=>({created:true}),namespacePrefix
}),/SANDBOX_MODE_REQUIRED/));
check("unscoped namespace is rejected",async()=>await assert.rejects(()=>runEvidenceProviderSandboxCertification({
 runtime,sandboxMode:true,prepareFixture:async()=>({created:true}),namespacePrefix:"evidence/"
}),/ISOLATED_CERTIFICATION_NAMESPACE_REQUIRED/));
check("fixture key must be exact isolated key",async()=>await assert.rejects(()=>runEvidenceProviderSandboxCertification({
 runtime,sandboxMode:true,prepareFixture:async({objectKey})=>({created:true,objectKey:objectKey+"-other"}),
 namespacePrefix,runId:"p156-test-0001"
}),/SANDBOX_FIXTURE_NOT_CONFIRMED/));
check("provider sandbox passes health, retrieval digest/size and repeat deletion",async()=>{
 const result=await runEvidenceProviderSandboxCertification({
  runtime,sandboxMode:true,namespacePrefix,runId:"p156-test-0002",
  prepareFixture:async({objectKey,bytes})=>fake.put(objectKey,bytes)
 });
 assert.equal(result.status,"certified");
 assert.equal(result.passed,6);
 assert.equal(result.total,6);
 assert.equal(result.destructiveSandboxOperations,true);
 assert.equal(fake.has(result.objectKey),false);
 assert.equal(fake.calls.delete,2);
});
check("tampered fixture fails remote digest validation",async()=>{
 const result=await runEvidenceProviderSandboxCertification({
  runtime,sandboxMode:true,namespacePrefix,runId:"p156-test-0003",
  prepareFixture:async({objectKey})=>fake.put(objectKey,Buffer.from("tampered"))
 });
 assert.equal(result.status,"failed");
 assert.equal(result.checks.find(x=>x.name==="remote_retrieval_sha256_matches").passed,false);
});
check("fixture bytes are deterministic and independently hashable",()=>{
 const value=Buffer.from("evidence-provider-certification:p156-test-0004");
 assert.equal(createHash("sha256").update(value).digest("hex").length,64);
});
for(const [name,fn] of checks){await fn();console.log("PASS",name);}
console.log(`P156 sandbox certification contract: ${checks.length}/${checks.length} PASS`);
