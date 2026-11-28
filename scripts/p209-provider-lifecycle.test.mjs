import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  validateSecretReference, validateProviderEndpoint, prepareProviderRegistration,
  approveProviderRegistration, prepareCredentialRotation, activateCredentialRotation,
  revokeProvider, detectProviderOperationalIncidents, transitionProviderIncident
} from './p209-provider-lifecycle-lib.mjs';

const now=Date.parse('2026-11-28T12:00:00Z');
const actor=(actorId,permission)=>({tenantId:'tenant-1',actorId,permissions:[permission],mfaVerified:true,stepUpAt:new Date(now).toISOString()});
const cert={id:'cert-1',tenantId:'tenant-1',providerCode:'store-a',status:'CERTIFIED',completedAt:new Date(now-1000).toISOString()};
const base={tenantId:'tenant-1',providerCode:'store-a',displayName:'Store A',endpointOrigin:'https://storage.example.test',status:'PENDING_REVIEW',revision:1,requestedBy:'requester',pendingCredentialId:'cred-1'};
const pending={id:'cred-1',tenantId:'tenant-1',providerCode:'store-a',secretReference:'vault://kv/providers/store-a#v1',status:'PENDING',requestedBy:'requester'};

test('secret references accept supported vault URIs and reject inline/path traversal',()=>{
 assert.equal(validateSecretReference('vault://kv/providers/store-a#v1'),'vault://kv/providers/store-a#v1');
 for(const v of ['plaintext-token','https://vault.example/token','vault://kv/secret?token=x','vault://../secret']) assert.throws(()=>validateSecretReference(v));
});
test('provider endpoint is HTTPS origin only',()=>{
 assert.equal(validateProviderEndpoint('https://storage.example.test'),'https://storage.example.test');
 for(const v of ['http://storage.example.test','https://u:p@storage.example.test','https://storage.example.test/path','https://storage.example.test?x=1']) assert.throws(()=>validateProviderEndpoint(v));
});
test('registration requires current certificate, permission, MFA and a reference not a raw secret',()=>{
 const input={providerCode:'store-a',displayName:'Store A',endpointOrigin:'https://storage.example.test',secretReference:'vault://kv/providers/store-a#v1',reason:'Register approved sandbox provider',requestId:'cmd-1'};
 assert.equal(prepareProviderRegistration(input,actor('requester','platform.evidence_audit.provider.register'),cert,{now}).status,'PENDING_REVIEW');
 assert.throws(()=>prepareProviderRegistration({...input,secretValue:'token'},actor('requester','platform.evidence_audit.provider.register'),cert,{now}),/RAW_PROVIDER_SECRET_NOT_ACCEPTED/);
 assert.throws(()=>prepareProviderRegistration(input,actor('requester','wrong'),cert,{now}),/PROVIDER_PERMISSION_REQUIRED/);
 assert.throws(()=>prepareProviderRegistration(input,actor('requester','platform.evidence_audit.provider.register'),{...cert,status:'FAILED'},{now}),/PROVIDER_CERTIFICATION_REQUIRED/);
});
test('registration approval uses independent approver and activates staged credential',()=>{
 const r=approveProviderRegistration(base,pending,actor('approver','platform.evidence_audit.provider.approve'),cert,{now});
 assert.equal(r.provider.status,'ACTIVE'); assert.equal(r.provider.activeCredentialId,'cred-1'); assert.equal(r.credential.activatedBy,'approver');
 assert.throws(()=>approveProviderRegistration(base,pending,actor('requester','platform.evidence_audit.provider.approve'),cert,{now}),/PROVIDER_SEPARATION_OF_DUTIES_REQUIRED/);
});
test('expired or wrong-tenant certification cannot approve provider',()=>{
 assert.throws(()=>approveProviderRegistration(base,pending,actor('approver','platform.evidence_audit.provider.approve'),{...cert,tenantId:'tenant-2'},{now}),/PROVIDER_CERTIFICATION_REQUIRED/);
 assert.throws(()=>approveProviderRegistration(base,pending,actor('approver','platform.evidence_audit.provider.approve'),{...cert,completedAt:new Date(now-40*86400_000).toISOString()},{now}),/PROVIDER_CERTIFICATION_STALE/);
});
test('rotation stages immutable secret reference and uses optimistic revision',()=>{
 const p={...base,status:'ACTIVE',revision:4,activeSecretReference:'vault://kv/providers/store-a#v1'};
 const r=prepareCredentialRotation(p,{expectedRevision:4,credentialId:'cred-2',secretReference:'vault://kv/providers/store-a#v2',reason:'Rotate provider credential after scheduled renewal'},actor('requester','platform.evidence_audit.provider.rotate'),{now});
 assert.equal(r.credential.status,'PENDING'); assert.equal(r.provider.revision,5);
 assert.throws(()=>prepareCredentialRotation(p,{expectedRevision:3,credentialId:'cred-2',secretReference:'vault://kv/providers/store-a#v2',reason:'Rotate provider credential after scheduled renewal'},actor('requester','platform.evidence_audit.provider.rotate'),{now}),/PROVIDER_REVISION_CONFLICT/);
});
test('rotation activation requires separate operator and retires previous reference',()=>{
 const p={...base,status:'ACTIVE',revision:5,activeSecretReference:'vault://kv/providers/store-a#v1',pendingCredentialId:'cred-2'};
 const next={...pending,id:'cred-2',secretReference:'vault://kv/providers/store-a#v2'};
 const r=activateCredentialRotation(p,{...pending,status:'ACTIVE'},next,{expectedRevision:5},actor('approver','platform.evidence_audit.provider.rotate'),cert,{now});
 assert.equal(r.provider.activeSecretReference,next.secretReference); assert.equal(r.previousCredential.status,'RETIRED');
 assert.throws(()=>activateCredentialRotation(p,null,next,{expectedRevision:5},actor('requester','platform.evidence_audit.provider.rotate'),cert,{now}),/PROVIDER_SEPARATION_OF_DUTIES_REQUIRED/);
});
test('revocation clears active secret reference and increments revision',()=>{
 const p={...base,status:'ACTIVE',revision:7,activeSecretReference:'vault://kv/providers/store-a#v2'};
 const r=revokeProvider(p,{expectedRevision:7,reason:'Credential suspected compromised; revoke now'},actor('security','platform.evidence_audit.provider.revoke'),{now});
 assert.equal(r.status,'REVOKED'); assert.equal(r.activeSecretReference,null); assert.equal(r.revision,8);
 assert.throws(()=>revokeProvider(p,{expectedRevision:6,reason:'Credential suspected compromised; revoke now'},actor('security','platform.evidence_audit.provider.revoke'),{now}),/PROVIDER_REVISION_CONFLICT/);
});
test('incident detector identifies stale/degraded worker, dead-letter surge and failed integrity',()=>{
 const rows=detectProviderOperationalIncidents({heartbeats:[{tenantId:'tenant-1',workerId:'w1',heartbeatAt:new Date(now-600000).toISOString(),state:'DEGRADED'}],deadLetters:Array.from({length:6},()=>({tenantId:'tenant-1',status:'dead_letter'})),integrityRuns:[{tenantId:'tenant-1',id:'run-1',status:'FAILED'}],now});
 assert.equal(rows.length,4);
 for(const code of ['AUDIT_WORKER_HEARTBEAT_STALE','AUDIT_OUTBOX_DEAD_LETTER_THRESHOLD','AUDIT_CHAIN_INTEGRITY_FAILED']) assert.ok(rows.some(x=>x.signalCode===code));
});
test('incident workflow enforces ordered transitions and revision checks',()=>{
 const i={id:'i1',tenantId:'tenant-1',status:'OPEN',revision:1};
 const r=transitionProviderIncident(i,{expectedRevision:1,nextStatus:'ACKNOWLEDGED',reason:'Incident accepted by on-call operator'},actor('operator','platform.evidence_audit.incident.manage'),{now});
 assert.equal(r.status,'ACKNOWLEDGED');
 assert.throws(()=>transitionProviderIncident(i,{expectedRevision:0,nextStatus:'ACKNOWLEDGED',reason:'Incident accepted by on-call operator'},actor('operator','platform.evidence_audit.incident.manage'),{now}),/INCIDENT_REVISION_CONFLICT/);
 assert.throws(()=>transitionProviderIncident(i,{expectedRevision:1,nextStatus:'RESOLVED',reason:'Skip required response'},actor('operator','platform.evidence_audit.incident.manage'),{now}),/INCIDENT_TRANSITION_NOT_ALLOWED/);
});
test('migration enforces forced tenant RLS and credential/provider immutability',()=>{
 const sql=fs.readFileSync(new URL('../database/migrations/202611280131-gr7-p209-provider-governance-and-operational-incidents.sql',import.meta.url),'utf8');
 for(const token of ['evidence_audit_provider_registry','evidence_audit_provider_credentials','evidence_audit_provider_lifecycle_events','evidence_audit_provider_incidents','evidence_audit_provider_incident_events','FORCE ROW LEVEL SECURITY','reject_p209_credential_reference_mutation','guard_p209_provider_registry_mutation']) assert.ok(sql.includes(token));
});
test('routes protect lifecycle mutations with MFA and persisted permissions',()=>{
 const s=fs.readFileSync(new URL('../backend/api/src/platform/audit-integrity-p209-routes.ts',import.meta.url),'utf8');
 for(const token of ['evaluateOperationalSignals','requireRecentMfa','platform.evidence_audit.provider.register','platform.evidence_audit.provider.approve','platform.evidence_audit.provider.rotate','platform.evidence_audit.provider.revoke','platform.evidence_audit.incident.manage']) assert.ok(s.includes(token));
});
test('incident and provider evidence paths do not accept or return raw credentials',()=>{
 const lib=fs.readFileSync(new URL('./p209-provider-lifecycle-lib.mjs',import.meta.url),'utf8');
 assert.ok(lib.includes('RAW_PROVIDER_SECRET_NOT_ACCEPTED')); assert.ok(!lib.includes('secretValue:'));
});
