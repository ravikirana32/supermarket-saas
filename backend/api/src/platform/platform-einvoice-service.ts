import { createHash } from "node:crypto";
import { QueryTypes } from "sequelize";
import { sequelize } from "../db/index.js";
import { confirmPlatformEInvoiceSubmission } from "./finance-ledger-service.js";
function fail(code:string,statusCode=409):never{throw Object.assign(new Error(code),{statusCode});}
export type PlatformEInvoiceAdapter={endpoint:string;cancelEndpoint:string;bearerToken:string;timeoutMs?:number};
const maxAttempts=8, backoff=(n:number)=>Math.min(3600,15*Math.pow(2,Math.max(0,n-1)));
const hash=(s:string)=>createHash("sha256").update(s).digest("hex");

export async function listPlatformEInvoiceOperations(){
 return sequelize.query("SELECT e.id,e.invoice_id,e.provider_code,e.status,e.irn,e.acknowledgement_number,e.acknowledgement_date,e.error_code,"+
  "e.submit_attempt_count,e.submit_next_attempt_at,e.submit_last_error_code,e.cancel_status,e.cancel_reason,e.cancel_reference,e.cancelled_at,"+
  "e.cancel_attempt_count,e.cancel_next_attempt_at,e.cancel_last_error_code,e.created_at,"+
  "COALESCE((SELECT jsonb_agg(jsonb_build_object('operation',a.operation,'attemptNumber',a.attempt_number,'status',a.status,'httpStatus',a.http_status,"+
  "'errorCode',a.error_code,'startedAt',a.started_at,'completedAt',a.completed_at) ORDER BY a.started_at DESC) FROM platform.subscription_einvoice_attempts a "+
  "WHERE a.submission_id=e.id),'[]'::jsonb) attempts FROM platform.subscription_einvoice_submissions e ORDER BY e.updated_at DESC LIMIT 250",
  {type:QueryTypes.SELECT});
}

export async function requestPlatformEInvoiceCancellation(input:{invoiceId:string;reason:string;idempotencyKey:string;actorUserId:string}){
 if(input.reason.trim().length<5||input.idempotencyKey.trim().length<8)fail("INVALID_EINVOICE_CANCELLATION_REQUEST",400);
 return sequelize.transaction(async tx=>{
  const rows=await sequelize.query<any>("SELECT e.*,i.tenant_id FROM platform.subscription_einvoice_submissions e "+
   "JOIN platform.subscription_invoices i ON i.id=e.invoice_id WHERE e.invoice_id=:invoiceId FOR UPDATE OF e,i",
   {replacements:{invoiceId:input.invoiceId},type:QueryTypes.SELECT,transaction:tx});
  const e=rows[0];if(!e)fail("EINVOICE_SUBMISSION_NOT_FOUND",404);
  if(e.status==="cancelled"&&e.cancel_idempotency_key===input.idempotencyKey)return {status:"cancelled",replayed:true};
  if(e.status!=="submitted")fail("EINVOICE_MUST_BE_SUBMITTED_BEFORE_CANCELLATION",409);
  if(e.cancel_status==="pending"){if(e.cancel_idempotency_key!==input.idempotencyKey)fail("EINVOICE_CANCELLATION_ALREADY_PENDING",409);return {status:"pending",replayed:true};}
  if(e.cancel_status==="cancelled")fail("EINVOICE_ALREADY_CANCELLED",409);
  if(e.cancel_status==="failed"&&e.cancel_idempotency_key===input.idempotencyKey)return {status:"failed",replayed:true};
  await sequelize.query("UPDATE platform.subscription_einvoice_submissions SET cancel_status='pending',cancel_reason=:reason,"+
   "cancel_idempotency_key=:key,cancel_requested_by=:actor,cancel_requested_at=now(),cancel_next_attempt_at=now(),cancel_attempt_count=0,"+
   "cancel_locked_at=NULL,cancel_last_error_code=NULL,updated_at=now() WHERE id=:id",
   {replacements:{reason:input.reason.trim(),key:input.idempotencyKey,actor:input.actorUserId,id:e.id},transaction:tx});
  await sequelize.query("INSERT INTO platform.audit_events(actor_user_id,tenant_id,event_type,entity_type,entity_id,metadata) "+
   "VALUES(:actor,:tenantId,'platform.einvoice_cancellation_requested','subscription_einvoice_submission',:id,CAST(:meta AS jsonb))",
   {replacements:{actor:input.actorUserId,tenantId:e.tenant_id,id:e.id,meta:JSON.stringify({invoiceId:input.invoiceId,reason:input.reason.trim()})},transaction:tx});
  return {status:"pending",replayed:false};
 });
}

