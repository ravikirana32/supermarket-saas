import {createHash} from "node:crypto";
import {QueryTypes} from "sequelize";
import {sequelize} from "../db/index.js";
import {withTenantTransaction} from "../tenancy/context.js";
import {exportGstReturnPreparationPack} from "./gst-return-preparation-pack-service.js";
const fail=(code:string,statusCode=409):never=>{throw Object.assign(new Error(code),{statusCode});};
type ReturnType="GSTR-1"|"GSTR-3B";
async function currentPeriodSnapshot(tenantId:string,userId:string,input:{from:string;to:string;returnType:ReturnType}){
 const result=await exportGstReturnPreparationPack(tenantId,userId,{from:input.from,to:input.to});
 const snapshot=JSON.parse(result.content);delete snapshot.generatedAt;
 const readiness=input.returnType==="GSTR-1"?snapshot.readiness?.gstr1:snapshot.readiness?.gstr3b;
 if(!readiness)throw fail("GST_RETURN_PERIOD_READINESS_UNAVAILABLE",409);
 return {snapshot,readiness,sourcePackSha256:createHash("sha256").update(JSON.stringify(snapshot)).digest("hex")};
}
export async function getGstReturnPeriodReadiness(tenantId:string,userId:string,input:{from:string;to:string;returnType:ReturnType}){
 if(input.to<input.from||new Date(input.to).getTime()-new Date(input.from).getTime()>366*86400000)throw fail("GST_RETURN_PERIOD_REVIEW_RANGE_INVALID",400);
 const current=await currentPeriodSnapshot(tenantId,userId,input);
 return {returnType:input.returnType,from:input.from,to:input.to,sourcePackSha256:current.sourcePackSha256,
  blockers:current.readiness.blockers??[],warnings:current.snapshot.readiness.warnings??[],readiness:current.readiness,
  classification:"source_evidence_review_only_not_statutory_validation_or_filing"};
}
export async function createGstReturnPeriodReview(tenantId:string,userId:string,input:{from:string;to:string;returnType:ReturnType;acknowledgedWarnings:string[];acknowledgementNote:string;idempotencyKey:string}){
 if(input.to<input.from||new Date(input.to).getTime()-new Date(input.from).getTime()>366*86400000)throw fail("GST_RETURN_PERIOD_REVIEW_RANGE_INVALID",400);
 const key=input.idempotencyKey.trim(),note=input.acknowledgementNote.trim();
 if(key.length<8||key.length>160||note.length<10||note.length>500||!Array.isArray(input.acknowledgedWarnings))throw fail("GST_RETURN_PERIOD_REVIEW_INPUT_INVALID",400);
 const current=await currentPeriodSnapshot(tenantId,userId,input);
 const blockers=current.readiness.blockers??[],warnings=current.snapshot.readiness.warnings??[];
 if(blockers.length)throw fail("GST_RETURN_PERIOD_SOURCE_BLOCKED",409);
 const acknowledged=[...new Set(input.acknowledgedWarnings)].sort();
 const missing=warnings.filter((w:string)=>!acknowledged.includes(w)),unknown=acknowledged.filter((w:string)=>!warnings.includes(w));
 if(missing.length||unknown.length)throw fail("GST_RETURN_PERIOD_WARNING_ACKNOWLEDGEMENTS_INCOMPLETE",400);
 const fingerprint=createHash("sha256").update(JSON.stringify({from:input.from,to:input.to,returnType:input.returnType,sourcePackSha256:current.sourcePackSha256,acknowledgedWarnings:acknowledged,note})).digest("hex");
 return withTenantTransaction(tenantId,async tx=>{
  await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:lockKey,0))",{replacements:{lockKey:tenantId+":gst-return-period-review:"+key},transaction:tx});
  const existing=await sequelize.query<any>("SELECT id,request_fingerprint AS \"requestFingerprint\",source_pack_sha256 AS \"sourcePackSha256\",status FROM finance.gst_return_period_reviews WHERE tenant_id=:tenantId AND idempotency_key=:key FOR UPDATE",{replacements:{tenantId,key},type:QueryTypes.SELECT,transaction:tx});
  if(existing.length){if(existing[0].requestFingerprint!==fingerprint)throw fail("GST_RETURN_PERIOD_REVIEW_IDEMPOTENCY_CONFLICT",409);return {...existing[0],replayed:true};}
  const rows=await sequelize.query<any>(`INSERT INTO finance.gst_return_period_reviews(tenant_id,return_type,period_from,period_to,source_pack_sha256,source_pack_snapshot,acknowledged_warnings,acknowledgement_note,idempotency_key,request_fingerprint,requested_by)
   VALUES(:tenantId,:returnType,:from,:to,:sha,CAST(:snapshot AS jsonb),CAST(:warnings AS jsonb),:note,:key,:fingerprint,:userId)
   RETURNING id,return_type AS "returnType",period_from AS "from",period_to AS "to",source_pack_sha256 AS "sourcePackSha256",acknowledged_warnings AS "acknowledgedWarnings",status,created_at AS "createdAt"`,
   {replacements:{tenantId,returnType:input.returnType,from:input.from,to:input.to,sha:current.sourcePackSha256,snapshot:JSON.stringify(current.snapshot),warnings:JSON.stringify(acknowledged),note,key,fingerprint,userId},type:QueryTypes.SELECT,transaction:tx});
  await sequelize.query("INSERT INTO finance.gst_return_period_review_events(tenant_id,review_id,actor_user_id,event_type,metadata) VALUES(:tenantId,:id,:userId,'created',CAST(:metadata AS jsonb))",
   {replacements:{tenantId,id:rows[0].id,userId,metadata:JSON.stringify({returnType:input.returnType,from:input.from,to:input.to,sourcePackSha256:current.sourcePackSha256,acknowledgedWarnings:acknowledged})},transaction:tx});
  return {...rows[0],replayed:false};
 });
}
export async function listGstReturnPeriodReviews(tenantId:string,input:{from?:string;to?:string;returnType?:ReturnType;status?:"pending_review"|"approved"|"rejected"}={}){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT id,return_type AS "returnType",period_from AS "from",period_to AS "to",source_pack_sha256 AS "sourcePackSha256",
 acknowledged_warnings AS "acknowledgedWarnings",acknowledgement_note AS "acknowledgementNote",status,requested_by AS "requestedBy",reviewed_by AS "reviewedBy",reviewed_at AS "reviewedAt",review_note AS "reviewNote",created_at AS "createdAt"
 FROM finance.gst_return_period_reviews WHERE tenant_id=:tenantId AND (:fromDate IS NULL OR period_from>=CAST(:fromDate AS date)) AND (:toDate IS NULL OR period_to<=CAST(:toDate AS date))
 AND (:returnType IS NULL OR return_type=:returnType) AND (:status IS NULL OR status=:status)
 ORDER BY created_at DESC LIMIT 100`,{replacements:{tenantId,fromDate:input.from??null,toDate:input.to??null,returnType:input.returnType??null,status:input.status??null},type:QueryTypes.SELECT,transaction:tx}));
}
export async function reviewGstReturnPeriodReview(tenantId:string,userId:string,id:string,input:{decision:"approved"|"rejected";note:string}){
 const note=input.note.trim();if(note.length<5||note.length>500)throw fail("GST_RETURN_PERIOD_REVIEW_NOTE_REQUIRED",400);
 const currentRows=await withTenantTransaction(tenantId,tx=>sequelize.query<any>("SELECT return_type AS \"returnType\",period_from AS \"from\",period_to AS \"to\",source_pack_sha256 AS \"sourcePackSha256\",requested_by AS \"requestedBy\",status FROM finance.gst_return_period_reviews WHERE tenant_id=:tenantId AND id=:id",{replacements:{tenantId,id},type:QueryTypes.SELECT,transaction:tx}));
 if(!currentRows.length)throw fail("GST_RETURN_PERIOD_REVIEW_NOT_FOUND",404);
 const prior=currentRows[0];if(prior.requestedBy===userId)throw fail("GST_RETURN_PERIOD_REVIEW_MAKER_CANNOT_REVIEW",403);
 if(prior.status!=="pending_review")throw fail("GST_RETURN_PERIOD_REVIEW_NOT_PENDING",409);
 if(input.decision==="approved"){
  const latest=await currentPeriodSnapshot(tenantId,userId,{from:String(prior.from).slice(0,10),to:String(prior.to).slice(0,10),returnType:prior.returnType});
  if(latest.sourcePackSha256!==prior.sourcePackSha256)throw fail("GST_RETURN_PERIOD_SOURCE_CHANGED_REVIEW_AGAIN",409);
  if((latest.readiness.blockers??[]).length)throw fail("GST_RETURN_PERIOD_SOURCE_BLOCKED",409);
 }
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>("SELECT id,requested_by AS \"requestedBy\",status,source_pack_sha256 AS \"sourcePackSha256\" FROM finance.gst_return_period_reviews WHERE tenant_id=:tenantId AND id=:id FOR UPDATE",{replacements:{tenantId,id},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("GST_RETURN_PERIOD_REVIEW_NOT_FOUND",404);
  if(rows[0].requestedBy===userId)throw fail("GST_RETURN_PERIOD_REVIEW_MAKER_CANNOT_REVIEW",403);
  if(rows[0].status!=="pending_review")throw fail("GST_RETURN_PERIOD_REVIEW_NOT_PENDING",409);
  await sequelize.query("UPDATE finance.gst_return_period_reviews SET status=:decision,reviewed_by=:userId,reviewed_at=now(),review_note=:note,updated_at=now() WHERE tenant_id=:tenantId AND id=:id",
   {replacements:{tenantId,id,userId,decision:input.decision,note},transaction:tx});
  await sequelize.query("INSERT INTO finance.gst_return_period_review_events(tenant_id,review_id,actor_user_id,event_type,metadata) VALUES(:tenantId,:id,:userId,:event,CAST(:metadata AS jsonb))",
   {replacements:{tenantId,id,userId,event:input.decision,metadata:JSON.stringify({note,sourcePackSha256:rows[0].sourcePackSha256})},transaction:tx});
  return {reviewId:id,status:input.decision,sourcePackSha256:rows[0].sourcePackSha256};
 });
}
