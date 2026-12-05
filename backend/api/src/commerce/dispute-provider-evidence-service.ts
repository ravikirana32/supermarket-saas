import {createHash,randomUUID} from "node:crypto";import {QueryTypes} from "sequelize";import {env} from "../config/env.js";import {sequelize} from "../db/index.js";import {withTenantTransaction} from "../tenancy/context.js";import {evaluateCommerceDisputeEvidenceReadiness} from "./dispute-evidence-readiness.js";import {parseEvidenceSubmissionAdapters,type EvidenceSubmissionAdapter} from "../billing/refund-dispute-evidence-submission-contract.js";import {submitEvidenceToProvider,lookupEvidenceSubmissionAtProvider,sanitizeEvidenceProviderDiagnostic} from "../billing/refund-dispute-evidence-provider-client.js";import {createAuditIntegrityP212Repository} from "../platform/audit-integrity-p212-repository.mjs";
const fail=(code:string,statusCode=409):never=>{throw Object.assign(new Error(code),{statusCode});};const fingerprint=(v:unknown)=>createHash("sha256").update(JSON.stringify(v)).digest("hex");const canonicalJson=(v:any):string=>v===null||typeof v!=="object"?JSON.stringify(v):Array.isArray(v)?"["+v.map(canonicalJson).join(",")+"]":"{"+Object.keys(v).sort().map(k=>JSON.stringify(k)+":"+canonicalJson(v[k])).join(",")+"}";const snapshotFingerprint=(v:unknown)=>createHash("sha256").update(canonicalJson(v)).digest("hex");const governance=createAuditIntegrityP212Repository({db:sequelize as any,queryTypes:{SELECT:QueryTypes.SELECT}});
function providerExecutor(tenantId:string,providerCode:string,actorId:string,baseUrl:string){const endpointOrigin=new URL(baseUrl).origin;return <T>(action:"provider.read"|"provider.write",operation:()=>Promise<T>)=>governance.executeProviderOperation({tenantId,providerCode,actorId,action,endpointOrigin},operation).then(result=>result.value as T);}
function adapters():Record<string,EvidenceSubmissionAdapter>{try{return parseEvidenceSubmissionAdapters(env.REFUND_DISPUTE_EVIDENCE_SUBMISSION_ADAPTERS_JSON,env.NODE_ENV==="development");}catch{fail("COMMERCE_DISPUTE_EVIDENCE_ADAPTERS_INVALID",503);}}
export async function submitCommerceOrderDisputeEvidence(tenantId:string,storeId:string,actorId:string,disputeId:string,input:{idempotencyKey:string;note:string}){
 if(!/^[A-Za-z0-9._:-]{12,120}$/.test(input.idempotencyKey))fail("INVALID_COMMERCE_DISPUTE_EVIDENCE_IDEMPOTENCY_KEY",400);if(input.note.trim().length<8)fail("COMMERCE_DISPUTE_EVIDENCE_SUBMISSION_NOTE_REQUIRED",400);
 const adapterMap=adapters();const claim=await withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT d.id,d.provider_code,d.provider_dispute_id,d.reason_code,d.evidence_due_at,d.status,o.fulfilment_method FROM commerce.order_disputes d JOIN commerce.orders o ON o.id=d.order_id AND o.tenant_id=d.tenant_id WHERE d.tenant_id=:tenantId AND d.store_id=:storeId AND d.id=:disputeId FOR UPDATE OF d,o`,{replacements:{tenantId,storeId,disputeId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)fail("ORDER_DISPUTE_NOT_FOUND",404);const d=rows[0],adapter=adapterMap[String(d.provider_code)];if(!adapter)fail("COMMERCE_DISPUTE_PROVIDER_ADAPTER_NOT_CONFIGURED",503);if(!["open","evidence_submitted"].includes(String(d.status)))fail("COMMERCE_DISPUTE_EVIDENCE_WINDOW_CLOSED",409);
  const evidence=await sequelize.query<any>(`SELECT id,evidence_type AS "evidenceType",title,reference_uri AS "referenceUri",content_hash AS "contentHash",note FROM commerce.order_dispute_evidence WHERE tenant_id=:tenantId AND dispute_id=:disputeId ORDER BY created_at,id`,{replacements:{tenantId,disputeId},type:QueryTypes.SELECT,transaction:tx});
  const ready=evaluateCommerceDisputeEvidenceReadiness({reasonCode:String(d.reason_code),fulfilmentMethod:String(d.fulfilment_method),evidenceTypes:evidence.map((x:any)=>String(x.evidenceType)),evidenceDueAt:d.evidence_due_at});if(ready.deadlineInvalid)fail("DISPUTE_EVIDENCE_DEADLINE_INVALID",409);if(ready.deadlinePassed)fail("DISPUTE_EVIDENCE_DEADLINE_PASSED",409);if(!ready.ready)fail("DISPUTE_EVIDENCE_INCOMPLETE:"+ready.missingEvidenceTypes.join(","),409);
  const fp=fingerprint({disputeId,providerCode:d.provider_code,providerDisputeId:d.provider_dispute_id,note:input.note.trim(),evidence:evidence.map((x:any)=>({id:x.id,type:x.evidenceType,title:x.title,uri:x.referenceUri,hash:x.contentHash,note:x.note}))});
  const requestSnapshot={providerDisputeId:String(d.provider_dispute_id),evidence:evidence.map((x:any)=>({fileName:String(x.title),contentType:"application/octet-stream",sizeBytes:0,sha256:String(x.contentHash),note:String(x.note),downloadUrl:String(x.referenceUri)})),note:input.note.trim()};
  const requestSnapshotJson=JSON.stringify(requestSnapshot);
  if(Buffer.byteLength(requestSnapshotJson,"utf8")>262144)fail("COMMERCE_DISPUTE_EVIDENCE_REQUEST_SNAPSHOT_TOO_LARGE",413);
  const requestSnapshotSha256=snapshotFingerprint(requestSnapshot);
  const prior=await sequelize.query<any>(`SELECT id,status,request_fingerprint AS fingerprint,request_snapshot AS "requestSnapshot",request_snapshot_sha256 AS "requestSnapshotSha256",provider_submission_id AS "providerSubmissionId",http_status AS "httpStatus",reason FROM commerce.order_dispute_evidence_submissions WHERE tenant_id=:tenantId AND idempotency_key=:key FOR UPDATE`,{replacements:{tenantId,key:input.idempotencyKey},type:QueryTypes.SELECT,transaction:tx});
  if(prior.length){
   if(prior[0].fingerprint!==fp)fail("COMMERCE_DISPUTE_EVIDENCE_IDEMPOTENCY_CONFLICT",409);
   if(prior[0].requestSnapshot===null||prior[0].requestSnapshotSha256===null)fail("COMMERCE_DISPUTE_EVIDENCE_LEGACY_SNAPSHOT_MANUAL_REVIEW_REQUIRED",409);
   if(snapshotFingerprint(prior[0].requestSnapshot)!==String(prior[0].requestSnapshotSha256))fail("COMMERCE_DISPUTE_EVIDENCE_REQUEST_SNAPSHOT_INTEGRITY_FAILED",409);
   return {existing:prior[0]};
  }
  const inserted=await sequelize.query<any>(`INSERT INTO commerce.order_dispute_evidence_submissions(tenant_id,dispute_id,provider_code,provider_dispute_id,idempotency_key,request_fingerprint,request_snapshot,request_snapshot_sha256,status,submitted_by) VALUES(:tenantId,:disputeId,:providerCode,:providerDisputeId,:key,:fp,CAST(:requestSnapshot AS jsonb),:requestSnapshotSha256,'dispatching',:actorId) RETURNING id,request_snapshot AS "requestSnapshot",request_snapshot_sha256 AS "requestSnapshotSha256"`,{replacements:{tenantId,disputeId,providerCode:d.provider_code,providerDisputeId:d.provider_dispute_id,key:input.idempotencyKey,fp,requestSnapshot:requestSnapshotJson,requestSnapshotSha256,actorId},type:QueryTypes.SELECT,transaction:tx});
  await sequelize.query(`INSERT INTO commerce.order_dispute_evidence_submission_events(tenant_id,submission_id,event_type,detail,actor_user_id) VALUES(:tenantId,:id,'dispatch_started',:detail,:actorId)`,{replacements:{tenantId,id:inserted[0].id,detail:"Provider evidence submission started; request snapshot SHA-256: "+String(inserted[0].requestSnapshotSha256),actorId},transaction:tx});return {id:inserted[0].id,adapter,requestSnapshot:inserted[0].requestSnapshot,requestSnapshotSha256:String(inserted[0].requestSnapshotSha256),fp};
 });
 if("existing" in claim)return {...claim.existing,replayed:true};
 if(snapshotFingerprint(claim.requestSnapshot)!==claim.requestSnapshotSha256){
  const reason="COMMERCE_DISPUTE_EVIDENCE_REQUEST_SNAPSHOT_INTEGRITY_FAILED";
  await withTenantTransaction(tenantId,async tx=>{const fenced=await sequelize.query<any>(`UPDATE commerce.order_dispute_evidence_submissions SET status='unknown',reason=:reason,updated_at=now() WHERE tenant_id=:tenantId AND id=:id AND status='dispatching' RETURNING id`,{replacements:{tenantId,id:claim.id,reason},type:QueryTypes.SELECT,transaction:tx});await sequelize.query(`INSERT INTO commerce.order_dispute_evidence_submission_events(tenant_id,submission_id,event_type,detail,actor_user_id) VALUES(:tenantId,:id,'provider_unknown',:detail,:actorId)`,{replacements:{tenantId,id:claim.id,reason,detail:fenced.length?reason:"Late transport failure arrived after dispatch recovery; retained as manual-review evidence: "+reason,actorId},transaction:tx});});
  return {id:claim.id,status:"unknown",reason,replayed:false};
 }
 let result:any;
 try{result=await submitEvidenceToProvider(claim.adapter,{...claim.requestSnapshot,idempotencyKey:input.idempotencyKey},providerExecutor(tenantId,String(claim.d.provider_code),actorId,claim.adapter.baseUrl));}
 catch(error:any){const reason=sanitizeEvidenceProviderDiagnostic(error?.message)??"PROVIDER_EVIDENCE_SUBMISSION_FAILED";await withTenantTransaction(tenantId,async tx=>{await sequelize.query(`UPDATE commerce.order_dispute_evidence_submissions SET status='unknown',reason=:reason,updated_at=now() WHERE tenant_id=:tenantId AND id=:id AND status='dispatching'`,{replacements:{tenantId,id:claim.id,reason},transaction:tx});await sequelize.query(`INSERT INTO commerce.order_dispute_evidence_submission_events(tenant_id,submission_id,event_type,detail,actor_user_id) VALUES(:tenantId,:id,'provider_unknown',:reason,:actorId)`,{replacements:{tenantId,id:claim.id,reason,actorId},transaction:tx});});return {id:claim.id,status:"unknown",reason,replayed:false};}
 const status=result.outcome==="accepted"?"accepted":result.outcome==="rejected"?"rejected":result.outcome==="pending"?"pending":"unknown";
 return withTenantTransaction(tenantId,async tx=>{
  const fenced=await sequelize.query<any>(`UPDATE commerce.order_dispute_evidence_submissions SET status=:status,provider_submission_id=:providerId,http_status=:httpStatus,reason=:reason,updated_at=now(),resolved_at=CASE WHEN :status IN ('accepted','rejected') THEN now() ELSE resolved_at END WHERE tenant_id=:tenantId AND id=:id AND status='dispatching' RETURNING id`,{replacements:{tenantId,id:claim.id,status,providerId:result.providerSubmissionId,httpStatus:result.statusCode,reason:result.reason},type:QueryTypes.SELECT,transaction:tx});
  if(!fenced.length){
   await sequelize.query(`INSERT INTO commerce.order_dispute_evidence_submission_events(tenant_id,submission_id,event_type,status_code,provider_submission_id,detail,actor_user_id) VALUES(:tenantId,:id,'provider_unknown',:statusCode,:providerId,:detail,:actorId)`,{replacements:{tenantId,id:claim.id,statusCode:result.statusCode,providerId:result.providerSubmissionId,detail:"Late provider response arrived after dispatch recovery; outcome retained for manual reconciliation.",actorId},transaction:tx});
   return {id:claim.id,status:"unknown",providerSubmissionId:result.providerSubmissionId,httpStatus:result.statusCode,reason:"LATE_PROVIDER_RESPONSE_AFTER_RECOVERY_MANUAL_RECONCILIATION_REQUIRED",replayed:false};
  }
  const eventType=status==="accepted"?"provider_accepted":status==="rejected"?"provider_rejected":status==="pending"?"provider_pending":"provider_unknown";await sequelize.query(`INSERT INTO commerce.order_dispute_evidence_submission_events(tenant_id,submission_id,event_type,status_code,provider_submission_id,detail,actor_user_id) VALUES(:tenantId,:id,:eventType,:statusCode,:providerId,:detail,:actorId)`,{replacements:{tenantId,id:claim.id,eventType,statusCode:result.statusCode,providerId:result.providerSubmissionId,detail:result.reason??"Provider response recorded",actorId},transaction:tx});
  if(status==="accepted"){await sequelize.query(`UPDATE commerce.order_disputes SET status='evidence_submitted',updated_at=now() WHERE tenant_id=:tenantId AND id=:disputeId AND status='open'`,{replacements:{tenantId,disputeId},transaction:tx});await sequelize.query(`INSERT INTO commerce.order_dispute_events(tenant_id,dispute_id,event_type,provider_code,provider_event_id,provider_status,payload_hash,note,actor_user_id) VALUES(:tenantId,:disputeId,'provider_snapshot',:providerCode,:eventId,'evidence_submitted',:hash,'Evidence accepted by provider',:actorId) ON CONFLICT(tenant_id,provider_code,provider_event_id) DO NOTHING`,{replacements:{tenantId,disputeId,providerCode:claim.d.provider_code,eventId:"commerce-evidence-submission:"+claim.id,hash:claim.fp,actorId},transaction:tx});}
  return {id:claim.id,status,providerSubmissionId:result.providerSubmissionId,httpStatus:result.statusCode,reason:result.reason,replayed:false};});
}

export async function reconcileCommerceOrderDisputeEvidenceSubmission(tenantId:string,storeId:string,actorId:string,submissionId:string,note:string){
 if(note.trim().length<8)fail("COMMERCE_DISPUTE_EVIDENCE_RECONCILIATION_NOTE_REQUIRED",400);
 const claim=await withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT s.id,s.status,s.provider_code,s.provider_dispute_id,s.provider_submission_id,
   s.request_snapshot AS "requestSnapshot",s.request_snapshot_sha256 AS "requestSnapshotSha256",
   s.reconciliation_lease_expires_at,s.reconcile_attempts,d.id AS dispute_id,d.store_id FROM commerce.order_dispute_evidence_submissions s
   JOIN commerce.order_disputes d ON d.id=s.dispute_id AND d.tenant_id=s.tenant_id
   WHERE s.tenant_id=:tenantId AND s.id=:id AND d.store_id=:storeId FOR UPDATE OF s,d`,
   {replacements:{tenantId,id:submissionId,storeId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)fail("COMMERCE_DISPUTE_EVIDENCE_SUBMISSION_NOT_FOUND",404);
  const row=rows[0];
  if(!["pending","unknown"].includes(String(row.status)))fail("COMMERCE_DISPUTE_EVIDENCE_SUBMISSION_NOT_RECONCILABLE",409);
  if(!row.provider_submission_id)fail("PROVIDER_SUBMISSION_REFERENCE_UNAVAILABLE_MANUAL_REVIEW_REQUIRED",409);
  if((row.requestSnapshot===null)!==(row.requestSnapshotSha256===null)||
     (row.requestSnapshot!==null&&snapshotFingerprint(row.requestSnapshot)!==String(row.requestSnapshotSha256))){
   const reason="COMMERCE_DISPUTE_EVIDENCE_REQUEST_SNAPSHOT_INTEGRITY_FAILED";
   await sequelize.query(`UPDATE commerce.order_dispute_evidence_submissions SET status='unknown',reason=:reason,last_reconcile_error=:reason,next_reconcile_at=NULL,reconciliation_lease_token=NULL,reconciliation_lease_expires_at=NULL,updated_at=now() WHERE tenant_id=:tenantId AND id=:id`,{replacements:{tenantId,id:submissionId,reason},transaction:tx});
   await sequelize.query(`INSERT INTO commerce.order_dispute_evidence_submission_events(tenant_id,submission_id,event_type,provider_submission_id,detail,actor_user_id) VALUES(:tenantId,:id,'provider_unknown',:providerId,:reason,:actorId)`,{replacements:{tenantId,id:submissionId,providerId:row.provider_submission_id,reason,actorId},transaction:tx});
   return {quarantined:true as const,id:submissionId,reason};
  }
  if(row.reconciliation_lease_expires_at&&new Date(row.reconciliation_lease_expires_at).getTime()>Date.now())fail("COMMERCE_DISPUTE_EVIDENCE_RECONCILIATION_IN_PROGRESS",409);
  const adapter=adapters()[String(row.provider_code)];
  if(!adapter)fail("COMMERCE_DISPUTE_PROVIDER_ADAPTER_NOT_CONFIGURED",503);
  const leaseToken=randomUUID();
  const claimed=await sequelize.query<any>(`UPDATE commerce.order_dispute_evidence_submissions
   SET reconciliation_lease_token=:token,reconciliation_lease_expires_at=now()+interval '2 minutes',
    reconcile_attempts=reconcile_attempts+1,last_reconciled_at=now(),next_reconcile_at=NULL,last_reconcile_error=NULL,updated_at=now()
   WHERE tenant_id=:tenantId AND id=:id AND status IN ('pending','unknown')
    AND (reconciliation_lease_expires_at IS NULL OR reconciliation_lease_expires_at<=now())
   RETURNING reconcile_attempts`,{replacements:{tenantId,id:submissionId,token:leaseToken},type:QueryTypes.SELECT,transaction:tx});
  if(!claimed.length)fail("COMMERCE_DISPUTE_EVIDENCE_RECONCILIATION_IN_PROGRESS",409);
  return {row,adapter,leaseToken};
 });
 if("quarantined" in claim)return {id:claim.id,status:"unknown",reason:claim.reason,manualReviewRequired:true};
 let result:any;
 try{
  result=await lookupEvidenceSubmissionAtProvider(claim.adapter,{providerDisputeId:String(claim.row.provider_dispute_id),
   providerSubmissionId:String(claim.row.provider_submission_id)},
   providerExecutor(tenantId,String(claim.row.provider_code),actorId,claim.adapter.baseUrl));
 }catch(error:any){
  const reason=sanitizeEvidenceProviderDiagnostic(error?.message)??"PROVIDER_EVIDENCE_STATUS_UNKNOWN";
  await withTenantTransaction(tenantId,async tx=>{
   const updated=await sequelize.query<any>(`UPDATE commerce.order_dispute_evidence_submissions
    SET status='unknown',reason=:reason,last_reconcile_error=:reason,
     next_reconcile_at=CASE WHEN reconcile_attempts>=10 THEN NULL ELSE now()+(LEAST(3600,300*power(2,LEAST(reconcile_attempts-1,4)))::int*interval '1 second') END,
     reconciliation_lease_token=NULL,reconciliation_lease_expires_at=NULL,updated_at=now()
    WHERE tenant_id=:tenantId AND id=:id AND status IN ('pending','unknown') AND reconciliation_lease_token=:token
    RETURNING id`,{replacements:{tenantId,id:submissionId,reason,token:claim.leaseToken},type:QueryTypes.SELECT,transaction:tx});
   if(!updated.length)return;
   await sequelize.query(`INSERT INTO commerce.order_dispute_evidence_submission_events(tenant_id,submission_id,event_type,status_code,provider_submission_id,detail,actor_user_id)
    VALUES(:tenantId,:id,'provider_unknown',:statusCode,:providerId,:detail,:actorId)`,
    {replacements:{tenantId,id:submissionId,statusCode:Number(error?.statusCode)||null,providerId:claim.row.provider_submission_id,detail:reason+"; request snapshot SHA-256: "+String(claim.row.requestSnapshotSha256??"unavailable (legacy row)"),actorId},transaction:tx});
  });
  return {id:submissionId,status:"unknown",reason};
 }
 const status=result.outcome==="accepted"?"accepted":result.outcome==="rejected"?"rejected":result.outcome==="pending"?"pending":"unknown";
 return withTenantTransaction(tenantId,async tx=>{
  const updated=await sequelize.query<any>(`UPDATE commerce.order_dispute_evidence_submissions SET status=:status,http_status=:httpStatus,reason=:reason,
   next_reconcile_at=CASE WHEN :status IN ('pending','unknown') AND reconcile_attempts<10 THEN now()+(LEAST(3600,300*power(2,LEAST(reconcile_attempts-1,4)))::int*interval '1 second') ELSE NULL END,
   last_reconcile_error=CASE WHEN :status='unknown' THEN :reason ELSE NULL END,
   reconciliation_lease_token=NULL,reconciliation_lease_expires_at=NULL,
   updated_at=now(),resolved_at=CASE WHEN :status IN ('accepted','rejected') THEN now() ELSE resolved_at END
   WHERE tenant_id=:tenantId AND id=:id AND status IN ('pending','unknown') AND reconciliation_lease_token=:token
   RETURNING id`,
   {replacements:{tenantId,id:submissionId,status,httpStatus:result.statusCode,reason:result.reason,token:claim.leaseToken},type:QueryTypes.SELECT,transaction:tx});
  if(!updated.length)fail("COMMERCE_DISPUTE_EVIDENCE_RECONCILIATION_LEASE_LOST",409);
  const eventType=status==="accepted"?"provider_accepted":status==="rejected"?"provider_rejected":status==="pending"?"provider_pending":"provider_unknown";
  await sequelize.query(`INSERT INTO commerce.order_dispute_evidence_submission_events(tenant_id,submission_id,event_type,status_code,provider_submission_id,detail,actor_user_id)
   VALUES(:tenantId,:id,:eventType,:statusCode,:providerId,:detail,:actorId)`,
   {replacements:{tenantId,id:submissionId,eventType,statusCode:result.statusCode,providerId:claim.row.provider_submission_id,detail:(result.reason??note.trim())+"; request snapshot SHA-256: "+String(claim.row.requestSnapshotSha256??"unavailable (legacy row)"),actorId},transaction:tx});
  if(status==="accepted"){
   await sequelize.query(`UPDATE commerce.order_disputes SET status='evidence_submitted',updated_at=now()
    WHERE tenant_id=:tenantId AND id=:disputeId AND status='open'`,{replacements:{tenantId,disputeId:claim.row.dispute_id},transaction:tx});
   await sequelize.query(`INSERT INTO commerce.order_dispute_events(tenant_id,dispute_id,event_type,provider_code,provider_event_id,provider_status,payload_hash,note,actor_user_id)
    VALUES(:tenantId,:disputeId,'provider_snapshot',:providerCode,:eventId,'evidence_submitted',:hash,'Evidence submission accepted after provider reconciliation',:actorId)
    ON CONFLICT(tenant_id,provider_code,provider_event_id) DO NOTHING`,
    {replacements:{tenantId,disputeId:claim.row.dispute_id,providerCode:claim.row.provider_code,eventId:"commerce-evidence-reconcile:"+submissionId,hash:fingerprint({submissionId,status}),actorId},transaction:tx});
  }
  return {id:submissionId,status,providerSubmissionId:claim.row.provider_submission_id,httpStatus:result.statusCode,reason:result.reason};
 });
}
