import {createCipheriv,createHash,randomBytes,randomUUID} from "node:crypto";
import {QueryTypes} from "sequelize";
import {sequelize} from "../db/index.js";
import {withTenantTransaction} from "../tenancy/context.js";
import {exportGstReturnPreparationPack} from "./gst-return-preparation-pack-service.js";
const fail=(code:string,statusCode=409):never=>{throw Object.assign(new Error(code),{statusCode});};
function credentialKey(){
 const encoded=(process.env.GST_GSP_CREDENTIAL_ENCRYPTION_KEY??"").trim();
 if(!encoded)throw fail("GST_GSP_CREDENTIAL_ENCRYPTION_KEY_NOT_CONFIGURED",503);
 const key=Buffer.from(encoded,"base64");
 if(key.length!==32||key.toString("base64")!==encoded)throw fail("GST_GSP_CREDENTIAL_ENCRYPTION_KEY_MUST_BE_BASE64_32_BYTES",503);
 return key;
}
function validateBaseUrl(raw:string){
 let url:URL;try{url=new URL(raw);}catch{throw fail("GST_GSP_BASE_URL_INVALID",400);}
 if(url.protocol!=="https:"||url.username||url.password||url.search||url.hash||!url.hostname||url.hostname==="localhost"||url.hostname.endsWith(".local")||/^\d{1,3}(\.\d{1,3}){3}$/.test(url.hostname))
  throw fail("GST_GSP_BASE_URL_MUST_BE_PUBLIC_HTTPS_ORIGIN",400);
 return url.toString().replace(/\/$/,"");
}
function encryptCredentials(tenantId:string,id:string,clientId:string,clientSecret:string){
 const key=credentialKey(),iv=randomBytes(12),cipher=createCipheriv("aes-256-gcm",key,iv);
 cipher.setAAD(Buffer.from("gst-gsp-credentials:v1:"+tenantId+":"+id));
 const ciphertext=Buffer.concat([cipher.update(JSON.stringify({clientId,clientSecret}),"utf8"),cipher.final()]);
 return {ciphertext,iv,tag:cipher.getAuthTag()};
}
function maskClientId(value:string){return value.length<7?"*".repeat(value.length):value.slice(0,3)+"*".repeat(Math.min(16,value.length-5))+value.slice(-2);}
export async function createGstGspConnector(tenantId:string,userId:string,input:{providerCode:string;displayName:string;baseUrl:string;apiVersion?:string|null;clientId:string;clientSecret:string}){
 const provider=input.providerCode.trim().toLowerCase(),name=input.displayName.trim(),baseUrl=validateBaseUrl(input.baseUrl);
 if(!/^[a-z][a-z0-9_-]{1,39}$/.test(provider)||name.length<3||name.length>120||input.clientId.trim().length<3||input.clientId.length>240||input.clientSecret.length<12||input.clientSecret.length>1000)
  throw fail("GST_GSP_CONNECTOR_INPUT_INVALID",400);
 const id=randomUUID(),encrypted=encryptCredentials(tenantId,id,input.clientId,input.clientSecret);
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`INSERT INTO finance.gst_gsp_connector_configs(id,tenant_id,provider_code,display_name,base_url,api_version,client_id_masked,credentials_ciphertext,credentials_iv,credentials_auth_tag,created_by)
   VALUES(:id,:tenantId,:provider,:name,:baseUrl,:apiVersion,:masked,:ciphertext,:iv,:tag,:userId)
   RETURNING id,provider_code AS "providerCode",display_name AS "displayName",base_url AS "baseUrl",api_version AS "apiVersion",client_id_masked AS "clientIdMasked",status,created_at AS "createdAt"`,
   {replacements:{id,tenantId,provider,name,baseUrl,apiVersion:input.apiVersion?.trim()||null,masked:maskClientId(input.clientId),ciphertext:encrypted.ciphertext,iv:encrypted.iv,tag:encrypted.tag,userId},type:QueryTypes.SELECT,transaction:tx});
  await sequelize.query(`INSERT INTO finance.gst_gsp_connector_events(tenant_id,connector_id,actor_user_id,event_type,metadata) VALUES(:tenantId,:id,:userId,'created',CAST(:metadata AS jsonb))`,
   {replacements:{tenantId,id,userId,metadata:JSON.stringify({providerCode:provider,baseUrl,clientIdMasked:maskClientId(input.clientId),credentialsEncrypted:true})},transaction:tx});
  return rows[0];
 });
}
export async function listGstGspConnectors(tenantId:string){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT id,provider_code AS "providerCode",display_name AS "displayName",base_url AS "baseUrl",api_version AS "apiVersion",client_id_masked AS "clientIdMasked",status,created_at AS "createdAt",reviewed_at AS "reviewedAt",review_note AS "reviewNote" FROM finance.gst_gsp_connector_configs WHERE tenant_id=:tenantId ORDER BY created_at DESC LIMIT 50`,{replacements:{tenantId},type:QueryTypes.SELECT,transaction:tx}));
}
export async function reviewGstGspConnector(tenantId:string,userId:string,id:string,input:{decision:"approved"|"rejected";note:string}){
 if(input.note.trim().length<5)throw fail("GST_GSP_CONNECTOR_REVIEW_NOTE_REQUIRED",400);
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>("SELECT id,created_by AS \"createdBy\",status,provider_code AS \"providerCode\" FROM finance.gst_gsp_connector_configs WHERE tenant_id=:tenantId AND id=:id FOR UPDATE",{replacements:{tenantId,id},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("GST_GSP_CONNECTOR_NOT_FOUND",404);
  if(rows[0].createdBy===userId)throw fail("GST_GSP_CONNECTOR_MAKER_CANNOT_REVIEW",403);
  if(rows[0].status!=="pending_review")throw fail("GST_GSP_CONNECTOR_NOT_PENDING",409);
  await sequelize.query("UPDATE finance.gst_gsp_connector_configs SET status=:decision,reviewed_by=:userId,reviewed_at=now(),review_note=:note,updated_at=now() WHERE tenant_id=:tenantId AND id=:id",
   {replacements:{tenantId,id,userId,decision:input.decision,note:input.note.trim()},transaction:tx});
  await sequelize.query("INSERT INTO finance.gst_gsp_connector_events(tenant_id,connector_id,actor_user_id,event_type,metadata) VALUES(:tenantId,:id,:userId,:event,CAST(:metadata AS jsonb))",
   {replacements:{tenantId,id,userId,event:input.decision,metadata:JSON.stringify({note:input.note.trim()})},transaction:tx});
  return {connectorId:id,status:input.decision,transportEnabled:false};
 });
}
export async function disableGstGspConnector(tenantId:string,userId:string,id:string,note:string){
 if(note.trim().length<5)throw fail("GST_GSP_CONNECTOR_DISABLE_NOTE_REQUIRED",400);
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>("SELECT id,created_by AS \"createdBy\",status FROM finance.gst_gsp_connector_configs WHERE tenant_id=:tenantId AND id=:id FOR UPDATE",{replacements:{tenantId,id},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("GST_GSP_CONNECTOR_NOT_FOUND",404);
  if(rows[0].status!=="approved")throw fail("GST_GSP_CONNECTOR_NOT_APPROVED",409);
  if(rows[0].createdBy===userId)throw fail("GST_GSP_CONNECTOR_MAKER_CANNOT_DISABLE",403);
  await sequelize.query("UPDATE finance.gst_gsp_connector_configs SET status='disabled',reviewed_by=:userId,reviewed_at=now(),review_note=:note,updated_at=now() WHERE tenant_id=:tenantId AND id=:id",
   {replacements:{tenantId,id,userId,note:note.trim()},transaction:tx});
  await sequelize.query("INSERT INTO finance.gst_gsp_connector_events(tenant_id,connector_id,actor_user_id,event_type,metadata) VALUES(:tenantId,:id,:userId,'disabled',CAST(:metadata AS jsonb))",
   {replacements:{tenantId,id,userId,metadata:JSON.stringify({note:note.trim()})},transaction:tx});
  return {connectorId:id,status:"disabled",transportEnabled:false};
 });
}
export async function createGstReturnSubmission(tenantId:string,userId:string,input:{connectorId:string;returnType:"GSTR-1"|"GSTR-3B";from:string;to:string;idempotencyKey:string}){
 if(input.to<input.from||new Date(input.to).getTime()-new Date(input.from).getTime()>366*86400000)throw fail("GST_RETURN_SUBMISSION_PERIOD_INVALID",400);
 if(input.idempotencyKey.trim().length<8||input.idempotencyKey.length>160)throw fail("GST_RETURN_SUBMISSION_IDEMPOTENCY_KEY_INVALID",400);
 const config=await withTenantTransaction(tenantId,async tx=>sequelize.query<any>("SELECT id FROM finance.gst_gsp_connector_configs WHERE tenant_id=:tenantId AND id=:id AND status='approved'",{replacements:{tenantId,id:input.connectorId},type:QueryTypes.SELECT,transaction:tx}));
 if(!config.length)throw fail("GST_GSP_APPROVED_CONNECTOR_REQUIRED",409);
 const packResult=await exportGstReturnPreparationPack(tenantId,userId,{from:input.from,to:input.to});
 const snapshot=JSON.parse(packResult.content);
 delete snapshot.generatedAt;
 const readiness=input.returnType==="GSTR-1"?snapshot.readiness?.gstr1:snapshot.readiness?.gstr3b;
 if(!readiness||readiness.blockers?.length)throw fail("GST_RETURN_SOURCE_READINESS_BLOCKED",409);
 const normalizedSourcePackSha256=createHash("sha256").update(JSON.stringify(snapshot)).digest("hex");
 const payload={schemaVersion:snapshot.schemaVersion,returnType:input.returnType,period:snapshot.period,readiness:snapshot.readiness,sourcePackSha256:normalizedSourcePackSha256,sourcePack:snapshot};
 const payloadJson=JSON.stringify(payload),payloadSha=createHash("sha256").update(payloadJson).digest("hex");
 const fingerprint=createHash("sha256").update(JSON.stringify({connectorId:input.connectorId,returnType:input.returnType,from:input.from,to:input.to,payloadSha})).digest("hex");
 return withTenantTransaction(tenantId,async tx=>{
  const existing=await sequelize.query<any>("SELECT id,request_fingerprint AS \"requestFingerprint\",status,payload_sha256 AS \"payloadSha256\" FROM finance.gst_return_submissions WHERE tenant_id=:tenantId AND idempotency_key=:key FOR UPDATE",{replacements:{tenantId,key:input.idempotencyKey.trim()},type:QueryTypes.SELECT,transaction:tx});
  if(existing.length){if(existing[0].requestFingerprint!==fingerprint)throw fail("GST_RETURN_SUBMISSION_IDEMPOTENCY_CONFLICT",409);return {...existing[0],replayed:true,transportEnabled:false};}
  const activeConnector=await sequelize.query<any>("SELECT id FROM finance.gst_gsp_connector_configs WHERE tenant_id=:tenantId AND id=:connectorId AND status='approved' FOR SHARE",{replacements:{tenantId,connectorId:input.connectorId},type:QueryTypes.SELECT,transaction:tx});
  if(!activeConnector.length)throw fail("GST_GSP_APPROVED_CONNECTOR_REQUIRED",409);
  const periodReview=await sequelize.query<any>("SELECT id FROM finance.gst_return_period_reviews WHERE tenant_id=:tenantId AND return_type=:returnType AND period_from=:from AND period_to=:to AND source_pack_sha256=:sourceSha AND status='approved' FOR SHARE",{replacements:{tenantId,returnType:input.returnType,from:input.from,to:input.to,sourceSha:normalizedSourcePackSha256},type:QueryTypes.SELECT,transaction:tx});
  if(!periodReview.length)throw fail("GST_RETURN_PERIOD_REVIEW_APPROVAL_REQUIRED",409);
  const rows=await sequelize.query<any>(`INSERT INTO finance.gst_return_submissions(tenant_id,connector_id,period_review_id,return_type,period_from,period_to,payload_snapshot,payload_sha256,idempotency_key,request_fingerprint,requested_by)
   VALUES(:tenantId,:connectorId,:periodReviewId,:returnType,:from,:to,CAST(:snapshot AS jsonb),:payloadSha,:key,:fingerprint,:userId)
   RETURNING id,period_review_id AS "periodReviewId",return_type AS "returnType",period_from AS "from",period_to AS "to",payload_sha256 AS "payloadSha256",status,transport_status AS "transportStatus",created_at AS "createdAt"`,
   {replacements:{tenantId,connectorId:input.connectorId,periodReviewId:periodReview[0].id,returnType:input.returnType,from:input.from,to:input.to,snapshot:payloadJson,payloadSha,key:input.idempotencyKey.trim(),fingerprint,userId},type:QueryTypes.SELECT,transaction:tx});
  await sequelize.query("INSERT INTO finance.gst_return_submission_events(tenant_id,submission_id,actor_user_id,event_type,metadata) VALUES(:tenantId,:id,:userId,'prepared',CAST(:metadata AS jsonb))",
   {replacements:{tenantId,id:rows[0].id,userId,metadata:JSON.stringify({returnType:input.returnType,from:input.from,to:input.to,payloadSha256:payloadSha,sourcePackSha256:normalizedSourcePackSha256,periodReviewId:periodReview[0].id,transportStatus:"disabled"})},transaction:tx});
  return {...rows[0],replayed:false,transportEnabled:false};
 });
}
export async function listGstReturnSubmissions(tenantId:string){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT s.id,s.period_review_id AS "periodReviewId",s.return_type AS "returnType",s.period_from AS "from",s.period_to AS "to",s.payload_sha256 AS "payloadSha256",s.status,s.transport_status AS "transportStatus",s.requested_by AS "requestedBy",s.reviewed_by AS "reviewedBy",s.reviewed_at AS "reviewedAt",s.review_note AS "reviewNote",s.created_at AS "createdAt",c.display_name AS "connectorName",c.provider_code AS "providerCode"
 FROM finance.gst_return_submissions s JOIN finance.gst_gsp_connector_configs c ON c.id=s.connector_id AND c.tenant_id=s.tenant_id
 WHERE s.tenant_id=:tenantId ORDER BY s.created_at DESC LIMIT 100`,{replacements:{tenantId},type:QueryTypes.SELECT,transaction:tx}));
}
export async function reviewGstReturnSubmission(tenantId:string,userId:string,id:string,input:{decision:"approved_waiting_transport"|"rejected";note:string}){
 if(input.note.trim().length<5)throw fail("GST_RETURN_SUBMISSION_REVIEW_NOTE_REQUIRED",400);
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>("SELECT id,requested_by AS \"requestedBy\",status,payload_sha256 AS \"payloadSha256\" FROM finance.gst_return_submissions WHERE tenant_id=:tenantId AND id=:id FOR UPDATE",{replacements:{tenantId,id},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("GST_RETURN_SUBMISSION_NOT_FOUND",404);
  if(rows[0].requestedBy===userId)throw fail("GST_RETURN_SUBMISSION_MAKER_CANNOT_REVIEW",403);
  if(rows[0].status!=="pending_review")throw fail("GST_RETURN_SUBMISSION_NOT_PENDING",409);
  if(input.decision==="approved_waiting_transport"){
   const connector=await sequelize.query<any>("SELECT c.id FROM finance.gst_gsp_connector_configs c JOIN finance.gst_return_submissions s ON s.connector_id=c.id AND s.tenant_id=c.tenant_id WHERE s.tenant_id=:tenantId AND s.id=:id AND c.status='approved' FOR SHARE OF c",{replacements:{tenantId,id},type:QueryTypes.SELECT,transaction:tx});
   if(!connector.length)throw fail("GST_GSP_APPROVED_CONNECTOR_REQUIRED",409);
  }
  await sequelize.query("UPDATE finance.gst_return_submissions SET status=:decision,reviewed_by=:userId,reviewed_at=now(),review_note=:note,updated_at=now() WHERE tenant_id=:tenantId AND id=:id",
   {replacements:{tenantId,id,userId,decision:input.decision,note:input.note.trim()},transaction:tx});
  await sequelize.query("INSERT INTO finance.gst_return_submission_events(tenant_id,submission_id,actor_user_id,event_type,metadata) VALUES(:tenantId,:id,:userId,:event,CAST(:metadata AS jsonb))",
   {replacements:{tenantId,id,userId,event:input.decision==="rejected"?"rejected":"approved",metadata:JSON.stringify({note:input.note.trim(),transportStatus:"disabled",payloadSha256:rows[0].payloadSha256})},transaction:tx});
  return {submissionId:id,status:input.decision,transportEnabled:false};
 });
}

