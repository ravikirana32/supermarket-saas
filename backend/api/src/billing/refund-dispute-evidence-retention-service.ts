import {QueryTypes} from "sequelize";
import {sequelize} from "../db/index.js";
import {withTenantTransaction} from "../tenancy/context.js";
import {deleteStoredEvidenceObject} from "./refund-dispute-evidence-storage.js";
const fail=(code:string,statusCode=409)=>Object.assign(new Error(code),{statusCode});
export async function getRefundDisputeEvidenceRetention(tenantId:string){
 return withTenantTransaction(tenantId,async tx=>{
  const policy=await sequelize.query<any>('SELECT retention_days AS "retentionDays",updated_at AS "updatedAt" FROM billing.refund_dispute_evidence_retention_policies WHERE tenant_id=:tenantId',{replacements:{tenantId},type:QueryTypes.SELECT,transaction:tx});
  const summary=await sequelize.query<any>("SELECT count(*)::int AS total,count(*) FILTER(WHERE r.status='retained')::int AS retained,count(*) FILTER(WHERE r.status='delete_pending')::int AS delete_pending,count(*) FILTER(WHERE r.status='delete_failed')::int AS delete_failed,count(*) FILTER(WHERE r.status='deleted')::int AS deleted,count(*) FILTER(WHERE h.id IS NOT NULL)::int AS legal_hold_count FROM billing.refund_dispute_evidence_retention r LEFT JOIN billing.refund_dispute_evidence_legal_holds h ON h.tenant_id=r.tenant_id AND h.dispute_id=r.dispute_id AND h.released_at IS NULL WHERE r.tenant_id=:tenantId",{replacements:{tenantId},type:QueryTypes.SELECT,transaction:tx});
  const items=await sequelize.query<any>('SELECT r.id,r.dispute_id AS "disputeId",r.evidence_file_id AS "evidenceFileId",f.file_name AS "fileName",f.sha256,r.retention_until AS "retentionUntil",r.status,r.attempts,r.last_error AS "lastError",d.provider_code AS "providerCode",d.provider_dispute_id AS "providerDisputeId",d.status AS "disputeStatus",(h.id IS NOT NULL) AS "legalHold" FROM billing.refund_dispute_evidence_retention r JOIN billing.refund_dispute_evidence_files f ON f.id=r.evidence_file_id AND f.tenant_id=r.tenant_id JOIN billing.refund_disputes d ON d.id=r.dispute_id AND d.tenant_id=r.tenant_id LEFT JOIN billing.refund_dispute_evidence_legal_holds h ON h.tenant_id=r.tenant_id AND h.dispute_id=r.dispute_id AND h.released_at IS NULL WHERE r.tenant_id=:tenantId ORDER BY r.retention_until NULLS LAST,r.updated_at DESC LIMIT 200',{replacements:{tenantId},type:QueryTypes.SELECT,transaction:tx});
  return {policy:policy[0]??null,summary:summary[0],items};
 });
}
export async function updateRefundDisputeEvidenceRetentionPolicy(tenantId:string,actorId:string,input:{retentionDays:number;note:string}){
 if(input.note.trim().length<8)fail("EVIDENCE_RETENTION_POLICY_NOTE_REQUIRED",400);
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>('INSERT INTO billing.refund_dispute_evidence_retention_policies(tenant_id,retention_days,updated_by) VALUES(:tenantId,:days,:actor) ON CONFLICT(tenant_id) DO UPDATE SET retention_days=EXCLUDED.retention_days,updated_by=EXCLUDED.updated_by,updated_at=now() RETURNING retention_days AS "retentionDays",updated_at AS "updatedAt"',{replacements:{tenantId,days:input.retentionDays,actor:actorId},type:QueryTypes.SELECT,transaction:tx});
  await sequelize.query("UPDATE billing.refund_dispute_evidence_retention r SET retention_until=f.created_at+make_interval(days=>CAST(:days AS integer)),updated_at=now() FROM billing.refund_dispute_evidence_files f WHERE r.tenant_id=:tenantId AND f.tenant_id=r.tenant_id AND f.id=r.evidence_file_id AND r.status IN ('retained','delete_failed')",{replacements:{tenantId,days:input.retentionDays},transaction:tx});
  await sequelize.query("INSERT INTO billing.refund_dispute_evidence_lifecycle_events(tenant_id,dispute_id,actor_id,event_type,note) SELECT :tenantId,d.id,:actor,'retention_policy_updated',:note FROM billing.refund_disputes d WHERE d.tenant_id=:tenantId",{replacements:{tenantId,actor:actorId,note:input.note.trim()},transaction:tx});
  return rows[0];
 });
}
export async function setRefundDisputeEvidenceLegalHold(tenantId:string,actorId:string,disputeId:string,input:{held:boolean;note:string}){
 if(input.note.trim().length<8)fail("EVIDENCE_LEGAL_HOLD_NOTE_REQUIRED",400);
 return withTenantTransaction(tenantId,async tx=>{
  const disputes=await sequelize.query<any>("SELECT id FROM billing.refund_disputes WHERE tenant_id=:tenantId AND id=:disputeId FOR UPDATE",{replacements:{tenantId,disputeId},type:QueryTypes.SELECT,transaction:tx});
  if(!disputes.length)fail("REFUND_DISPUTE_NOT_FOUND",404);
  if(input.held){
   const deleting=await sequelize.query<any>("SELECT id FROM billing.refund_dispute_evidence_retention WHERE tenant_id=:tenantId AND dispute_id=:disputeId AND status IN ('delete_pending','deleted') LIMIT 1",{replacements:{tenantId,disputeId},type:QueryTypes.SELECT,transaction:tx});
   if(deleting.length)fail("EVIDENCE_DELETION_ALREADY_STARTED");
   await sequelize.query("INSERT INTO billing.refund_dispute_evidence_legal_holds(tenant_id,dispute_id,reason,created_by) VALUES(:tenantId,:disputeId,:reason,:actor) ON CONFLICT(tenant_id,dispute_id) WHERE released_at IS NULL DO NOTHING",{replacements:{tenantId,disputeId,reason:input.note.trim(),actor:actorId},transaction:tx});
  }
  else await sequelize.query("UPDATE billing.refund_dispute_evidence_legal_holds SET released_at=now(),released_by=:actor,release_note=:note WHERE tenant_id=:tenantId AND dispute_id=:disputeId AND released_at IS NULL",{replacements:{tenantId,disputeId,actor:actorId,note:input.note.trim()},transaction:tx});
  await sequelize.query("INSERT INTO billing.refund_dispute_evidence_lifecycle_events(tenant_id,dispute_id,actor_id,event_type,note) VALUES(:tenantId,:disputeId,:actor,:event,:note)",{replacements:{tenantId,disputeId,actor:actorId,event:input.held?"legal_hold_placed":"legal_hold_released",note:input.note.trim()},transaction:tx});
  return {disputeId,held:input.held};
 });
}
export async function processRefundDisputeEvidenceRetention(tenantId:string,limit=25){
 const ids=await withTenantTransaction(tenantId,tx=>sequelize.query<any>("SELECT r.id FROM billing.refund_dispute_evidence_retention r JOIN billing.refund_disputes d ON d.id=r.dispute_id AND d.tenant_id=r.tenant_id WHERE r.tenant_id=:tenantId AND ((r.status IN ('retained','delete_failed') AND r.retention_until IS NOT NULL AND r.retention_until<=now()) OR (r.status='delete_pending' AND r.updated_at<now()-interval '10 minutes')) AND d.status IN ('won','lost','closed') AND NOT EXISTS(SELECT 1 FROM billing.refund_dispute_evidence_legal_holds h WHERE h.tenant_id=r.tenant_id AND h.dispute_id=r.dispute_id AND h.released_at IS NULL) AND NOT EXISTS(SELECT 1 FROM billing.refund_dispute_evidence_submissions s WHERE s.tenant_id=r.tenant_id AND s.dispute_id=r.dispute_id AND s.status IN ('submitting','outcome_unknown','provider_processing')) ORDER BY r.retention_until,r.id LIMIT :limit",{replacements:{tenantId,limit},type:QueryTypes.SELECT,transaction:tx}));
 let deleted=0,failed=0,skipped=0;
 for(const item of ids){
  const claimed=await withTenantTransaction(tenantId,async tx=>{
   const rows=await sequelize.query<any>("SELECT r.id,r.dispute_id,r.evidence_file_id,f.object_key,f.sha256 FROM billing.refund_dispute_evidence_retention r JOIN billing.refund_dispute_evidence_files f ON f.id=r.evidence_file_id AND f.tenant_id=r.tenant_id JOIN billing.refund_disputes d ON d.id=r.dispute_id AND d.tenant_id=r.tenant_id WHERE r.tenant_id=:tenantId AND r.id=:id AND ((r.status IN ('retained','delete_failed') AND r.retention_until<=now()) OR (r.status='delete_pending' AND r.updated_at<now()-interval '10 minutes')) AND d.status IN ('won','lost','closed') AND NOT EXISTS(SELECT 1 FROM billing.refund_dispute_evidence_legal_holds h WHERE h.tenant_id=r.tenant_id AND h.dispute_id=r.dispute_id AND h.released_at IS NULL) AND NOT EXISTS(SELECT 1 FROM billing.refund_dispute_evidence_submissions s WHERE s.tenant_id=r.tenant_id AND s.dispute_id=r.dispute_id AND s.status IN ('submitting','outcome_unknown','provider_processing')) FOR UPDATE OF r,d",{replacements:{tenantId,id:item.id},type:QueryTypes.SELECT,transaction:tx});
   if(!rows.length)return null;
   await sequelize.query("UPDATE billing.refund_dispute_evidence_retention SET status='delete_pending',attempts=attempts+1,last_error=NULL,updated_at=now() WHERE tenant_id=:tenantId AND id=:id",{replacements:{tenantId,id:item.id},transaction:tx});
   await sequelize.query("INSERT INTO billing.refund_dispute_evidence_lifecycle_events(tenant_id,dispute_id,evidence_file_id,event_type,note) VALUES(:tenantId,:disputeId,:evidenceId,'deletion_started','Retention expired; terminal dispute; no legal hold or in-flight provider submission')",{replacements:{tenantId,disputeId:rows[0].dispute_id,evidenceId:rows[0].evidence_file_id},transaction:tx});
   return rows[0];
  });
  if(!claimed){skipped++;continue;}
  try{
   await deleteStoredEvidenceObject(claimed.object_key,claimed.sha256,"refund-dispute-evidence-delete:"+tenantId+":"+claimed.evidence_file_id+":"+claimed.sha256);
   await withTenantTransaction(tenantId,async tx=>{
    await sequelize.query("UPDATE billing.refund_dispute_evidence_retention SET status='deleted',deleted_at=now(),last_error=NULL,updated_at=now() WHERE tenant_id=:tenantId AND id=:id AND status='delete_pending'",{replacements:{tenantId,id:item.id},transaction:tx});
    await sequelize.query("INSERT INTO billing.refund_dispute_evidence_lifecycle_events(tenant_id,dispute_id,evidence_file_id,event_type,note) VALUES(:tenantId,:disputeId,:evidenceId,'deletion_completed','Storage gateway confirmed exact object deletion')",{replacements:{tenantId,disputeId:claimed.dispute_id,evidenceId:claimed.evidence_file_id},transaction:tx});
   });deleted++;
  }catch(error){
   const message=error instanceof Error?error.message:"EVIDENCE_STORAGE_DELETE_FAILED";
   await withTenantTransaction(tenantId,async tx=>{
    await sequelize.query("UPDATE billing.refund_dispute_evidence_retention SET status='delete_failed',last_error=:error,updated_at=now() WHERE tenant_id=:tenantId AND id=:id AND status='delete_pending'",{replacements:{tenantId,id:item.id,error:message.replace(/[\u0000-\u001f\u007f]/g," ").slice(0,240)},transaction:tx});
    await sequelize.query("INSERT INTO billing.refund_dispute_evidence_lifecycle_events(tenant_id,dispute_id,evidence_file_id,event_type,note) VALUES(:tenantId,:disputeId,:evidenceId,'deletion_failed','Storage deletion not confirmed; same idempotency key is retained for retry')",{replacements:{tenantId,disputeId:claimed.dispute_id,evidenceId:claimed.evidence_file_id},transaction:tx});
   });failed++;
  }
 }
 return {examined:ids.length,deleted,failed,skipped};
}