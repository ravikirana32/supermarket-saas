import {createHash} from "node:crypto";
import {QueryTypes} from "sequelize";
import {sequelize} from "../db/index.js";
import {withTenantTransaction} from "../tenancy/context.js";
import {createJournalInTransaction} from "./service.js";
const fail=(code:string,statusCode=409)=>Object.assign(new Error(code),{statusCode});
const hash=(value:unknown)=>createHash("sha256").update(JSON.stringify(value)).digest("hex");
type ReasonCode="duplicate_entry"|"incorrect_amount"|"incorrect_account"|"incorrect_period"|"duplicate_source"|"other";
type RequestInput={entryDate:string;reasonCode:ReasonCode;reason:string;idempotencyKey:string};
export async function createJournalReversalRequest(tenantId:string,userId:string,journalId:string,input:RequestInput){
 const payloadHash=hash({journalId,entryDate:input.entryDate,reasonCode:input.reasonCode,reason:input.reason.trim()});
 return withTenantTransaction(tenantId,async tx=>{
  const original=await sequelize.query<any>(`SELECT id,status,source_type,reversal_of_id,journal_number FROM finance.journal_entries
   WHERE tenant_id=:tenantId AND id=:journalId FOR UPDATE`,{replacements:{tenantId,journalId},type:QueryTypes.SELECT,transaction:tx});
  if(!original.length||original[0].status!=="posted")throw fail("POSTED_JOURNAL_NOT_FOUND",404);
  if(original[0].source_type==="journal_reversal"||original[0].reversal_of_id)throw fail("REVERSAL_OF_REVERSAL_NOT_ALLOWED",409);
  const reversal=await sequelize.query<any>(`SELECT id FROM finance.journal_entries WHERE tenant_id=:tenantId AND source_type='journal_reversal' AND source_id=:journalId LIMIT 1`,
   {replacements:{tenantId,journalId},type:QueryTypes.SELECT,transaction:tx});
  if(reversal.length)throw fail("JOURNAL_ALREADY_REVERSED",409);
  const byKey=await sequelize.query<any>(`SELECT id,status,payload_hash FROM finance.journal_reversal_requests WHERE tenant_id=:tenantId AND idempotency_key=:key FOR UPDATE`,
   {replacements:{tenantId,key:input.idempotencyKey},type:QueryTypes.SELECT,transaction:tx});
  if(byKey.length){if(byKey[0].payload_hash!==payloadHash)throw fail("JOURNAL_REVERSAL_IDEMPOTENCY_CONFLICT",409);return {...byKey[0],replayed:true};}
  const pending=await sequelize.query<any>(`SELECT id,status,payload_hash,requested_by FROM finance.journal_reversal_requests
   WHERE tenant_id=:tenantId AND original_journal_id=:journalId AND status='pending' FOR UPDATE`,
   {replacements:{tenantId,journalId},type:QueryTypes.SELECT,transaction:tx});
  if(pending.length){if(pending[0].payload_hash===payloadHash&&pending[0].requested_by===userId)return {...pending[0],replayed:true};throw fail("JOURNAL_REVERSAL_REQUEST_ALREADY_PENDING",409);}
  const rows=await sequelize.query<any>(`INSERT INTO finance.journal_reversal_requests
   (tenant_id,original_journal_id,requested_by,entry_date,reason_code,reason,idempotency_key,payload_hash,status)
   VALUES(:tenantId,:journalId,:userId,:entryDate,:reasonCode,:reason,:key,:payloadHash,'pending')
   RETURNING id,status,original_journal_id AS "originalJournalId",entry_date AS "entryDate",reason_code AS "reasonCode",created_at AS "createdAt"`,
   {replacements:{tenantId,journalId,userId,entryDate:input.entryDate,reasonCode:input.reasonCode,reason:input.reason.trim(),key:input.idempotencyKey,payloadHash},type:QueryTypes.SELECT,transaction:tx});
  const request=rows[0];
  await sequelize.query(`INSERT INTO finance.journal_reversal_request_events(tenant_id,request_id,event_type,actor_user_id,metadata)
   VALUES(:tenantId,:requestId,'requested',:userId,CAST(:metadata AS jsonb))`,
   {replacements:{tenantId,requestId:request.id,userId,metadata:JSON.stringify({journalNumber:original[0].journal_number,entryDate:input.entryDate,reasonCode:input.reasonCode})},transaction:tx});
  return {...request,replayed:false};
 });
}
export async function reviewJournalReversalRequest(tenantId:string,reviewerId:string,requestId:string,input:{decision:"approve"|"reject";reviewNote:string}){
 return withTenantTransaction(tenantId,async tx=>{
  const requests=await sequelize.query<any>(`SELECT * FROM finance.journal_reversal_requests WHERE tenant_id=:tenantId AND id=:requestId FOR UPDATE`,
   {replacements:{tenantId,requestId},type:QueryTypes.SELECT,transaction:tx});
  if(!requests.length)throw fail("JOURNAL_REVERSAL_REQUEST_NOT_FOUND",404);
  const request=requests[0];
  if(request.status!=="pending"){
   if((input.decision==="approve"&&request.status==="approved")||(input.decision==="reject"&&request.status==="rejected"))
    return {id:request.id,status:request.status,reversalJournalId:request.reversal_journal_id,replayed:true};
   throw fail("JOURNAL_REVERSAL_REQUEST_ALREADY_REVIEWED",409);
  }
  if(request.requested_by===reviewerId)throw fail("JOURNAL_REVERSAL_SELF_APPROVAL_NOT_ALLOWED",403);
  if(input.decision==="reject"){
   await sequelize.query(`UPDATE finance.journal_reversal_requests SET status='rejected',reviewed_by=:reviewerId,reviewed_at=now(),review_note=:note,updated_at=now()
    WHERE tenant_id=:tenantId AND id=:requestId AND status='pending'`,
    {replacements:{tenantId,requestId,reviewerId,note:input.reviewNote.trim()},transaction:tx});
   await sequelize.query(`INSERT INTO finance.journal_reversal_request_events(tenant_id,request_id,event_type,actor_user_id,metadata)
    VALUES(:tenantId,:requestId,'rejected',:reviewerId,CAST(:metadata AS jsonb))`,
    {replacements:{tenantId,requestId,reviewerId,metadata:JSON.stringify({reviewNote:input.reviewNote.trim()})},transaction:tx});
   return {id:requestId,status:"rejected",replayed:false};
  }
  const original=await sequelize.query<any>(`SELECT id,status,source_type,reversal_of_id,journal_number,currency_code
   FROM finance.journal_entries WHERE tenant_id=:tenantId AND id=:journalId FOR UPDATE`,
   {replacements:{tenantId,journalId:request.original_journal_id},type:QueryTypes.SELECT,transaction:tx});
  if(!original.length||original[0].status!=="posted")throw fail("POSTED_JOURNAL_NOT_FOUND",404);
  if(original[0].source_type==="journal_reversal"||original[0].reversal_of_id)throw fail("REVERSAL_OF_REVERSAL_NOT_ALLOWED",409);
  const prior=await sequelize.query<any>(`SELECT id FROM finance.journal_entries WHERE tenant_id=:tenantId AND source_type='journal_reversal' AND source_id=:journalId LIMIT 1`,
   {replacements:{tenantId,journalId:request.original_journal_id},type:QueryTypes.SELECT,transaction:tx});
  if(prior.length)throw fail("JOURNAL_ALREADY_REVERSED",409);
  const lines=await sequelize.query<any>(`SELECT a.code,l.store_id,l.warehouse_id,l.description,l.debit_minor,l.credit_minor
   FROM finance.journal_lines l JOIN finance.accounts a ON a.id=l.account_id AND a.tenant_id=l.tenant_id
   WHERE l.tenant_id=:tenantId AND l.journal_entry_id=:journalId ORDER BY l.line_number`,
   {replacements:{tenantId,journalId:request.original_journal_id},type:QueryTypes.SELECT,transaction:tx});
  const journal=await createJournalInTransaction(tx,tenantId,reviewerId,{entryDate:String(request.entry_date).slice(0,10),
   description:`Approved reversal of ${original[0].journal_number} [${request.reason_code}]: ${request.reason}`,
   reference:original[0].journal_number,sourceType:"journal_reversal",sourceId:request.original_journal_id,reversalOfId:request.original_journal_id,
   currencyCode:original[0].currency_code,lines:lines.map((line:any)=>({accountCode:line.code,storeId:line.store_id,warehouseId:line.warehouse_id,
    description:`Reversal: ${line.description??""}`,debitMinor:String(line.credit_minor),creditMinor:String(line.debit_minor)})),post:true});
  await sequelize.query(`UPDATE finance.journal_reversal_requests SET status='approved',reviewed_by=:reviewerId,reviewed_at=now(),
   review_note=:note,reversal_journal_id=:journalId,updated_at=now() WHERE tenant_id=:tenantId AND id=:requestId AND status='pending'`,
   {replacements:{tenantId,requestId,reviewerId,note:input.reviewNote.trim(),journalId:journal.id},transaction:tx});
  await sequelize.query(`INSERT INTO finance.journal_reversal_request_events(tenant_id,request_id,event_type,actor_user_id,metadata)
   VALUES(:tenantId,:requestId,'approved',:reviewerId,CAST(:metadata AS jsonb))`,
   {replacements:{tenantId,requestId,reviewerId,metadata:JSON.stringify({reversalJournalId:journal.id,journalNumber:journal.journalNumber,reviewNote:input.reviewNote.trim()})},transaction:tx});
  return {id:requestId,status:"approved",reversalJournalId:journal.id,journal,replayed:false};
 });
}
export async function listJournalReversalRequests(tenantId:string,input:{status?:"pending"|"approved"|"rejected";limit?:number}){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT r.id,r.original_journal_id AS "originalJournalId",j.journal_number AS "originalJournalNumber",
  r.status,r.entry_date AS "entryDate",r.reason_code AS "reasonCode",r.reason,r.requested_by AS "requestedBy",
  maker.email AS "requesterEmail",r.reviewed_by AS "reviewedBy",reviewer.email AS "reviewerEmail",
  r.reviewed_at AS "reviewedAt",r.review_note AS "reviewNote",r.reversal_journal_id AS "reversalJournalId",r.created_at AS "createdAt"
  FROM finance.journal_reversal_requests r JOIN finance.journal_entries j ON j.id=r.original_journal_id AND j.tenant_id=r.tenant_id
  LEFT JOIN identity.users maker ON maker.id=r.requested_by LEFT JOIN identity.users reviewer ON reviewer.id=r.reviewed_by
  WHERE r.tenant_id=:tenantId AND (:status IS NULL OR r.status=:status) ORDER BY r.created_at DESC LIMIT :limit`,
  {replacements:{tenantId,status:input.status??null,limit:input.limit??100},type:QueryTypes.SELECT,transaction:tx}));
}