async function claim(operation:"submit"|"cancel",batchSize:number){
 return sequelize.transaction(async tx=>{
  const where=operation==="cancel"
   ? "e.status='submitted' AND e.cancel_status='pending' AND COALESCE(e.cancel_next_attempt_at,now())<=now() AND (e.cancel_locked_at IS NULL OR e.cancel_locked_at<now()-interval '2 minutes')"
   : "e.status='pending' AND e.submit_next_attempt_at<=now() AND (e.submit_locked_at IS NULL OR e.submit_locked_at<now()-interval '2 minutes')";
  const rows=await sequelize.query<any>("SELECT e.* FROM platform.subscription_einvoice_submissions e WHERE "+where+
   " ORDER BY e.created_at FOR UPDATE SKIP LOCKED LIMIT :batchSize",{replacements:{batchSize},type:QueryTypes.SELECT,transaction:tx});
  const claimed=[];
  for(const row of rows){
   const n=Number(operation==="cancel"?row.cancel_attempt_count:row.submit_attempt_count)+1;
   if(operation==="cancel")await sequelize.query("UPDATE platform.subscription_einvoice_submissions SET cancel_attempt_count=:n,cancel_locked_at=now() WHERE id=:id",{replacements:{n,id:row.id},transaction:tx});
   else await sequelize.query("UPDATE platform.subscription_einvoice_submissions SET submit_attempt_count=:n,submit_locked_at=now() WHERE id=:id",{replacements:{n,id:row.id},transaction:tx});
   const requestHash=operation==="cancel"?hash(JSON.stringify({invoiceId:row.invoice_id,irn:row.irn,reason:row.cancel_reason,key:row.cancel_idempotency_key})):row.request_hash;
   const attempt=await sequelize.query<any>("INSERT INTO platform.subscription_einvoice_attempts(submission_id,provider_code,operation,attempt_number,status,request_hash) "+
    "VALUES(:id,:provider,:operation,:n,'requesting',:requestHash) RETURNING id",
    {replacements:{id:row.id,provider:row.provider_code,operation,n,requestHash},type:QueryTypes.SELECT,transaction:tx});
   claimed.push({...row,operation,attemptNumber:n,attemptId:attempt[0].id,requestHash});
  }
  return claimed;
 });
}

async function finish(row:any,status:"succeeded"|"retrying"|"failed",errorCode:string|null,httpStatus:number|null){
 await sequelize.transaction(async tx=>{
  await sequelize.query("UPDATE platform.subscription_einvoice_attempts SET status=:status,error_code=:error,http_status=:httpStatus,completed_at=now() WHERE id=:id",
   {replacements:{status,error:errorCode,httpStatus,id:row.attemptId},transaction:tx});
  const cancel=row.operation==="cancel",retry=status==="retrying",delay=backoff(row.attemptNumber);
  if(cancel)await sequelize.query("UPDATE platform.subscription_einvoice_submissions SET cancel_locked_at=NULL,cancel_last_error_code=:error,"+
   "cancel_next_attempt_at=CASE WHEN :retry THEN now()+(:delay * interval '1 second') ELSE cancel_next_attempt_at END,"+
   "cancel_status=CASE WHEN :status='failed' THEN 'failed' ELSE cancel_status END,updated_at=now() WHERE id=:id",
   {replacements:{error:errorCode,retry,delay,status,id:row.id},transaction:tx});
  else await sequelize.query("UPDATE platform.subscription_einvoice_submissions SET submit_locked_at=NULL,submit_last_error_code=:error,"+
   "submit_next_attempt_at=CASE WHEN :retry THEN now()+(:delay * interval '1 second') ELSE submit_next_attempt_at END,"+
   "status=CASE WHEN :status='failed' THEN 'failed' ELSE status END,updated_at=now() WHERE id=:id",
   {replacements:{error:errorCode,retry,delay,status,id:row.id},transaction:tx});
 });
}

