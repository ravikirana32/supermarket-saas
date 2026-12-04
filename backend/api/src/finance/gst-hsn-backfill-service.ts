import {QueryTypes} from "sequelize";
import {sequelize} from "../db/index.js";
import {withTenantTransaction} from "../tenancy/context.js";
const fail=(code:string,statusCode=409)=>Object.assign(new Error(code),{statusCode});
function validateRange(from:string,to:string){
 if(to<from)throw fail("INVALID_DATE_RANGE",400);
 const a=new Date(from+"T00:00:00Z").getTime(),b=new Date(to+"T00:00:00Z").getTime();
 if(!Number.isFinite(a)||!Number.isFinite(b)||b-a>366*86400000)throw fail("GST_HSN_BACKFILL_MAX_RANGE_366_DAYS",400);
}
async function candidates(tenantId:string,fromDate:string,toDate:string,tx:any){
 return sequelize.query<any>(`SELECT * FROM (
  SELECT 'pos'::text AS source_type,bl.id AS line_id,v.product_id,p.hsn_sac_code AS proposed_code,
   b.bill_number AS document_number,b.posted_at::date AS document_date,bl.line_number
  FROM billing.bill_lines bl JOIN billing.bills b ON b.id=bl.bill_id AND b.tenant_id=bl.tenant_id
  JOIN catalogue.product_variants v ON v.id=bl.variant_id AND v.tenant_id=bl.tenant_id
  JOIN catalogue.products p ON p.id=v.product_id AND p.tenant_id=v.tenant_id
  WHERE bl.tenant_id=:tenantId AND bl.hsn_sac_code IS NULL AND p.hsn_sac_code IS NOT NULL
   AND b.status IN ('posted','partially_refunded','refunded')
   AND b.posted_at::date BETWEEN CAST(:fromDate AS date) AND CAST(:toDate AS date)
  UNION ALL
  SELECT 'ecommerce'::text,ol.id,v.product_id,p.hsn_sac_code,o.order_number,o.placed_at::date,ol.line_number
  FROM commerce.order_lines ol JOIN commerce.orders o ON o.id=ol.order_id AND o.tenant_id=ol.tenant_id
  JOIN catalogue.product_variants v ON v.id=ol.variant_id AND v.tenant_id=ol.tenant_id
  JOIN catalogue.products p ON p.id=v.product_id AND p.tenant_id=v.tenant_id
  WHERE ol.tenant_id=:tenantId AND ol.hsn_sac_code IS NULL AND p.hsn_sac_code IS NOT NULL
   AND o.status='completed' AND o.payment_status IN ('paid','refunded')
   AND o.placed_at::date BETWEEN CAST(:fromDate AS date) AND CAST(:toDate AS date)
 ) eligible ORDER BY document_date,document_number,line_number,source_type LIMIT 1001`,
 {replacements:{tenantId,fromDate,toDate},type:QueryTypes.SELECT,transaction:tx});
}
export async function previewGstHsnBackfill(tenantId:string,input:{fromDate:string;toDate:string}){
 validateRange(input.fromDate,input.toDate);
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await candidates(tenantId,input.fromDate,input.toDate,tx);
  if(rows.length>1000)throw fail("GST_HSN_BACKFILL_CANDIDATE_LIMIT_EXCEEDED",413);
  return {fromDate:input.fromDate,toDate:input.toDate,candidateCount:rows.length,
   posCount:rows.filter(r=>r.source_type==="pos").length,ecommerceCount:rows.filter(r=>r.source_type==="ecommerce").length,
   items:rows.slice(0,250).map(r=>({sourceType:r.source_type,lineId:r.line_id,productId:r.product_id,proposedCode:r.proposed_code,documentNumber:r.document_number,documentDate:r.document_date,lineNumber:r.line_number})),
   source:"current_catalogue_product_code_operator_must_confirm_historical_applicability"};
 });
}
export async function createGstHsnBackfillRequest(tenantId:string,userId:string,input:{fromDate:string;toDate:string;reason:string}){
 validateRange(input.fromDate,input.toDate);const reason=input.reason.trim();if(reason.length<5)throw fail("GST_HSN_BACKFILL_REASON_REQUIRED",400);
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await candidates(tenantId,input.fromDate,input.toDate,tx);
  if(rows.length>1000)throw fail("GST_HSN_BACKFILL_CANDIDATE_LIMIT_EXCEEDED",413);
  if(!rows.length)throw fail("GST_HSN_BACKFILL_NO_CANDIDATES",409);
  const request=await sequelize.query<any>(`INSERT INTO finance.gst_hsn_backfill_requests(tenant_id,from_date,to_date,reason,candidate_count,requested_by)
   VALUES(:tenantId,:fromDate,:toDate,:reason,:count,:userId)
   RETURNING id,status,candidate_count AS "candidateCount",created_at AS "createdAt"`,
   {replacements:{tenantId,fromDate:input.fromDate,toDate:input.toDate,reason,count:rows.length,userId},type:QueryTypes.SELECT,transaction:tx});
  for(const r of rows)await sequelize.query(`INSERT INTO finance.gst_hsn_backfill_items(tenant_id,request_id,source_type,line_id,product_id,proposed_code)
   VALUES(:tenantId,:requestId,:sourceType,:lineId,:productId,:code)`,
   {replacements:{tenantId,requestId:request[0].id,sourceType:r.source_type,lineId:r.line_id,productId:r.product_id,code:r.proposed_code},transaction:tx});
  await sequelize.query(`INSERT INTO finance.gst_hsn_backfill_events(tenant_id,request_id,actor_user_id,event_type,metadata)
   VALUES(:tenantId,:requestId,:userId,'requested',CAST(:metadata AS jsonb))`,
   {replacements:{tenantId,requestId:request[0].id,userId,metadata:JSON.stringify({candidateCount:rows.length,fromDate:input.fromDate,toDate:input.toDate,reason})},transaction:tx});
  return request[0];
 });
}
export async function reviewGstHsnBackfillRequest(tenantId:string,userId:string,requestId:string,input:{decision:"approved"|"rejected";note:string}){
 const note=input.note.trim();if(note.length<5)throw fail("GST_HSN_BACKFILL_REVIEW_NOTE_REQUIRED",400);
 return withTenantTransaction(tenantId,async tx=>{
  const requests=await sequelize.query<any>(`SELECT id,requested_by AS "requestedBy",candidate_count AS "candidateCount",status
   FROM finance.gst_hsn_backfill_requests WHERE tenant_id=:tenantId AND id=:requestId FOR UPDATE`,
   {replacements:{tenantId,requestId},type:QueryTypes.SELECT,transaction:tx});
  if(!requests.length)throw fail("GST_HSN_BACKFILL_REQUEST_NOT_FOUND",404);
  const request=requests[0];if(request.requestedBy===userId)throw fail("GST_HSN_BACKFILL_MAKER_CANNOT_REVIEW",403);
  if(request.status!=="pending")throw fail("GST_HSN_BACKFILL_REQUEST_NOT_PENDING",409);
  const items=await sequelize.query<any>(`SELECT source_type AS "sourceType",line_id AS "lineId",proposed_code AS "proposedCode"
   FROM finance.gst_hsn_backfill_items WHERE tenant_id=:tenantId AND request_id=:requestId ORDER BY source_type,line_id FOR UPDATE`,
   {replacements:{tenantId,requestId},type:QueryTypes.SELECT,transaction:tx});
  if(items.length!==Number(request.candidateCount))throw fail("GST_HSN_BACKFILL_ITEM_COUNT_MISMATCH",409);
  let updated=0;
  if(input.decision==="approved"){
   const pos=await sequelize.query<any>(`UPDATE billing.bill_lines bl SET hsn_sac_code=i.proposed_code,hsn_sac_source='catalogue_backfill_reviewed'
    FROM finance.gst_hsn_backfill_items i JOIN catalogue.product_variants v ON v.id=i.product_id AND v.tenant_id=i.tenant_id
    WHERE false`,{replacements:{tenantId,requestId},type:QueryTypes.SELECT,transaction:tx});
   void pos;
   const posRows=await sequelize.query<any>(`UPDATE billing.bill_lines bl SET hsn_sac_code=i.proposed_code,hsn_sac_source='catalogue_backfill_reviewed'
    FROM finance.gst_hsn_backfill_items i
    JOIN catalogue.product_variants v ON v.tenant_id=i.tenant_id AND v.product_id=i.product_id
    JOIN catalogue.products p ON p.tenant_id=v.tenant_id AND p.id=v.product_id AND p.hsn_sac_code=i.proposed_code
    WHERE i.tenant_id=:tenantId AND i.request_id=:requestId AND i.source_type='pos'
     AND bl.tenant_id=:tenantId AND bl.id=i.line_id AND bl.variant_id=v.id AND bl.hsn_sac_code IS NULL
    RETURNING bl.id`,{replacements:{tenantId,requestId},type:QueryTypes.UPDATE,transaction:tx});
   const commerceRows=await sequelize.query<any>(`UPDATE commerce.order_lines ol SET hsn_sac_code=i.proposed_code,hsn_sac_source='catalogue_backfill_reviewed'
    FROM finance.gst_hsn_backfill_items i
    JOIN catalogue.product_variants v ON v.tenant_id=i.tenant_id AND v.product_id=i.product_id
    JOIN catalogue.products p ON p.tenant_id=v.tenant_id AND p.id=v.product_id AND p.hsn_sac_code=i.proposed_code
    WHERE i.tenant_id=:tenantId AND i.request_id=:requestId AND i.source_type='ecommerce'
     AND ol.tenant_id=:tenantId AND ol.id=i.line_id AND ol.variant_id=v.id AND ol.hsn_sac_code IS NULL
    RETURNING ol.id`,{replacements:{tenantId,requestId},type:QueryTypes.UPDATE,transaction:tx});
   updated=posRows.length+commerceRows.length;
   if(updated!==items.length)throw fail("GST_HSN_BACKFILL_SOURCE_CHANGED_REVIEW_REQUIRED",409);
  }
  await sequelize.query(`UPDATE finance.gst_hsn_backfill_requests SET status=:status,reviewed_by=:userId,reviewed_at=now(),review_note=:note
   WHERE tenant_id=:tenantId AND id=:requestId`,
   {replacements:{tenantId,requestId,userId,status:input.decision,note},transaction:tx});
  await sequelize.query(`INSERT INTO finance.gst_hsn_backfill_events(tenant_id,request_id,actor_user_id,event_type,metadata)
   VALUES(:tenantId,:requestId,:userId,:event,CAST(:metadata AS jsonb))`,
   {replacements:{tenantId,requestId,userId,event:input.decision,metadata:JSON.stringify({note,updatedLineCount:updated})},transaction:tx});
  return {requestId,status:input.decision,updatedLineCount:updated};
 });
}
export async function listGstHsnBackfillRequests(tenantId:string){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT r.id,r.from_date AS "fromDate",r.to_date AS "toDate",r.reason,r.status,
  r.candidate_count AS "candidateCount",r.requested_by AS "requestedBy",r.reviewed_by AS "reviewedBy",r.reviewed_at AS "reviewedAt",
  r.review_note AS "reviewNote",r.created_at AS "createdAt"
  FROM finance.gst_hsn_backfill_requests r WHERE r.tenant_id=:tenantId ORDER BY r.created_at DESC LIMIT 100`,
  {replacements:{tenantId},type:QueryTypes.SELECT,transaction:tx}));
}
