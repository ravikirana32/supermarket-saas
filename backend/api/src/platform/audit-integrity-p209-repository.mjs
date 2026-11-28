import { randomUUID } from 'node:crypto';
import { assertCurrentCertification, validateProviderEndpoint, validateSecretReference, detectProviderOperationalIncidents } from '../../../../scripts/p209-provider-lifecycle-lib.mjs';

const n=x=>Math.max(1,Math.min(100,Number.isInteger(Number(x))?Number(x):25));
const clean=(x,m=500)=>String(x??'').trim().slice(0,m);

export function createAuditIntegrityP209Repository({db,queryTypes={}}={}) {
 if(!db?.transaction||!db?.query) throw new Error('AUDIT_P209_DATABASE_REQUIRED');
 const select=queryTypes.SELECT??'SELECT';
 const tx=(tenantId,fn)=>{
  if(!tenantId) throw new Error('AUDIT_TENANT_REQUIRED');
  return db.transaction(async t=>{
   await db.query("SELECT set_config('app.tenant_id',:tenantId,true)",{replacements:{tenantId},transaction:t});
   return fn(t);
  });
 };
 const query=(sql,replacements,t,type=true)=>db.query(sql,{replacements,transaction:t,...(type?{type:select}:{})});
 const replay=async(tenantId,commandId,t,table='evidence_audit_provider_lifecycle_events')=>{
  const r=await query('SELECT event_type AS "eventType",details FROM identity.'+table+' WHERE tenant_id=:tenantId AND command_id=:commandId',{tenantId,commandId},t);
  return r[0]??null;
 };
 const provider=async(tenantId,code,t,lock=false)=>{
  const r=await query('SELECT * FROM identity.evidence_audit_provider_registry WHERE tenant_id=:tenantId AND provider_code=:code'+(lock?' FOR UPDATE':''),{tenantId,code},t);
  return r[0]??null;
 };
 const certificate=async(tenantId,code,id,t)=>{
  const r=await query("SELECT id,tenant_id AS \"tenantId\",provider_code AS \"providerCode\",status,completed_at AS \"completedAt\" FROM identity.evidence_audit_provider_certifications WHERE tenant_id=:tenantId AND provider_code=:code AND id=:id AND status='CERTIFIED' AND completed_at>=now()-interval '30 days' FOR SHARE",{tenantId,code,id},t);
  const c=r[0]??null; assertCurrentCertification(c,{tenantId,providerCode:code,now:Date.now()}); return c;
 };
 const lifeEvent=(tenantId,providerId,commandId,eventType,actorId,reason,details,t)=>query(
  'INSERT INTO identity.evidence_audit_provider_lifecycle_events(tenant_id,provider_id,command_id,event_type,actor_id,reason,details) VALUES(:tenantId,:providerId,:commandId,:eventType,:actorId,:reason,CAST(:details AS jsonb))',
  {tenantId,providerId,commandId,eventType,actorId,reason,details:JSON.stringify(details??{})},t,false);
 const incidentEvent=(tenantId,incidentId,commandId,eventType,actorId,reason,details,t)=>query(
  'INSERT INTO identity.evidence_audit_provider_incident_events(tenant_id,incident_id,command_id,event_type,actor_id,reason,details) VALUES(:tenantId,:incidentId,:commandId,:eventType,:actorId,:reason,CAST(:details AS jsonb))',
  {tenantId,incidentId,commandId,eventType,actorId,reason,details:JSON.stringify(details??{})},t,false);
 const eventReplay=async(tenantId,commandId,t,table='evidence_audit_provider_lifecycle_events')=>{
  const r=await replay(tenantId,commandId,t,table); return r?{...(r.details??{}),replayed:true}:null;
 };
 return Object.freeze({
  async listProviders({tenantId,limit=25}={}) {
   return tx(tenantId,t=>query('SELECT p.provider_code AS "providerCode",p.display_name AS "displayName",p.endpoint_origin AS "endpointOrigin",p.status,p.revision,p.approved_at AS "approvedAt",p.revoked_at AS "revokedAt",c.credential_version AS "activeCredentialVersion",p.credentials_rotated_at AS "credentialsRotatedAt",cert.completed_at AS "certifiedAt" FROM identity.evidence_audit_provider_registry p LEFT JOIN identity.evidence_audit_provider_credentials c ON c.tenant_id=p.tenant_id AND c.provider_id=p.id AND c.id=p.active_credential_id JOIN identity.evidence_audit_provider_certifications cert ON cert.id=p.certification_id WHERE p.tenant_id=:tenantId ORDER BY p.updated_at DESC LIMIT :limit',{tenantId,limit:n(limit)},t));
  },
  async registerProvider(x={}) {
   const origin=validateProviderEndpoint(x.endpointOrigin); validateSecretReference(x.secretReference);
   return tx(x.tenantId,async t=>{
    const old=await eventReplay(x.tenantId,x.commandId,t); if(old) return old;
    const cert=await certificate(x.tenantId,x.providerCode,x.certificationId,t);
    const pid=randomUUID(),cid=randomUUID();
    await query("INSERT INTO identity.evidence_audit_provider_registry(id,tenant_id,provider_code,display_name,endpoint_origin,certification_id,status,requested_by) VALUES(:pid,:tenantId,:code,:name,:origin,:certId,'PENDING_REVIEW',:actor)",{pid,tenantId:x.tenantId,code:x.providerCode,name:clean(x.displayName,120),origin,certId:cert.id,actor:x.actorId},t,false);
    await query("INSERT INTO identity.evidence_audit_provider_credentials(id,tenant_id,provider_id,credential_version,secret_reference,status,requested_by) VALUES(:cid,:tenantId,:pid,1,:ref,'PENDING',:actor)",{cid,tenantId:x.tenantId,pid,ref:x.secretReference,actor:x.actorId},t,false);
    await query('UPDATE identity.evidence_audit_provider_registry SET pending_credential_id=:cid,revision=revision+1,updated_at=now() WHERE tenant_id=:tenantId AND id=:pid',{cid,tenantId:x.tenantId,pid},t,false);
    const out={providerId:pid,providerCode:x.providerCode,status:'PENDING_REVIEW',revision:2};
    await lifeEvent(x.tenantId,pid,x.commandId,'REGISTRATION_REQUESTED',x.actorId,clean(x.reason),{certificationId:cert.id,credentialVersion:1},t);
    return out;
   });
  },
  async approveProvider(x={}) {
   return tx(x.tenantId,async t=>{
    const old=await eventReplay(x.tenantId,x.commandId,t); if(old) return old;
    const p=await provider(x.tenantId,x.providerCode,t,true);
    if(!p) throw Object.assign(new Error('PROVIDER_NOT_FOUND'),{statusCode:404});
    if(p.status!=='PENDING_REVIEW'||Number(p.revision)!==Number(x.expectedRevision)) throw Object.assign(new Error('PROVIDER_REVISION_CONFLICT'),{statusCode:409});
    if(p.requested_by===x.actorId) throw Object.assign(new Error('PROVIDER_SEPARATION_OF_DUTIES_REQUIRED'),{statusCode:403});
    const cert=await certificate(x.tenantId,x.providerCode,p.certification_id,t);
    const cr=await query("SELECT * FROM identity.evidence_audit_provider_credentials WHERE tenant_id=:tenantId AND provider_id=:pid AND id=:cid AND status='PENDING' FOR UPDATE",{tenantId:x.tenantId,pid:p.id,cid:p.pending_credential_id},t);
    if(!cr[0]||cr[0].requested_by===x.actorId) throw Object.assign(new Error('PROVIDER_CREDENTIAL_APPROVAL_INVALID'),{statusCode:409});
    await query("UPDATE identity.evidence_audit_provider_credentials SET status='ACTIVE',activated_by=:actor,activated_at=now() WHERE tenant_id=:tenantId AND id=:cid",{tenantId:x.tenantId,cid:cr[0].id,actor:x.actorId},t,false);
    await query("UPDATE identity.evidence_audit_provider_registry SET status='ACTIVE',active_credential_id=:cid,pending_credential_id=NULL,approved_by=:actor,approved_at=now(),revision=revision+1,updated_at=now() WHERE tenant_id=:tenantId AND id=:pid AND revision=:rev",{tenantId:x.tenantId,cid:cr[0].id,actor:x.actorId,pid:p.id,rev:x.expectedRevision},t,false);
    const out={providerCode:x.providerCode,status:'ACTIVE',revision:Number(p.revision)+1,certificateId:cert.id};
    await lifeEvent(x.tenantId,p.id,x.commandId,'REGISTRATION_APPROVED',x.actorId,clean(x.reason),{credentialVersion:cr[0].credential_version},t);
    return out;
   });
  },
  async requestRotation(x={}) {
   validateSecretReference(x.secretReference);
   return tx(x.tenantId,async t=>{
    const old=await eventReplay(x.tenantId,x.commandId,t); if(old) return old;
    const p=await provider(x.tenantId,x.providerCode,t,true);
    if(!p||p.status!=='ACTIVE'||p.pending_credential_id||Number(p.revision)!==Number(x.expectedRevision)) throw Object.assign(new Error('PROVIDER_REVISION_CONFLICT'),{statusCode:409});
    await certificate(x.tenantId,x.providerCode,p.certification_id,t);
    const v=await query('SELECT COALESCE(max(credential_version),0)::int AS version FROM identity.evidence_audit_provider_credentials WHERE tenant_id=:tenantId AND provider_id=:pid',{tenantId:x.tenantId,pid:p.id},t);
    const cid=randomUUID(),version=Number(v[0]?.version??0)+1;
    await query("INSERT INTO identity.evidence_audit_provider_credentials(id,tenant_id,provider_id,credential_version,secret_reference,status,requested_by) VALUES(:cid,:tenantId,:pid,:version,:ref,'PENDING',:actor)",{cid,tenantId:x.tenantId,pid:p.id,version,ref:x.secretReference,actor:x.actorId},t,false);
    await query('UPDATE identity.evidence_audit_provider_registry SET pending_credential_id=:cid,revision=revision+1,updated_at=now() WHERE tenant_id=:tenantId AND id=:pid',{cid,tenantId:x.tenantId,pid:p.id},t,false);
    const out={providerCode:x.providerCode,credentialId:cid,credentialVersion:version,status:'PENDING',revision:Number(p.revision)+1};
    await lifeEvent(x.tenantId,p.id,x.commandId,'CREDENTIAL_ROTATION_REQUESTED',x.actorId,clean(x.reason),{credentialVersion:version},t);
    return out;
   });
  },
  async activateRotation(x={}) {
   return tx(x.tenantId,async t=>{
    const old=await eventReplay(x.tenantId,x.commandId,t); if(old) return old;
    const p=await provider(x.tenantId,x.providerCode,t,true);
    if(!p||p.status!=='ACTIVE'||!p.pending_credential_id||Number(p.revision)!==Number(x.expectedRevision)) throw Object.assign(new Error('PROVIDER_REVISION_CONFLICT'),{statusCode:409});
    await certificate(x.tenantId,x.providerCode,p.certification_id,t);
    const rows=await query("SELECT * FROM identity.evidence_audit_provider_credentials WHERE tenant_id=:tenantId AND provider_id=:pid AND id=:cid AND status='PENDING' FOR UPDATE",{tenantId:x.tenantId,pid:p.id,cid:p.pending_credential_id},t);
    if(!rows[0]||rows[0].requested_by===x.actorId) throw Object.assign(new Error('PROVIDER_ROTATION_SEPARATION_REQUIRED'),{statusCode:403});
    if(p.active_credential_id) await query("UPDATE identity.evidence_audit_provider_credentials SET status='RETIRED',retired_at=now() WHERE tenant_id=:tenantId AND id=:cid",{tenantId:x.tenantId,cid:p.active_credential_id},t,false);
    await query("UPDATE identity.evidence_audit_provider_credentials SET status='ACTIVE',activated_by=:actor,activated_at=now() WHERE tenant_id=:tenantId AND id=:cid",{tenantId:x.tenantId,cid:rows[0].id,actor:x.actorId},t,false);
    await query('UPDATE identity.evidence_audit_provider_registry SET active_credential_id=:cid,pending_credential_id=NULL,credentials_rotated_at=now(),revision=revision+1,updated_at=now() WHERE tenant_id=:tenantId AND id=:pid',{tenantId:x.tenantId,cid:rows[0].id,pid:p.id},t,false);
    const out={providerCode:x.providerCode,status:'ACTIVE',credentialVersion:rows[0].credential_version,revision:Number(p.revision)+1};
    await lifeEvent(x.tenantId,p.id,x.commandId,'CREDENTIAL_ROTATION_ACTIVATED',x.actorId,clean(x.reason),{credentialVersion:rows[0].credential_version},t);
    return out;
   });
  },
  async revokeProvider(x={}) {
   return tx(x.tenantId,async t=>{
    const old=await eventReplay(x.tenantId,x.commandId,t); if(old) return old;
    const p=await provider(x.tenantId,x.providerCode,t,true);
    if(!p||!['ACTIVE','PENDING_REVIEW','SUSPENDED'].includes(p.status)||Number(p.revision)!==Number(x.expectedRevision)) throw Object.assign(new Error('PROVIDER_REVISION_CONFLICT'),{statusCode:409});
    await query("UPDATE identity.evidence_audit_provider_credentials SET status='REVOKED' WHERE tenant_id=:tenantId AND provider_id=:pid AND status IN ('ACTIVE','PENDING')",{tenantId:x.tenantId,pid:p.id},t,false);
    await query("UPDATE identity.evidence_audit_provider_registry SET status='REVOKED',active_credential_id=NULL,pending_credential_id=NULL,revoked_by=:actor,revoked_at=now(),revocation_reason=:reason,revision=revision+1,updated_at=now() WHERE tenant_id=:tenantId AND id=:pid",{tenantId:x.tenantId,pid:p.id,actor:x.actorId,reason:clean(x.reason)},t,false);
    const out={providerCode:x.providerCode,status:'REVOKED',revision:Number(p.revision)+1};
    await lifeEvent(x.tenantId,p.id,x.commandId,'PROVIDER_REVOKED',x.actorId,clean(x.reason),{previousStatus:p.status},t);
    return out;
   });
  },
  async listIncidents({tenantId,limit=25,status=null}={}) {
   return tx(tenantId,t=>query('SELECT id,source,signal_code AS "signalCode",severity,source_reference AS "sourceReference",summary,status,occurrence_count AS "occurrenceCount",first_seen_at AS "firstSeenAt",last_seen_at AS "lastSeenAt",revision,last_reason AS "lastReason" FROM identity.evidence_audit_provider_incidents WHERE tenant_id=:tenantId AND (:status IS NULL OR status=:status) ORDER BY CASE severity WHEN \'CRITICAL\' THEN 0 WHEN \'HIGH\' THEN 1 WHEN \'MEDIUM\' THEN 2 ELSE 3 END,last_seen_at DESC LIMIT :limit',{tenantId,status,limit:n(limit)},t));
  },
  async reportIncident(x={}) {
   return tx(x.tenantId,async t=>{
    const old=await eventReplay(x.tenantId,x.commandId,t,'evidence_audit_provider_incident_events'); if(old) return old;
    const rows=await query('INSERT INTO identity.evidence_audit_provider_incidents(tenant_id,idempotency_key,source,signal_code,severity,source_reference,summary) VALUES(:tenantId,:key,:source,:signal,:severity,:ref,:summary) ON CONFLICT(tenant_id,idempotency_key) DO UPDATE SET occurrence_count=identity.evidence_audit_provider_incidents.occurrence_count+1,last_seen_at=now(),updated_at=now(),revision=identity.evidence_audit_provider_incidents.revision+1 WHERE identity.evidence_audit_provider_incidents.status IN (\'OPEN\',\'ACKNOWLEDGED\',\'MITIGATING\') RETURNING id,status,revision,occurrence_count AS "occurrenceCount"',{tenantId:x.tenantId,key:clean(x.idempotencyKey,240),source:x.source,signal:x.signalCode,severity:x.severity,ref:clean(x.sourceReference,180)||null,summary:clean(x.summary)},t);
    if(!rows[0]) throw Object.assign(new Error('INCIDENT_ALREADY_CLOSED'),{statusCode:409});
    await incidentEvent(x.tenantId,rows[0].id,x.commandId,'SIGNAL_OBSERVED',x.actorId??null,clean(x.reason||'Automated operational signal observed'),{signalCode:x.signalCode,severity:x.severity},t);
    return rows[0];
   });
  },
  async transitionIncident(x={}) {
   return tx(x.tenantId,async t=>{
    const old=await eventReplay(x.tenantId,x.commandId,t,'evidence_audit_provider_incident_events'); if(old) return old;
    const rows=await query('SELECT id,status,revision FROM identity.evidence_audit_provider_incidents WHERE tenant_id=:tenantId AND id=:id FOR UPDATE',{tenantId:x.tenantId,id:x.incidentId},t);
    const i=rows[0]; if(!i) throw Object.assign(new Error('INCIDENT_NOT_FOUND'),{statusCode:404});
    if(Number(i.revision)!==Number(x.expectedRevision)) throw Object.assign(new Error('INCIDENT_REVISION_CONFLICT'),{statusCode:409});
    const allowed={OPEN:['ACKNOWLEDGED'],ACKNOWLEDGED:['MITIGATING','RESOLVED'],MITIGATING:['RESOLVED'],RESOLVED:['CLOSED']};
    if(!allowed[i.status]?.includes(x.nextStatus)) throw Object.assign(new Error('INCIDENT_TRANSITION_NOT_ALLOWED'),{statusCode:409});
    const out=await query('UPDATE identity.evidence_audit_provider_incidents SET status=:next,revision=revision+1,last_reason=:reason,updated_at=now() WHERE tenant_id=:tenantId AND id=:id AND revision=:rev RETURNING id,status,revision',{tenantId:x.tenantId,id:x.incidentId,next:x.nextStatus,reason:clean(x.reason),rev:x.expectedRevision},t);
    if(!out[0]) throw Object.assign(new Error('INCIDENT_REVISION_CONFLICT'),{statusCode:409});
    await incidentEvent(x.tenantId,x.incidentId,x.commandId,x.nextStatus,x.actorId,clean(x.reason),{previousStatus:i.status},t);
    return out[0];
   });
  },
  async evaluateOperationalSignals({tenantId,actorId}={}) {
   const snap=await tx(tenantId,async t=>{
    const heartbeats=await query('SELECT tenant_id AS "tenantId",worker_id AS "workerId",heartbeat_at AS "heartbeatAt",state FROM identity.evidence_audit_worker_heartbeats WHERE tenant_id=:tenantId ORDER BY heartbeat_at DESC LIMIT 100',{tenantId},t);
    const deadLetters=await query("SELECT tenant_id AS \"tenantId\",status FROM identity.evidence_audit_delivery_outbox WHERE tenant_id=:tenantId AND status='dead_letter' ORDER BY created_at DESC LIMIT 1000",{tenantId},t);
    const integrityRuns=await query('SELECT tenant_id AS "tenantId",id,status FROM identity.evidence_audit_integrity_runs WHERE tenant_id=:tenantId ORDER BY started_at DESC LIMIT 50',{tenantId},t);
    return {heartbeats,deadLetters,integrityRuns};
   });
   const incidents=detectProviderOperationalIncidents(snap);
   const out=[];
   for(const i of incidents) out.push(await this.reportIncident({tenantId,actorId,idempotencyKey:i.idempotencyKey,commandId:randomUUID(),...i,reason:'Automated operational health signal observed'}));
   return out;
  }
 });
}