async function submit(row:any,adapter:PlatformEInvoiceAdapter|undefined){
 if(!adapter){await finish(row,row.attemptNumber>=maxAttempts?"failed":"retrying","EINVOICE_ADAPTER_NOT_CONFIGURED",null);return "failed";}
 let response:Response;
 try{response=await fetch(adapter.endpoint,{method:"POST",headers:{"content-type":"application/json","authorization":"Bearer "+adapter.bearerToken,
  "idempotency-key":"platform-einvoice:"+row.invoice_id+":"+row.request_hash},body:JSON.stringify(row.request_payload),
  signal:AbortSignal.timeout(Math.min(60000,Math.max(1000,adapter.timeoutMs??15000)))});}
 catch{await finish(row,row.attemptNumber>=maxAttempts?"failed":"retrying","EINVOICE_PROVIDER_UNAVAILABLE",null);return "retrying";}
 let raw="";try{raw=await response.text();}catch{}
 if(!response.ok){const retryable=response.status===408||response.status===409||response.status===429||response.status>=500;
  await finish(row,!retryable||row.attemptNumber>=maxAttempts?"failed":"retrying","EINVOICE_PROVIDER_HTTP_"+response.status,response.status);return retryable?"retrying":"failed";}
 let result:any;try{result=JSON.parse(raw);}catch{await finish(row,row.attemptNumber>=maxAttempts?"failed":"retrying","EINVOICE_PROVIDER_INVALID_JSON",response.status);return "retrying";}
 const eventId=typeof result.eventId==="string"?result.eventId.trim():"",irn=typeof result.irn==="string"?result.irn.trim():"",
  ack=typeof result.acknowledgementNumber==="string"?result.acknowledgementNumber.trim():"",
  ackDate=typeof result.acknowledgementDate==="string"?new Date(result.acknowledgementDate):new Date(NaN),qr=typeof result.signedQr==="string"?result.signedQr:"";
 if(!eventId||!/^[a-fA-F0-9]{64}$/.test(irn)||!ack||!Number.isFinite(ackDate.getTime())||!result.signedInvoice||typeof result.signedInvoice!=="object"||qr.length<20){
  await finish(row,row.attemptNumber>=maxAttempts?"failed":"retrying","EINVOICE_PROVIDER_RESPONSE_INCOMPLETE",response.status);return "retrying";}
 try{await confirmPlatformEInvoiceSubmission({providerCode:row.provider_code,eventId,invoiceId:row.invoice_id,irn,acknowledgementNumber:ack,
  acknowledgementDate:ackDate,signedInvoice:result.signedInvoice,signedQr:qr,payloadHash:hash(raw)});
  await finish(row,"succeeded",null,response.status);return "submitted";
 }catch{await finish(row,row.attemptNumber>=maxAttempts?"failed":"retrying","EINVOICE_CONFIRMATION_CONFLICT",response.status);return "retrying";}
}

