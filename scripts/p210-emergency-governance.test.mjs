import test from 'node:test';
import assert from 'node:assert/strict';
import {validateEmergencyScope,requestEmergencyControl,approveEmergencyControl,validateSlaPolicy,evaluateIncidentSla,requestBreakGlassGrant,approveBreakGlassGrant,assertBreakGlassScope} from './p210-emergency-governance-lib.mjs';
const now=Date.parse('2026-11-28T12:00:00Z');
const actor=(actorId,permission)=>({tenantId:'tenant-1',actorId,permissions:[permission],mfaVerified:true,stepUpAt:new Date(now).toISOString()});
const emergency='platform.evidence_audit.emergency.manage',approve='platform.evidence_audit.emergency.approve';
const bgReq='platform.evidence_audit.breakglass.request',bgApprove='platform.evidence_audit.breakglass.approve';
test('emergency scope is explicit and disallows wildcard and unknown actions',()=>{
 assert.deepEqual(validateEmergencyScope({providerCodes:['store-a'],actions:['provider.read']}),{providerCodes:['store-a'],actions:['provider.read']});
 assert.throws(()=>validateEmergencyScope({providerCodes:['*']}),/EMERGENCY_PROVIDER_SCOPE_REQUIRED/);
 assert.throws(()=>validateEmergencyScope({providerCodes:['store-a'],actions:['root']}),/EMERGENCY_ACTION_SCOPE_INVALID/);
});
test('emergency disable requires fresh MFA, reason, bounded expiry and scope',()=>{
 const input={providerCode:'store-a',operation:'DISABLE',scope:{providerCodes:['store-a']},expiresAt:new Date(now+3600000).toISOString(),reason:'Disable provider while investigating security alert'};
 assert.equal(requestEmergencyControl(input,actor('one',emergency),{now}).status,'PENDING_APPROVAL');
 assert.throws(()=>requestEmergencyControl({...input,expiresAt:new Date(now+8*3600000).toISOString()},actor('one',emergency),{now}),/EMERGENCY_EXPIRY_INVALID/);
 assert.throws(()=>requestEmergencyControl(input,{...actor('one',emergency),mfaVerified:false},{now}),/P210_RECENT_MFA_REQUIRED/);
});
test('emergency approval enforces independence and activates only on approval',()=>{
 const c={tenantId:'tenant-1',requestedBy:'one',operation:'DISABLE',status:'PENDING_APPROVAL',expiresAt:new Date(now+60000).toISOString(),revision:1};
 assert.equal(approveEmergencyControl(c,actor('two',approve),{now}).status,'ACTIVE');
 assert.throws(()=>approveEmergencyControl(c,actor('one',approve),{now}),/EMERGENCY_SEPARATION_OF_DUTIES_REQUIRED/);
});
test('reenable must target an existing control and remains an approval request',()=>{
 const input={providerCode:'store-a',operation:'REENABLE',targetControlId:'control-1',scope:{providerCodes:['store-a']},reason:'Restore provider after the containment review'};
 assert.equal(requestEmergencyControl(input,actor('one',emergency),{now}).status,'PENDING_APPROVAL');
 assert.throws(()=>requestEmergencyControl({...input,targetControlId:null},actor('one',emergency),{now}),/EMERGENCY_TARGET_REQUIRED/);
});
test('SLA policy clock ordering and bounds are enforced',()=>{
 assert.deepEqual(validateSlaPolicy({severity:'HIGH',acknowledgeSeconds:300,mitigateSeconds:900,resolveSeconds:3600}),{severity:'HIGH',acknowledgeSeconds:300,mitigateSeconds:900,resolveSeconds:3600,enabled:true});
 assert.throws(()=>validateSlaPolicy({severity:'HIGH',acknowledgeSeconds:900,mitigateSeconds:300,resolveSeconds:3600}),/SLA_CLOCKS_INVALID/);
});
test('SLA evaluator emits only the currently overdue incident stage',()=>{
 const policy={enabled:true,acknowledgeSeconds:60,mitigateSeconds:300,resolveSeconds:900};
 const i={id:'inc-1',status:'OPEN',severity:'HIGH',firstSeenAt:new Date(now-120000).toISOString()};
 assert.equal(evaluateIncidentSla(i,policy,{now}).stage,'ACKNOWLEDGEMENT_OVERDUE');
 assert.equal(evaluateIncidentSla({...i,status:'RESOLVED'},policy,{now}),null);
});
test('break-glass grant is short-lived, scoped and requires two independent approvers',()=>{
 const input={scope:{providerCodes:['store-a']},actions:['provider.read'],expiresAt:new Date(now+1800000).toISOString(),reason:'Emergency recovery access for active incident INC-42 with on-call approval'};
 const g=requestBreakGlassGrant(input,actor('requester',bgReq),{now});
 const a1=approveBreakGlassGrant(g,[],actor('approver-1',bgApprove),{now});
 assert.equal(a1.status,'PENDING_APPROVAL');
 const a2=approveBreakGlassGrant(g,[{approverId:'approver-1'}],actor('approver-2',bgApprove),{now});
 assert.equal(a2.status,'ACTIVE');
 assert.throws(()=>requestBreakGlassGrant({...input,expiresAt:new Date(now+2*3600000).toISOString()},actor('requester',bgReq),{now}),/BREAKGLASS_EXPIRY_INVALID/);
});
test('break-glass scope assertion rejects cross-tenant, expired and out-of-scope actions',()=>{
 const g={tenantId:'tenant-1',status:'ACTIVE',expiresAt:new Date(now+10000).toISOString(),actions:['provider.read'],scope:{providerCodes:['store-a']}};
 assert.equal(assertBreakGlassScope(g,{tenantId:'tenant-1',providerCode:'store-a',action:'provider.read',now}),true);
 assert.throws(()=>assertBreakGlassScope(g,{tenantId:'tenant-2',providerCode:'store-a',action:'provider.read',now}),/BREAKGLASS_GRANT_INACTIVE/);
 assert.throws(()=>assertBreakGlassScope(g,{tenantId:'tenant-1',providerCode:'store-b',action:'provider.read',now}),/BREAKGLASS_SCOPE_DENIED/);
});