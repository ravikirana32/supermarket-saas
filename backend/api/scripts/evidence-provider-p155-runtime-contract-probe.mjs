import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { verifyStoredEvidence, executeEvidenceDeletion } from "../src/notifications/notification-oncall-p152-evidence-lifecycle-contract.mjs";
import { createEvidenceProviderRuntime, createFakeEvidenceProviderAdapter } from "../src/notifications/notification-oncall-p155-evidence-provider-runtime.mjs";

const bytes=Buffer.from("p155 evidence bytes");
const digest=createHash("sha256").update(bytes).digest("hex");
let resolvedReference=null;
const resolver={async resolve(reference){resolvedReference=reference;return "test-only-secret";}};
let fake; const adapters=[];
const runtime=createEvidenceProviderRuntime({secretResolver:resolver,adapterFactory:async({configuration,credential})=>{
 assert.equal(credential,"test-only-secret");
 assert.equal(configuration.bucket,"test-bucket");
 fake=createFakeEvidenceProviderAdapter({objects:{"repairs/evidence-1":bytes}}); adapters.push(fake);
 return fake;
},timeoutMs:1000,retries:1});
const checks=[];
function check(name,fn){checks.push([name,fn]);}
check("provider runtime starts disabled",()=>assert.equal(runtime.capabilities().enabled,false));
check("unregistered retrieval is not configured",async()=>assert.equal((await runtime.retrieve({objectKey:"x"})).configured,false));
check("registration accepts secret reference, not raw credential",()=>assert.throws(()=>runtime.register({providerCode:"evidence-main",credentialReference:"raw-secret",configuration:{}}),/INVALID_CREDENTIAL_REFERENCE/));
check("registration stores provider metadata only",()=>assert.equal(runtime.register({providerCode:"evidence-main",credentialReference:"secret://platform/evidence/provider",configuration:{bucket:"test-bucket"},enabled:true}).registered,true));
check("secret manager receives reference only",async()=>{await runtime.healthCheck();assert.equal(resolvedReference,"secret://platform/evidence/provider");});
check("health check is authenticated through resolved secret",async()=>assert.equal((await runtime.healthCheck()).status,"healthy"));
check("retrieval returns copied bytes",async()=>{const result=await runtime.retrieve({objectKey:"repairs/evidence-1"});assert.deepEqual(result.bytes,bytes);result.bytes[0]=0;assert.deepEqual(await fake.retrieve({objectKey:"repairs/evidence-1"}).then(x=>x.bytes),bytes);});
check("P152 independent SHA-256 and size verification succeeds",async()=>assert.equal((await verifyStoredEvidence({objectKey:"repairs/evidence-1",expectedSha256:digest,expectedSizeBytes:bytes.length},runtime)).status,"verified"));
check("P152 reports missing object without claiming verification",async()=>assert.equal((await verifyStoredEvidence({objectKey:"missing",expectedSha256:digest,expectedSizeBytes:bytes.length},runtime)).status,"missing"));
check("P152 deletion approval gates provider execution",async()=>assert.equal((await executeEvidenceDeletion({requestId:"req-155",objectKey:"repairs/evidence-1",requestedBy:"u1",firstApprover:"u2",secondApprover:"u3",legalHold:false,retentionExpired:true},runtime)).status,"deleted"));
check("provider deletion is idempotently confirmed",async()=>{const result=await runtime.delete({objectKey:"repairs/evidence-1",idempotencyKey:"manual-repair-evidence-delete:req-155"});assert.equal(result.deleted,true);});
check("invalid object key rejected",async()=>await assert.rejects(()=>runtime.retrieve({objectKey:""}),/INVALID_OBJECT_KEY/));
check("invalid deletion idempotency key rejected",async()=>await assert.rejects(()=>runtime.delete({objectKey:"x",idempotencyKey:"bad"}),/INVALID_DELETE_REQUEST/));
check("retry budget bounded",()=>assert.throws(()=>createEvidenceProviderRuntime({secretResolver:resolver,adapterFactory:async()=>({}),retries:9}),/INVALID_RETRY_COUNT/));
check("fake adapter records operation calls",()=>{const totals=adapters.reduce((a,x)=>({healthCheck:a.healthCheck+x.calls.healthCheck,retrieve:a.retrieve+x.calls.retrieve,delete:a.delete+x.calls.delete}),{healthCheck:0,retrieve:0,delete:0});assert.ok(totals.healthCheck>=1);assert.ok(totals.retrieve>=2);assert.ok(totals.delete>=1);});
for(const [name,fn] of checks){await fn();console.log("PASS",name);}
console.log(`P155 provider runtime contract: ${checks.length}/${checks.length} PASS`);