async function cancel(row:any,adapter:PlatformEInvoiceAdapter|undefined){
 if(!adapter){await finish(row,row.attemptNumber>=maxAttempts?"failed":"retrying","EINVOICE_CANCEL_ADAPTER_NOT_CONFIGURED",null);return "failed";}
 const payload={invoiceId:row.invoice_id,irn:row.irn,reason:row.cancel_reason,requestId:row.cancel_idempotency_key};
 let response:Response;
 try{response=await fetch(adapter.cancelEndpoint,{method:"POST",headers:{"content-type":"application/json","authorization":"Bearer "+adapter.bearerToken,
  "idempotency-key":row.cancel_idempotency_key},body:JSON.stringify(payload),signal:AbortSignal.timeout(Math.min(60000,Math.max(1000,adapter.timeoutMs??15000)))});}
 catch{await finish(row,row.attemptNumber>=maxAttempts?"failed":"retrying","EINVOICE_CANCEL_PROVIDER_UNAVAILABLE",null);return "retrying";}
 let raw="";try{raw=await response.text();}catch{}
 if(!response.ok){const retryable=response.status===408||response.status===409||response.status===429||response.status>=500;
  await finish(row,!retryable||row.attemptNumber>=maxAttempts?"failed":"retrying","EINVOICE_CANCEL_HTTP_"+response.status,response.status);return retryable?"retrying":"failed";}
 let result:any;try{result=JSON.parse(raw);}catch{await finish(row,row.attemptNumber>=maxAttempts?"failed":"retrying","EINVOICE_CANCEL_INVALID_JSON",response.status);return "retrying";}
 const eventId=typeof result.eventId==="string"?result.eventId.trim():"",reference=typeof result.cancellationReference==="string"?result.cancellationReference.trim():"",
  cancelledAt=typeof result.cancelledAt==="string"?new Date(result.cancelledAt):new Date(NaN);
 if(!eventId||!reference||!Number.isFinite(cancelledAt.getTime())){await finish(row,row.attemptNumber>=maxAttempts?"failed":"retrying","EINVOICE_CANCEL_RESPONSE_INCOMPLETE",response.status);return "retrying";}
 try{
  await sequelize.transaction(async tx=>{
   const event=await sequelize.query<any>("INSERT INTO platform.provider_webhook_events(provider_code,provider_event_id,payload_hash) "+
    "VALUES(:provider,:event,:hash) ON CONFLICT(provider_code,provider_event_id) DO NOTHING RETURNING id",
    {replacements:{provider:row.provider_code,event:eventId,hash:hash(raw)},type:QueryTypes.SELECT,transaction:tx});
   if(!event.length)fail("EINVOICE_CANCEL_EVENT_REPLAY_CONFLICT");
   await sequelize.query("UPDATE platform.subscription_einvoice_submissions SET status='cancelled',cancel_status='cancelled',"+
    "cancel_reference=:reference,cancelled_at=:cancelledAt,cancel_locked_at=NULL,cancel_last_error_code=NULL,updated_at=now() "+
    "WHERE id=:id AND status='submitted' AND cancel_status='pending'",
    {replacements:{reference,cancelledAt,id:row.id},transaction:tx});
   await sequelize.query("INSERT INTO platform.audit_events(actor_user_id,tenant_id,event_type,entity_type,entity_id,metadata) "+
    "SELECT :actor,i.tenant_id,'platform.einvoice_cancelled','subscription_einvoice_submission',:id,CAST(:meta AS jsonb) "+
    "FROM platform.subscription_invoices i WHERE i.id=:invoiceId",
    {replacements:{actor:row.cancel_requested_by,id:row.id,invoiceId:row.invoice_id,meta:JSON.stringify({reference,eventId,reason:row.cancel_reason})},transaction:tx});
  });
  await finish(row,"succeeded",null,response.status);return "cancelled";
 }catch{await finish(row,row.attemptNumber>=maxAttempts?"failed":"retrying","EINVOICE_CANCEL_CONFIRMATION_CONFLICT",response.status);return "retrying";}
}

export async function runPlatformEInvoiceAutomation(adapters:Record<string,PlatformEInvoiceAdapter>,batchSize=20){
 const batch=Math.min(100,Math.max(1,Math.trunc(batchSize)||20));
 const submissions=await claim("submit",batch);let submitted=0,submissionFailed=0,submissionRetrying=0;
 for(const row of submissions){const result=await submit(row,adapters[row.provider_code]);if(result==="submitted")submitted++;else if(result==="failed")submissionFailed++;else submissionRetrying++;}
 const cancellations=await claim("cancel",batch);let cancelled=0,cancellationFailed=0,cancellationRetrying=0;
 for(const row of cancellations){const result=await cancel(row,adapters[row.provider_code]);if(result==="cancelled")cancelled++;else if(result==="failed")cancellationFailed++;else cancellationRetrying++;}
 return {claimedSubmissions:submissions.length,submitted,submissionFailed,submissionRetrying,claimedCancellations:cancellations.length,cancelled,cancellationFailed,cancellationRetrying};
}
