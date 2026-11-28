import { randomUUID } from "node:crypto";
import { requestEmergencyControl, approveEmergencyControl, validateSlaPolicy, evaluateIncidentSla, requestBreakGlassGrant, approveBreakGlassGrant, assertBreakGlassScope } from "../../../../scripts/p210-emergency-governance-lib.mjs";
const clean=(v,m=500)=>String(v??"").trim().slice(0,m);
export function createAuditIntegrityP210Repository({db,queryTypes={}}={}) {
 if(!db?.transaction||!db?.query) throw new Error("AUDIT_P210_DATABASE_REQUIRED");
 const select=queryTypes.SELECT??"SELECT";
 const tx=(tenantId,fn)=>{if(!tenantId)throw new Error("AUDIT_TENANT_REQUIRED");return db.transaction(async t=>{await db.query("SELECT set_config('app.tenant_id',:tenantId,true)",{replacements:{tenantId},transaction:t});return fn(t);});};
 const q=(sql,replacements,t,isSelect=true)=>db.query(sql,{replacements,transaction:t,...(isSelect?{type:select}:{})});
 const event=(tenantId,controlId,eventType,actorId,reason,details,t)=>q("INSERT INTO identity.evidence_audit_p210_emergency_events(tenant_id,control_id,event_type,actor_id,reason,details) VALUES(:tenantId,:id,:eventType,:actor,:reason,CAST(:details AS jsonb))",{tenantId,id:controlId,eventType,actor:actorId,reason:clean(reason),details:JSON.stringify(details??{})},t,false);
 return Object.freeze({
  async requestEmergencyControl(x={}) {
   const request=requestEmergencyControl(x,x.actor,{now:x.now??Date.now()});
   return tx(x.tenantId,async t=>{
    const ps=await q("SELECT id,status FROM identity.evidence_audit_provider_registry WHERE tenant_id=:tenantId AND provider_code=:code FOR UPDATE",{tenantId:x.tenantId,code:x.providerCode},t);
    if(!ps[0]||ps[0].status!=="ACTIVE")throw Object.assign(new Error("PROVIDER_NOT_ACTIVE"),{statusCode:409});
    if(request.operation==="REENABLE"){
     const target=await q("SELECT id,provider_id,status FROM identity.evidence_audit_p210_emergency_controls WHERE tenant_id=:tenantId AND id=:id AND operation='DISABLE' AND expires_at>now() FOR UPDATE",{tenantId:x.tenantId,id:request.targetControlId},t);
     if(!target[0]||target[0].provider_id!==ps[0].id||target[0].status!=="ACTIVE")throw Object.assign(new Error("ACTIVE_EMERGENCY_CONTROL_NOT_FOUND"),{statusCode:409});
    } else {
     const active=await q("SELECT id FROM identity.evidence_audit_p210_emergency_controls WHERE tenant_id=:tenantId AND provider_id=:providerId AND operation='DISABLE' AND status='ACTIVE' AND expires_at>now()",{tenantId:x.tenantId,providerId:ps[0].id},t);
     if(active.length)throw Object.assign(new Error("PROVIDER_ALREADY_EMERGENCY_DISABLED"),{statusCode:409});
    }
    const id=randomUUID();
    await q("INSERT INTO identity.evidence_audit_p210_emergency_controls(id,tenant_id,provider_id,provider_code,operation,target_control_id,scope,reason,expires_at,requested_by,command_id) VALUES(:id,:tenantId,:providerId,:code,:operation,:target,CAST(:scope AS jsonb),:reason,:expiresAt,:actor,:commandId)",{id,tenantId:x.tenantId,providerId:ps[0].id,code:x.providerCode,operation:request.operation,target:request.targetControlId,scope:JSON.stringify(request.scope),reason:request.reason,expiresAt:request.expiresAt,actor:x.actor.actorId,commandId:x.commandId??randomUUID()},t,false);
    await event(x.tenantId,id,"REQUESTED",x.actor.actorId,request.reason,{operation:request.operation,targetControlId:request.targetControlId},t);
    return {id,providerCode:x.providerCode,operation:request.operation,status:"PENDING_APPROVAL",expiresAt:request.expiresAt};
   });
  },
  async approveEmergencyControl(x={}) {
   return tx(x.tenantId,async t=>{
    const rows=await q("SELECT * FROM identity.evidence_audit_p210_emergency_controls WHERE tenant_id=:tenantId AND id=:id FOR UPDATE",{tenantId:x.tenantId,id:x.controlId},t);
    const c=rows[0]; if(!c)throw Object.assign(new Error("EMERGENCY_REQUEST_NOT_FOUND"),{statusCode:404});
    const approved=approveEmergencyControl({tenantId:c.tenant_id,requestedBy:c.requested_by,operation:c.operation,status:c.status,expiresAt:c.expires_at,revision:c.revision},x.actor,{now:x.now??Date.now()});
    if(c.operation==="REENABLE"){
     const target=await q("UPDATE identity.evidence_audit_p210_emergency_controls SET status='RELEASED',revision=revision+1,updated_at=now() WHERE tenant_id=:tenantId AND id=:id AND status='ACTIVE' AND expires_at>now() RETURNING id",{tenantId:x.tenantId,id:c.target_control_id},t);
     if(!target[0])throw Object.assign(new Error("EMERGENCY_TARGET_NOT_ACTIVE"),{statusCode:409});
    }
    await q("UPDATE identity.evidence_audit_p210_emergency_controls SET status=:status,approved_by=:actor,approved_at=now(),revision=revision+1,updated_at=now() WHERE tenant_id=:tenantId AND id=:id AND revision=:rev",{tenantId:x.tenantId,id:c.id,status:approved.status,actor:x.actor.actorId,rev:c.revision},t,false);
    await event(x.tenantId,c.id,c.operation==="DISABLE"?"DISABLE_APPROVED":"REENABLE_APPROVED",x.actor.actorId,x.reason,{targetControlId:c.target_control_id},t);
    if(c.target_control_id)await event(x.tenantId,c.target_control_id,"CONTROL_RELEASED",x.actor.actorId,x.reason,{releaseRequestId:c.id},t);
    return {id:c.id,providerCode:c.provider_code,status:approved.status,revision:Number(c.revision)+1};
   });
  },
  async providerEmergencyState({tenantId,providerCode}={}) {
   return tx(tenantId,async t=>{
    const r=await q("SELECT p.provider_code AS \\"providerCode\\",p.status AS \\"providerStatus\\",c.id AS \\"controlId\\",c.scope,c.expires_at AS \\"expiresAt\\",CASE WHEN p.status<>'ACTIVE' THEN 'BLOCKED' WHEN c.id IS NOT NULL THEN 'EMERGENCY_DISABLED' ELSE 'ENABLED' END AS \\"effectiveState\\" FROM identity.evidence_audit_provider_registry p LEFT JOIN identity.evidence_audit_p210_emergency_controls c ON c.tenant_id=p.tenant_id AND c.provider_id=p.id AND c.operation='DISABLE' AND c.status='ACTIVE' AND c.expires_at>now() WHERE p.tenant_id=:tenantId AND p.provider_code=:providerCode",{tenantId,providerCode},t);
    return r[0]??null;
   });
  },
  async saveSlaPolicy(x={}) {
   const p=validateSlaPolicy(x);
   return tx(x.tenantId,async t=>{
    await q("INSERT INTO identity.evidence_audit_p210_incident_sla_policies(tenant_id,severity,acknowledge_seconds,mitigate_seconds,resolve_seconds,enabled,updated_by) VALUES(:tenantId,:severity,:ack,:mitigate,:resolve,:enabled,:actor) ON CONFLICT(tenant_id,severity) DO UPDATE SET acknowledge_seconds=EXCLUDED.acknowledge_seconds,mitigate_seconds=EXCLUDED.mitigate_seconds,resolve_seconds=EXCLUDED.resolve_seconds,enabled=EXCLUDED.enabled,updated_by=EXCLUDED.updated_by,revision=identity.evidence_audit_p210_incident_sla_policies.revision+1,updated_at=now()",{tenantId:x.tenantId,severity:p.severity,ack:p.acknowledgeSeconds,mitigate:p.mitigateSeconds,resolve:p.resolveSeconds,enabled:p.enabled,actor:x.actor.actorId},t,false);
    return p;
   });
  },
  async evaluateIncidentSla({tenantId,now=Date.now()}={}) {
   return tx(tenantId,async t=>{
    const policies=await q("SELECT severity,acknowledge_seconds AS \\"acknowledgeSeconds\\",mitigate_seconds AS \\"mitigateSeconds\\",resolve_seconds AS \\"resolveSeconds\\",enabled FROM identity.evidence_audit_p210_incident_sla_policies WHERE tenant_id=:tenantId",{tenantId},t);
    const incidents=await q("SELECT id,status,severity,first_seen_at AS \\"firstSeenAt\\",updated_at AS \\"updatedAt\\" FROM identity.evidence_audit_provider_incidents WHERE tenant_id=:tenantId AND status IN ('OPEN','ACKNOWLEDGED','MITIGATING')",{tenantId},t);
    const bySeverity=new Map(policies.map(p=>[p.severity,p])); const queued=[];
    for(const i of incidents){
     const policy=bySeverity.get(i.severity); if(!policy)continue;
     const due=evaluateIncidentSla(i,policy,{now}); if(!due)continue;
     const id=randomUUID();
     const rows=await q("INSERT INTO identity.evidence_audit_p210_escalation_outbox(id,tenant_id,incident_id,stage,idempotency_key,payload) VALUES(:id,:tenantId,:incidentId,:stage,:key,CAST(:payload AS jsonb)) ON CONFLICT(tenant_id,idempotency_key) DO NOTHING RETURNING id,status",{id,tenantId,incidentId:i.id,stage:due.stage,key:due.idempotencyKey,payload:JSON.stringify({incidentId:i.id,severity:i.severity,stage:due.stage,dueAt:due.dueAt,summary:due.summary,recipientGroup:"ON_CALL"})},t);
     if(rows[0])queued.push(rows[0]);
    }
    return {evaluated:incidents.length,queued};
   });
  },
  async listEscalations({tenantId,limit=50,status="PENDING"}={}) {
   return tx(tenantId,t=>q("SELECT id,incident_id AS \\"incidentId\\",stage,idempotency_key AS \\"idempotencyKey\\",payload,status,attempts,delivery_receipt AS \\"deliveryReceipt\\",created_at AS \\"createdAt\\",delivered_at AS \\"deliveredAt\\" FROM identity.evidence_audit_p210_escalation_outbox WHERE tenant_id=:tenantId AND (:status IS NULL OR status=:status) ORDER BY created_at LIMIT :limit",{tenantId,status,limit:Math.max(1,Math.min(100,Number(limit)||50))},t));
  },
  async recordEscalationReceipt(x={}) {
   return tx(x.tenantId,async t=>{
    const r=await q("UPDATE identity.evidence_audit_p210_escalation_outbox SET status=:status,attempts=attempts+1,delivery_receipt=:receipt,delivered_at=CASE WHEN :status='DELIVERED' THEN now() ELSE delivered_at END,last_error_code=:error,updated_at=now() WHERE tenant_id=:tenantId AND id=:id AND status IN ('PENDING','FAILED') RETURNING id,status,attempts,delivered_at AS \\"deliveredAt\\"",{tenantId:x.tenantId,id:x.outboxId,status:x.delivered?"DELIVERED":"FAILED",receipt:clean(x.receipt,240),error:x.delivered?null:clean(x.errorCode,100)},t,false);
    if(!r[0])throw Object.assign(new Error("ESCALATION_RECEIPT_CONFLICT"),{statusCode:409});
    return r[0];
   });
  },
  async createBreakGlassGrant(x={}) {
   const grant=requestBreakGlassGrant(x,x.actor,{now:x.now??Date.now()});
   return tx(x.tenantId,async t=>{
    const id=randomUUID();
    await q("INSERT INTO identity.evidence_audit_p210_breakglass_grants(id,tenant_id,requested_by,scope,actions,reason,expires_at,status) VALUES(:id,:tenantId,:actor,CAST(:scope AS jsonb),:actions,:reason,:expiry,'PENDING_APPROVAL')",{id,tenantId:x.tenantId,actor:x.actor.actorId,scope:JSON.stringify(grant.scope),actions:grant.actions,reason:grant.reason,expiry:grant.expiresAt},t,false);
    await q("INSERT INTO identity.evidence_audit_p210_breakglass_events(tenant_id,grant_id,event_type,actor_id,reason,details) VALUES(:tenantId,:id,'REQUESTED',:actor,:reason,'{}'::jsonb)",{tenantId:x.tenantId,id,actor:x.actor.actorId,reason:grant.reason},t,false);
    return {id,status:"PENDING_APPROVAL",approvalsRequired:2,expiresAt:grant.expiresAt,actions:grant.actions,scope:grant.scope};
   });
  },
  async approveBreakGlassGrant(x={}) {
   return tx(x.tenantId,async t=>{
    const rows=await q("SELECT * FROM identity.evidence_audit_p210_breakglass_grants WHERE tenant_id=:tenantId AND id=:id FOR UPDATE",{tenantId:x.tenantId,id:x.grantId},t);
    const g=rows[0];if(!g)throw Object.assign(new Error("BREAKGLASS_NOT_FOUND"),{statusCode:404});
    const approvals=await q("SELECT approver_id AS \\"approverId\\" FROM identity.evidence_audit_p210_breakglass_approvals WHERE tenant_id=:tenantId AND grant_id=:id",{tenantId:x.tenantId,id:g.id},t);
    const grant=approveBreakGlassGrant({tenantId:g.tenant_id,requestedBy:g.requested_by,status:g.status,expiresAt:g.expires_at,approvalsRequired:2},approvals,x.actor,{now:x.now??Date.now()});
    await q("INSERT INTO identity.evidence_audit_p210_breakglass_approvals(tenant_id,grant_id,approver_id,reason) VALUES(:tenantId,:id,:actor,:reason)",{tenantId:x.tenantId,id:g.id,actor:x.actor.actorId,reason:clean(x.reason)},t,false);
    await q("UPDATE identity.evidence_audit_p210_breakglass_grants SET status=:status,revision=revision+1,updated_at=now() WHERE tenant_id=:tenantId AND id=:id",{tenantId:x.tenantId,id:g.id,status:grant.status},t,false);
    await q("INSERT INTO identity.evidence_audit_p210_breakglass_events(tenant_id,grant_id,event_type,actor_id,reason,details) VALUES(:tenantId,:id,'APPROVED',:actor,:reason,CAST(:details AS jsonb))",{tenantId:x.tenantId,id:g.id,actor:x.actor.actorId,reason:clean(x.reason),details:JSON.stringify({approvalCount:grant.approvalCount,status:grant.status})},t,false);
    return {id:g.id,status:grant.status,approvalCount:grant.approvalCount,approvalsRequired:2};
   });
  },
  async assertBreakGlassGrant(x={}) {
   return tx(x.tenantId,async t=>{
    const rows=await q("SELECT * FROM identity.evidence_audit_p210_breakglass_grants WHERE tenant_id=:tenantId AND id=:id FOR UPDATE",{tenantId:x.tenantId,id:x.grantId},t);
    const g=rows[0];if(!g)throw Object.assign(new Error("BREAKGLASS_NOT_FOUND"),{statusCode:404});
    assertBreakGlassScope({tenantId:g.tenant_id,status:g.status,expiresAt:g.expires_at,actions:g.actions,scope:g.scope},{tenantId:x.tenantId,providerCode:x.providerCode,action:x.action,now:x.now??Date.now()});
    await q("INSERT INTO identity.evidence_audit_p210_breakglass_events(tenant_id,grant_id,event_type,actor_id,reason,details) VALUES(:tenantId,:id,'ACCESS_ASSERTED',:actor,:reason,CAST(:details AS jsonb))",{tenantId:x.tenantId,id:g.id,actor:x.actor.actorId,reason:clean(x.reason),details:JSON.stringify({providerCode:x.providerCode,action:x.action})},t,false);
    return {authorized:true,grantId:g.id,expiresAt:g.expires_at,action:x.action,providerCode:x.providerCode};
   });
  }
 });
}