import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createHash } from 'node:crypto';
import { createEvidenceObjectProviderClient, runEvidenceProviderSandboxCertification, assertProviderDeletionEligible, buildProviderCertificationGate } from './p208-evidence-provider-certification-lib.mjs';

const tenantId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
function serverHarness({hold=false,retainUntil=null}={}) {
  const objects=new Map(), versions=new Map(); let next=1;
  const server=http.createServer(async(req,res)=>{
    const u=new URL(req.url,'http://localhost');
    const key=decodeURIComponent(u.pathname.replace(/^\/v1\/objects\//,''));
    if(req.headers.authorization!=='Bearer sandbox-token'){res.writeHead(401);return res.end();}
    if(req.method==='PUT'){
      let chunks=[];for await(const c of req)chunks.push(c);const bytes=Buffer.concat(chunks);const digest=createHash('sha256').update(bytes).digest('hex');
      if(req.headers['if-none-match']!=='*'||req.headers['x-content-sha256']!==digest||Number(req.headers['x-content-length'])!==bytes.length){res.writeHead(400);return res.end();}
      if(objects.has(key)){res.writeHead(412);return res.end();}
      const versionId=`v${next++}`;const object={bytes,digest,versionId,hold,retainUntil};objects.set(key,object);versions.set(`${key}:${versionId}`,object);
      res.writeHead(201,{'content-type':'application/json'});return res.end(JSON.stringify({versionId}));
    }
    if(req.method==='HEAD'){
      const version=u.searchParams.get('versionId');const object=version?versions.get(`${key}:${version}`):objects.get(key);
      if(!object){res.writeHead(404);return res.end();}
      res.writeHead(200,{'x-object-sha256':object.digest,'x-object-bytes':String(object.bytes.length),'x-object-version-id':object.versionId,'x-object-legal-hold':String(object.hold),'x-object-retain-until':object.retainUntil??''});return res.end();
    }
    if(req.method==='DELETE'){
      const version=u.searchParams.get('versionId');const object=versions.get(`${key}:${version}`);
      if(!object||req.headers['if-match']!==version){res.writeHead(404);return res.end();}
      if(object.hold||(object.retainUntil&&Date.parse(object.retainUntil)>Date.now())){res.writeHead(423);return res.end();}
      versions.delete(`${key}:${version}`);objects.delete(key);res.writeHead(204);return res.end();
    }
    res.writeHead(405);res.end();
  });
  return {server,objects,versions,listen:()=>new Promise(resolve=>server.listen(0,'127.0.0.1',()=>resolve(`http://127.0.0.1:${server.address().port}`))),close:()=>new Promise(resolve=>server.close(resolve))};
}

test('provider client rejects insecure non-local endpoint',()=>{
  assert.throws(()=>createEvidenceObjectProviderClient({baseUrl:'http://storage.example.com',token:'x'}),/PROVIDER_HTTPS_REQUIRED/);
});
test('provider client rejects credentials embedded in endpoint URL',()=>{
  assert.throws(()=>createEvidenceObjectProviderClient({baseUrl:'https://user:pass@storage.example.com',token:'x'}),/PROVIDER_BASE_URL_MUST_NOT_CONTAIN_CREDENTIALS/);
});
test('provider client rejects unsafe object keys and version IDs',async()=>{
  const h=serverHarness();const url=await h.listen();const c=createEvidenceObjectProviderClient({baseUrl:url,token:'sandbox-token',allowInsecureLocalhost:true});
  await assert.rejects(()=>c.head({objectKey:'tenant/../secret'}),/EVIDENCE_OBJECT_KEY_INVALID/);
  await assert.rejects(()=>c.head({objectKey:`${tenantId}/evidence/file.bin`,versionId:'../bad'}),/EVIDENCE_OBJECT_VERSION_INVALID/);
  await h.close();
});
test('HEAD fails closed when provider omits legal-hold or retention metadata',async()=>{
  const headers=new Headers({'x-object-sha256':'a'.repeat(64),'x-object-bytes':'10','x-object-version-id':'v1'});
  const c=createEvidenceObjectProviderClient({baseUrl:'https://storage.example.com',token:'x',fetchImpl:async()=>new Response(null,{status:200,headers})});
  await assert.rejects(()=>c.head({objectKey:`${tenantId}/evidence/file.bin`,versionId:'v1'}),/PROVIDER_HEAD_METADATA_INVALID/);
});
test('real HTTP sandbox contract certifies conditional PUT, HEAD parity, immutability and version delete',async()=>{
  const h=serverHarness();const url=await h.listen();
  try{
    const c=createEvidenceObjectProviderClient({baseUrl:url,token:'sandbox-token',allowInsecureLocalhost:true});
    const result=await runEvidenceProviderSandboxCertification(c,{tenantId,providerCode:'sandbox'});
    assert.equal(result.status,'CERTIFIED');assert.equal(result.passed,5);assert.equal(result.failed,0);assert.equal(result.productionEnabled,false);assert.match(result.certificateSha256,/^[a-f0-9]{64}$/);
    assert.equal(h.objects.size,0);
  }finally{await h.close();}
});
test('sandbox certification fails closed when provider requires legal hold on deletion',async()=>{
  const h=serverHarness({hold:true});const url=await h.listen();
  try{
    const c=createEvidenceObjectProviderClient({baseUrl:url,token:'sandbox-token',allowInsecureLocalhost:true});
    const result=await runEvidenceProviderSandboxCertification(c,{tenantId,providerCode:'sandbox'});
    assert.equal(result.status,'FAILED');assert.equal(result.checks.find(x=>x.name==='version_specific_delete').status,'FAIL');assert.equal(result.productionEnabled,false);
  }finally{await h.close();}
});
test('delete eligibility requires exact version metadata and blocks hold and active retention',()=>{
  const expected={sha256:'a'.repeat(64),bytes:12,versionId:'v1'};
  assert.equal(assertProviderDeletionEligible({...expected,legalHold:false,retainUntil:null},expected),true);
  assert.throws(()=>assertProviderDeletionEligible({...expected,legalHold:true},expected),/PROVIDER_DELETE_LEGAL_HOLD/);
  assert.throws(()=>assertProviderDeletionEligible({...expected,retainUntil:new Date(Date.now()+60000).toISOString()},expected),/PROVIDER_DELETE_RETENTION_ACTIVE/);
  assert.throws(()=>assertProviderDeletionEligible({...expected,versionId:'v2'},expected),/PROVIDER_DELETE_METADATA_MISMATCH/);
});
test('provider certification gate cannot enable production from a sandbox certificate alone',()=>{
  const result=buildProviderCertificationGate({providerConfigured:true,securityApproval:false,latestCertification:{status:'CERTIFIED',certificateSha256:'a'.repeat(64)}});
  assert.equal(result.status,'BLOCKED');assert.equal(result.productionEnabled,false);assert.ok(result.blockers.includes('SECURITY_APPROVAL_REQUIRED'));
});
test('sandbox certification plus provider configuration still requires separate security review',()=>{
  const result=buildProviderCertificationGate({providerConfigured:true,securityApproval:true,latestCertification:{status:'CERTIFIED',certificateSha256:'b'.repeat(64)}});
  assert.equal(result.status,'REVIEW_REQUIRED');assert.equal(result.productionEnabled,false);
});
test('provider certification gate remains blocked for unconfigured provider',()=>{
  const result=buildProviderCertificationGate({latestCertification:{status:'CERTIFIED',certificateSha256:'a'.repeat(64)},securityApproval:true});
  assert.equal(result.status,'BLOCKED');assert.ok(result.blockers.includes('PROVIDER_NOT_CONFIGURED'));
});
test('P208 migration records append-only provider certifications and worker heartbeats with forced RLS',async()=>{
  const {readFile}=await import('node:fs/promises');const sql=await readFile(new URL('../database/migrations/202611280130-gr7-p208-provider-certification-and-worker-health.sql',import.meta.url),'utf8');
  for(const token of ['evidence_audit_provider_certifications','evidence_audit_provider_certification_checks','evidence_audit_worker_heartbeats','FORCE ROW LEVEL SECURITY','provider_certification_immutable'])assert.ok(sql.includes(token),token);
});
