import assert from "node:assert/strict";
import { createEvidenceProviderGovernance } from "../src/notifications/notification-oncall-p159-evidence-provider-governance.mjs";
const dossier={
 providerCode:"acme-object-store",providerName:"Acme Object Storage",
 documentationUrl:"https://docs.example.test/storage",apiBaseUrl:"https://api.example.test",
 sandboxBaseUrl:"https://sandbox.example.test",credentialReference:"secret://platform/evidence/acme-v1",
 authenticationDocumentation:"Official documented auth and signing scheme, reviewed by security.",
 operations:["healthCheck","upload","retrieve","delete"],
 idempotencyDocumentation:"Provider delete idempotency behavior and replay outcomes documented.",
 sandboxIsolationEvidence:"Dedicated sandbox account, isolated bucket and namespace controls documented."
};
const security={id:"security-01",role:"platform_security"};
const operations={id:"operations-01",role:"platform_operations"};
const admin={id:"admin-01",role:"superadmin"};
const cert={status:"certified",destructiveSandboxOperations:true,checks:[
 "provider_health_healthy","upload_confirmed","upload_size_confirmed","retrieval_bytes_returned",
 "retrieval_sha256_matches","retrieval_size_matches","delete_confirmed","repeat_delete_confirmed"
].map(name=>({name,passed:true}))};
const make=()=>createEvidenceProviderGovernance({now:()=> "2026-11-27T10:00:00.000Z"});
const cases=[
 ["submission requires approved governance actor",()=>{
   const g=make();assert.throws(()=>g.submitDossier(dossier,{id:"x",role:"cashier"}),/AUTHORIZED_PLATFORM_ACTOR_REQUIRED/);
 }],
 ["incomplete provider dossier cannot be submitted",()=>{
   const g=make();assert.throws(()=>g.submitDossier({...dossier,apiBaseUrl:"http://unsafe"},security),/PROVIDER_DOSSIER_INCOMPLETE/);
 }],
 ["sandbox certificate requires every lifecycle control",()=>{
   const g=make();g.submitDossier(dossier,security);
   assert.throws(()=>g.recordSandboxCertification({...cert,checks:cert.checks.slice(0,4)},security),/SANDBOX_CERTIFICATION_INCOMPLETE/);
 }],
 ["production approval blocked until sandbox certification",()=>{
   const g=make();g.submitDossier(dossier,security);
   assert.throws(()=>g.approveProduction({decision:"approve"},security),/SANDBOX_CERTIFICATION_REQUIRED/);
 }],
 ["same person cannot provide two approvals",()=>{
   const g=make();g.submitDossier(dossier,security);g.recordSandboxCertification(cert,security);
   g.approveProduction({decision:"approve"},security);
   assert.throws(()=>g.approveProduction({decision:"approve"},security),/DUPLICATE_APPROVER/);
 }],
 ["two distinct security and operations approvals required",()=>{
   const g=make();g.submitDossier(dossier,security);g.recordSandboxCertification(cert,security);
   assert.equal(g.approveProduction({decision:"approve"},security).state,"security_review");
   assert.equal(g.approveProduction({decision:"approve"},operations).state,"production_approved");
   assert.equal(g.snapshot().productionEnabled,false);
 }],
 ["same role cannot satisfy both approval domains",()=>{
   const g=make();g.submitDossier(dossier,security);g.recordSandboxCertification(cert,security);
   g.approveProduction({decision:"approve"},security);
   const other={id:"security-02",role:"platform_security"};
   assert.equal(g.approveProduction({decision:"approve"},other).state,"security_review");
 }],
 ["rejection terminates review",()=>{
   const g=make();g.submitDossier(dossier,security);g.recordSandboxCertification(cert,security);
   assert.equal(g.approveProduction({decision:"reject",note:"Security review rejected"},security).state,"rejected");
 }],
 ["credential rotation requires reference and explicit confirmation",()=>{
   const g=make();g.submitDossier(dossier,security);
   assert.throws(()=>g.beginCredentialRotation("plaintext-secret",security),/INVALID_CREDENTIAL_REFERENCE/);
   g.recordSandboxCertification(cert,security);
   g.beginCredentialRotation("secret://platform/evidence/acme-v2",security);
   assert.throws(()=>g.completeCredentialRotation({confirmed:false},operations),/ROTATION_CONFIRMATION_REQUIRED/);
   assert.equal(g.completeCredentialRotation({confirmed:true},operations).credentialVersion,1);
 }],
 ["rotation invalidates previous approvals",()=>{
   const g=make();g.submitDossier(dossier,security);g.recordSandboxCertification(cert,security);
   g.approveProduction({decision:"approve"},security);g.approveProduction({decision:"approve"},operations);
   g.beginCredentialRotation("secret://platform/evidence/acme-v2",security);
   const snap=g.completeCredentialRotation({confirmed:true},operations);
   assert.equal(snap.state,"security_review");assert.equal(snap.approvals.length,0);
 }],
 ["revocation immediately clears approval and disables production",()=>{
   const g=make();g.submitDossier(dossier,security);g.recordSandboxCertification(cert,security);
   g.approveProduction({decision:"approve"},security);g.approveProduction({decision:"approve"},operations);
   const snap=g.revokeProduction("Provider security incident",security);
   assert.equal(snap.state,"revoked");assert.equal(snap.productionEnabled,false);assert.equal(snap.approvals.length,0);
 }],
 ["audit history is append-only and contains no raw credentials",()=>{
   const g=make();g.submitDossier(dossier,security);g.recordSandboxCertification(cert,security);
   g.approveProduction({decision:"approve"},security);g.approveProduction({decision:"approve"},operations);
   const events=g.auditEvents();assert.equal(events.length,4);
   assert.deepEqual(events.map(x=>x.sequence),[1,2,3,4]);
   assert.ok(!JSON.stringify(events).includes("plaintext-secret"));
   assert.ok(!JSON.stringify(events).includes("sandbox-secret"));
 }],
 ["superadmin generic role cannot approve production",()=>{
   const g=make();g.submitDossier(dossier,security);g.recordSandboxCertification(cert,security);
   assert.throws(()=>g.approveProduction({decision:"approve"},admin),/AUTHORIZED_PLATFORM_ACTOR_REQUIRED/);
 }]
];
for(const [name,fn] of cases){fn();console.log("PASS",name);}
console.log(`P159 provider governance contract: ${cases.length}/${cases.length} PASS`);
