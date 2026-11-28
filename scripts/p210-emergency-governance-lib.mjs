const MAX_FUTURE_MS=4*60*60*1000;
const MAX_BREAKGLASS_MS=60*60*1000;
const SAFE_CODE=/^[a-z][a-z0-9_-]{1,63}$/;
const allowedActions=new Set(["provider.read","provider.write","provider.delete","incident.manage","audit.repair"]);
const clean=(v,max=500)=>String(v??"").trim().slice(0,max);
function requireActor(actor,permission,{now=Date.now(),maxAgeMs=5*60*1000}={}) {
 if(!actor?.tenantId||!actor?.actorId) throw new Error("ACTOR_CONTEXT_REQUIRED");
 if(!actor.permissions?.includes(permission)) throw new Error("P210_PERMISSION_REQUIRED");
 const step=Date.parse(actor.stepUpAt??"");
 if(actor.mfaVerified!==true||!Number.isFinite(step)||step>now||now-step>maxAgeMs) throw new Error("P210_RECENT_MFA_REQUIRED");
}
export function validateEmergencyScope(scope={}) {
 if(!scope||typeof scope!=="object"||Array.isArray(scope)) throw new Error("EMERGENCY_SCOPE_INVALID");
 const providerCodes=[...new Set(scope.providerCodes??[])];
 if(!providerCodes.length||providerCodes.length>50||providerCodes.some(x=>!SAFE_CODE.test(x))) throw new Error("EMERGENCY_PROVIDER_SCOPE_REQUIRED");
 const actions=[...new Set(scope.actions??["provider.read","provider.write","provider.delete"])];
 if(!actions.length||actions.length>10||actions.some(x=>!allowedActions.has(x))) throw new Error("EMERGENCY_ACTION_SCOPE_INVALID");
 return Object.freeze({providerCodes,actions});
}
export function requestEmergencyControl(input,actor,{now=Date.now()}={}) {
 requireActor(actor,"platform.evidence_audit.emergency.manage",{now});
 if(!SAFE_CODE.test(input.providerCode??"")) throw new Error("PROVIDER_CODE_INVALID");
 if(!["DISABLE","REENABLE"].includes(input.operation)) throw new Error("EMERGENCY_OPERATION_INVALID");
 if(clean(input.reason,500).length<12) throw new Error("EMERGENCY_REASON_REQUIRED");
 const scope=validateEmergencyScope(input.scope??{providerCodes:[input.providerCode]});
 if(scope.providerCodes.length!==1||scope.providerCodes[0]!==input.providerCode) throw new Error("EMERGENCY_SCOPE_PROVIDER_MISMATCH");
 if(input.operation==="DISABLE"&&["provider.read","provider.write","provider.delete"].some(a=>!scope.actions.includes(a))) throw new Error("EMERGENCY_ACTION_SCOPE_INCOMPLETE");
 const expiry=Date.parse(input.expiresAt??"");
 if(input.operation==="DISABLE"&&(!Number.isFinite(expiry)||expiry<=now||expiry>now+MAX_FUTURE_MS)) throw new Error("EMERGENCY_EXPIRY_INVALID");
 if(input.operation==="REENABLE"&&!input.targetControlId) throw new Error("EMERGENCY_TARGET_REQUIRED");
 return {tenantId:actor.tenantId,providerCode:input.providerCode,operation:input.operation,scope,reason:clean(input.reason),expiresAt:input.operation==="DISABLE"?new Date(expiry).toISOString():null,targetControlId:input.targetControlId??null,requestedBy:actor.actorId,status:"PENDING_APPROVAL"};
}
export function approveEmergencyControl(control,actor,{now=Date.now()}={}) {
 requireActor(actor,"platform.evidence_audit.emergency.approve",{now});
 if(!control||control.tenantId!==actor.tenantId||control.status!=="PENDING_APPROVAL") throw new Error("EMERGENCY_REQUEST_NOT_PENDING");
 if(control.requestedBy===actor.actorId) throw new Error("EMERGENCY_SEPARATION_OF_DUTIES_REQUIRED");
 if(control.operation==="DISABLE"&&Date.parse(control.expiresAt)<=now) throw new Error("EMERGENCY_REQUEST_EXPIRED");
 return {...control,status:control.operation==="DISABLE"?"ACTIVE":"RELEASED",approvedBy:actor.actorId,approvedAt:new Date(now).toISOString(),revision:Number(control.revision??1)+1};
}
export function validateSlaPolicy(input) {
 const severity=input.severity;
 if(!["LOW","MEDIUM","HIGH","CRITICAL"].includes(severity)) throw new Error("SLA_SEVERITY_INVALID");
 const values=["acknowledgeSeconds","mitigateSeconds","resolveSeconds"].map(k=>Number(input[k]));
 if(values.some(v=>!Number.isInteger(v)||v<60||v>30*86400)||!(values[0]<=values[1]&&values[1]<=values[2])) throw new Error("SLA_CLOCKS_INVALID");
 return {severity,acknowledgeSeconds:values[0],mitigateSeconds:values[1],resolveSeconds:values[2],enabled:input.enabled!==false};
}
export function evaluateIncidentSla(incident,policy,{now=Date.now()}={}) {
 if(!incident||!policy?.enabled||["RESOLVED","CLOSED"].includes(incident.status)) return null;
 const start=incident.status==="OPEN"?Date.parse(incident.firstSeenAt):Date.parse(incident.updatedAt);
 if(!Number.isFinite(start)) return null;
 const rules={OPEN:["ACKNOWLEDGEMENT_OVERDUE",policy.acknowledgeSeconds],ACKNOWLEDGED:["MITIGATION_OVERDUE",policy.mitigateSeconds],MITIGATING:["RESOLUTION_OVERDUE",policy.resolveSeconds]};
 const rule=rules[incident.status]; if(!rule) return null;
 const dueAt=start+rule[1]*1000;
 if(now<dueAt) return null;
 return {incidentId:incident.id,severity:incident.severity,stage:rule[0],dueAt:new Date(dueAt).toISOString(),idempotencyKey:"p210:"+incident.id+":"+rule[0]+":"+dueAt,summary:"Incident "+incident.id+" exceeded "+rule[0].toLowerCase().replaceAll("_"," ")+" SLA"};
}
export function requestBreakGlassGrant(input,actor,{now=Date.now()}={}) {
 requireActor(actor,"platform.evidence_audit.breakglass.request",{now});
 const actions=[...new Set(input.actions??[])];
 if(!actions.length||actions.length>10||actions.some(x=>!allowedActions.has(x))) throw new Error("BREAKGLASS_ACTION_SCOPE_INVALID");
 const scope=validateEmergencyScope({...input.scope,actions:input.scope?.actions??actions});
 if(actions.some(x=>!scope.actions.includes(x))) throw new Error("BREAKGLASS_SCOPE_ACTION_MISMATCH");
 const expiry=Date.parse(input.expiresAt??"");
 if(!Number.isFinite(expiry)||expiry<=now||expiry>now+MAX_BREAKGLASS_MS) throw new Error("BREAKGLASS_EXPIRY_INVALID");
 const reason=clean(input.reason,500); if(reason.length<20) throw new Error("BREAKGLASS_REASON_REQUIRED");
 return {tenantId:actor.tenantId,requestedBy:actor.actorId,scope,actions,reason,expiresAt:new Date(expiry).toISOString(),approvalsRequired:2,approvalCount:0,status:"PENDING_APPROVAL"};
}
export function approveBreakGlassGrant(grant,approvals,actor,{now=Date.now()}={}) {
 requireActor(actor,"platform.evidence_audit.breakglass.approve",{now});
 if(!grant||grant.tenantId!==actor.tenantId||grant.status!=="PENDING_APPROVAL") throw new Error("BREAKGLASS_NOT_PENDING");
 if(grant.requestedBy===actor.actorId||approvals.some(x=>x.approverId===actor.actorId)) throw new Error("BREAKGLASS_APPROVER_NOT_INDEPENDENT");
 if(Date.parse(grant.expiresAt)<=now) throw new Error("BREAKGLASS_EXPIRED");
 const count=approvals.length+1;
 return {...grant,approvalCount:count,status:count>=grant.approvalsRequired?"ACTIVE":"PENDING_APPROVAL"};
}
export function assertBreakGlassScope(grant,{tenantId,providerCode,action,now=Date.now()}={}) {
 if(!grant||grant.tenantId!==tenantId||grant.status!=="ACTIVE"||Date.parse(grant.expiresAt)<=now) throw new Error("BREAKGLASS_GRANT_INACTIVE");
 if(!grant.actions.includes(action)||!grant.scope.providerCodes.includes(providerCode)) throw new Error("BREAKGLASS_SCOPE_DENIED");
 return true;
}