export async function createGstReturnSubmissionReceipt(tenantId:string,userId:string,submissionId:string,input:{providerReference:string;acknowledgementNumber?:string|null;acknowledgementDate?:string|null;providerStatus:"accepted"|"rejected"|"processing"|"unknown";responseSha256:string;evidenceReference:string;operatorNote:string;idempotencyKey:string}){
 const providerReference=input.providerReference.trim(),evidence=input.evidenceReference.trim(),note=input.operatorNote.trim(),responseSha=input.responseSha256.trim().toLowerCase(),key=input.idempotencyKey.trim();
 if(providerReference.length<3||providerReference.length>160||evidence.length<4||evidence.length>240||note.length<5||note.length>500||! /^[0-9a-f]{64}$/.test(responseSha)||key.length<8||key.length>160)
  throw fail("GST_RETURN_PROVIDER_RECEIPT_INPUT_INVALID",400);
 const fingerprint=createHash("sha256").update(JSON.stringify({submissionId,providerReference,acknowledgementNumber:input.acknowledgementNumber??null,acknowledgementDate:input.acknowledgementDate??null,providerStatus:input.providerStatus,responseSha,evidence,note})).digest("hex");
 return withTenantTransaction(tenantId,async tx=>{
  const existing=await sequelize.query<any>("SELECT id,request_fingerprint AS \"requestFingerprint\",status FROM finance.gst_return_submission_receipts WHERE tenant_id=:tenantId AND idempotency_key=:key FOR UPDATE",{replacements:{tenantId,key},type:QueryTypes.SELECT,transaction:tx});
  if(existing.length){if(existing[0].requestFingerprint!==fingerprint)throw fail("GST_RETURN_PROVIDER_RECEIPT_IDEMPOTENCY_CONFLICT",409);return {...existing[0],replayed:true,externalStatusVerified:false};}
  const submissions=await sequelize.query<any>("SELECT id,status FROM finance.gst_return_submissions WHERE tenant_id=:tenantId AND id=:submissionId FOR SHARE",{replacements:{tenantId,submissionId},type:QueryTypes.SELECT,transaction:tx});
  if(!submissions.length)throw fail("GST_RETURN_SUBMISSION_NOT_FOUND",404);
  if(submissions[0].status!=="approved_waiting_transport")throw fail("GST_RETURN_SUBMISSION_NOT_APPROVED_FOR_EXTERNAL_HANDOFF",409);
  const rows=await sequelize.query<any>(`INSERT INTO finance.gst_return_submission_receipts(tenant_id,submission_id,provider_reference,acknowledgement_number,acknowledgement_date,provider_status,response_sha256,evidence_reference,operator_note,idempotency_key,request_fingerprint,submitted_by)
   VALUES(:tenantId,:submissionId,:providerReference,:ackNumber,:ackDate,:providerStatus,:responseSha,:evidence,:note,:key,:fingerprint,:userId)
   RETURNING id,submission_id AS "submissionId",provider_reference AS "providerReference",acknowledgement_number AS "acknowledgementNumber",acknowledgement_date AS "acknowledgementDate",provider_status AS "providerStatus",response_sha256 AS "responseSha256",evidence_reference AS "evidenceReference",status,created_at AS "createdAt"`,
   {replacements:{tenantId,submissionId,providerReference,ackNumber:input.acknowledgementNumber?.trim()||null,ackDate:input.acknowledgementDate??null,providerStatus:input.providerStatus,responseSha,evidence,note,key,fingerprint,userId},type:QueryTypes.SELECT,transaction:tx});
  await sequelize.query("INSERT INTO finance.gst_return_submission_receipt_events(tenant_id,receipt_id,actor_user_id,event_type,metadata) VALUES(:tenantId,:id,:userId,'captured',CAST(:metadata AS jsonb))",
   {replacements:{tenantId,id:rows[0].id,userId,metadata:JSON.stringify({providerReference,providerStatus:input.providerStatus,responseSha256:responseSha,evidenceReference:evidence,verificationLevel:"manual_unverified"})},transaction:tx});
  return {...rows[0],replayed:false,externalStatusVerified:false};
 });
}
export async function listGstReturnSubmissionReceipts(tenantId:string,submissionId?:string){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT r.id,r.submission_id AS "submissionId",s.return_type AS "returnType",s.period_from AS "periodFrom",s.period_to AS "periodTo",
 r.provider_reference AS "providerReference",r.acknowledgement_number AS "acknowledgementNumber",r.acknowledgement_date AS "acknowledgementDate",
 r.provider_status AS "providerStatus",r.response_sha256 AS "responseSha256",r.evidence_reference AS "evidenceReference",r.operator_note AS "operatorNote",
 r.status,r.submitted_by AS "submittedBy",r.reviewed_by AS "reviewedBy",r.reviewed_at AS "reviewedAt",r.review_note AS "reviewNote",r.created_at AS "createdAt",
 'manual_unverified' AS "verificationLevel"
 FROM finance.gst_return_submission_receipts r JOIN finance.gst_return_submissions s ON s.id=r.submission_id AND s.tenant_id=r.tenant_id
 WHERE r.tenant_id=:tenantId AND (:submissionId IS NULL OR r.submission_id=:submissionId) ORDER BY r.created_at DESC LIMIT 200`,
 {replacements:{tenantId,submissionId:submissionId??null},type:QueryTypes.SELECT,transaction:tx}));
}
export async function reviewGstReturnSubmissionReceipt(tenantId:string,userId:string,id:string,input:{decision:"recorded_unverified"|"rejected";note:string}){
 if(input.note.trim().length<5)throw fail("GST_RETURN_PROVIDER_RECEIPT_REVIEW_NOTE_REQUIRED",400);
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>("SELECT id,submitted_by AS \"submittedBy\",status,response_sha256 AS \"responseSha256\",provider_status AS \"providerStatus\" FROM finance.gst_return_submission_receipts WHERE tenant_id=:tenantId AND id=:id FOR UPDATE",{replacements:{tenantId,id},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("GST_RETURN_PROVIDER_RECEIPT_NOT_FOUND",404);
  if(rows[0].submittedBy===userId)throw fail("GST_RETURN_PROVIDER_RECEIPT_MAKER_CANNOT_REVIEW",403);
  if(rows[0].status!=="pending_review")throw fail("GST_RETURN_PROVIDER_RECEIPT_NOT_PENDING",409);
  await sequelize.query("UPDATE finance.gst_return_submission_receipts SET status=:decision,reviewed_by=:userId,reviewed_at=now(),review_note=:note,updated_at=now() WHERE tenant_id=:tenantId AND id=:id",
   {replacements:{tenantId,id,userId,decision:input.decision,note:input.note.trim()},transaction:tx});
  await sequelize.query("INSERT INTO finance.gst_return_submission_receipt_events(tenant_id,receipt_id,actor_user_id,event_type,metadata) VALUES(:tenantId,:id,:userId,:event,CAST(:metadata AS jsonb))",
   {replacements:{tenantId,id,userId,event:input.decision==="rejected"?"rejected":"reviewed_unverified",metadata:JSON.stringify({note:input.note.trim(),providerStatus:rows[0].providerStatus,responseSha256:rows[0].responseSha256,verificationLevel:"manual_unverified"})},transaction:tx});
  return {receiptId:id,status:input.decision,externalStatusVerified:false};
 });
}
