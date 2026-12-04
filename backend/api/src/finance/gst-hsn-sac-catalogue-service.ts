import {QueryTypes} from "sequelize";
import {sequelize} from "../db/index.js";
import {withTenantTransaction} from "../tenancy/context.js";
const fail=(code:string,statusCode=409):never=>{throw Object.assign(new Error(code),{statusCode});};
type CatalogueInput={classificationType:"hsn"|"sac";code:string;description:string;uqcCode?:string|null;effectiveFrom:string;effectiveTo?:string|null;sourceAuthority:"cbic"|"gstn"|"nic"|"other";sourceReference:string};
export async function createGstHsnSacCatalogueEntry(tenantId:string,userId:string,input:CatalogueInput){
 const code=input.code.trim(),description=input.description.trim(),uqc=input.uqcCode?.trim().toUpperCase()||null,source=input.sourceReference.trim();
 if(!/^[0-9]{4}([0-9]{2}([0-9]{2})?)?$/.test(code)||description.length<3||description.length>300||uqc&&!/^[A-Z0-9]{2,12}$/.test(uqc)||input.effectiveTo&&input.effectiveTo<input.effectiveFrom||source.length<4||source.length>240)
  throw fail("GST_HSN_SAC_CATALOGUE_INPUT_INVALID",400);
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`INSERT INTO finance.gst_hsn_sac_catalogue(tenant_id,classification_type,code,description,uqc_code,effective_from,effective_to,source_authority,source_reference,requested_by)
   VALUES(:tenantId,:type,:code,:description,:uqc,:from,:to,:authority,:source,:userId)
   RETURNING id,classification_type AS "classificationType",code,description,uqc_code AS "uqcCode",effective_from AS "effectiveFrom",effective_to AS "effectiveTo",source_authority AS "sourceAuthority",source_reference AS "sourceReference",status,created_at AS "createdAt"`,
   {replacements:{tenantId,type:input.classificationType,code,description,uqc,from:input.effectiveFrom,to:input.effectiveTo??null,authority:input.sourceAuthority,source,userId},type:QueryTypes.SELECT,transaction:tx});
  await sequelize.query("INSERT INTO finance.gst_hsn_sac_catalogue_events(tenant_id,catalogue_id,actor_user_id,event_type,metadata) VALUES(:tenantId,:id,:userId,'created',CAST(:metadata AS jsonb))",
   {replacements:{tenantId,id:rows[0].id,userId,metadata:JSON.stringify({classificationType:input.classificationType,code,uqcCode:uqc,effectiveFrom:input.effectiveFrom,effectiveTo:input.effectiveTo??null,sourceAuthority:input.sourceAuthority,sourceReference:source})},transaction:tx});
  return rows[0];
 });
}
export async function listGstHsnSacCatalogue(tenantId:string,input:{status?:"pending_review"|"approved"|"rejected";code?:string;classificationType?:"hsn"|"sac"}={}){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT id,classification_type AS "classificationType",code,description,uqc_code AS "uqcCode",effective_from AS "effectiveFrom",effective_to AS "effectiveTo",source_authority AS "sourceAuthority",source_reference AS "sourceReference",status,requested_by AS "requestedBy",reviewed_by AS "reviewedBy",reviewed_at AS "reviewedAt",review_note AS "reviewNote",created_at AS "createdAt"
 FROM finance.gst_hsn_sac_catalogue WHERE tenant_id=:tenantId AND (:status IS NULL OR status=:status) AND (:code IS NULL OR code=:code) AND (:type IS NULL OR classification_type=:type)
 ORDER BY code,effective_from DESC LIMIT 1000`,{replacements:{tenantId,status:input.status??null,code:input.code?.trim()??null,type:input.classificationType??null},type:QueryTypes.SELECT,transaction:tx}));
}
export async function reviewGstHsnSacCatalogueEntry(tenantId:string,userId:string,id:string,input:{decision:"approved"|"rejected";note:string}){
 if(input.note.trim().length<5)throw fail("GST_HSN_SAC_CATALOGUE_REVIEW_NOTE_REQUIRED",400);
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT id,requested_by AS "requestedBy",status,classification_type AS "classificationType",code,effective_from AS "effectiveFrom",effective_to AS "effectiveTo"
   FROM finance.gst_hsn_sac_catalogue WHERE tenant_id=:tenantId AND id=:id FOR UPDATE`,{replacements:{tenantId,id},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("GST_HSN_SAC_CATALOGUE_ENTRY_NOT_FOUND",404);
  const entry=rows[0];if(entry.requestedBy===userId)throw fail("GST_HSN_SAC_CATALOGUE_MAKER_CANNOT_REVIEW",403);
  if(entry.status!=="pending_review")throw fail("GST_HSN_SAC_CATALOGUE_ENTRY_NOT_PENDING",409);
  await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:lockKey,0))",{replacements:{lockKey:tenantId+":"+entry.classificationType+":"+entry.code},type:QueryTypes.SELECT,transaction:tx});
  if(input.decision==="approved"){
   const overlaps=await sequelize.query<any>(`SELECT id FROM finance.gst_hsn_sac_catalogue WHERE tenant_id=:tenantId AND classification_type=:type AND code=:code AND status='approved'
    AND daterange(effective_from,COALESCE(effective_to+1,'infinity'::date),'[)') && daterange(:from::date,COALESCE(:to::date+1,'infinity'::date),'[)') FOR UPDATE`,
    {replacements:{tenantId,type:entry.classificationType,code:entry.code,from:entry.effectiveFrom,to:entry.effectiveTo??null},type:QueryTypes.SELECT,transaction:tx});
   if(overlaps.length)throw fail("GST_HSN_SAC_CATALOGUE_EFFECTIVE_PERIOD_OVERLAP",409);
  }
  await sequelize.query("UPDATE finance.gst_hsn_sac_catalogue SET status=:decision,reviewed_by=:userId,reviewed_at=now(),review_note=:note,updated_at=now() WHERE tenant_id=:tenantId AND id=:id",
   {replacements:{tenantId,id,userId,decision:input.decision,note:input.note.trim()},transaction:tx});
  await sequelize.query("INSERT INTO finance.gst_hsn_sac_catalogue_events(tenant_id,catalogue_id,actor_user_id,event_type,metadata) VALUES(:tenantId,:id,:userId,:event,CAST(:metadata AS jsonb))",
   {replacements:{tenantId,id,userId,event:input.decision,metadata:JSON.stringify({note:input.note.trim(),classificationType:entry.classificationType,code:entry.code})},transaction:tx});
  return {catalogueId:id,status:input.decision};
 });
}
export async function getGstHsnSacCatalogueValidation(tenantId:string,input:{from:string;to:string;storeId?:string|null}){
 if(input.to<input.from)throw fail("INVALID_DATE_RANGE",400);
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT source_type AS "sourceType",COUNT(*)::int AS "lineCount",
   COUNT(*) FILTER(WHERE hsn_sac_code IS NULL)::int AS "missingCodeCount",
   COUNT(*) FILTER(WHERE hsn_sac_code IS NOT NULL AND catalogue_id IS NULL)::int AS "unmappedCodeCount",
   COUNT(*) FILTER(WHERE catalogue_id IS NOT NULL AND uqc_code IS NULL)::int AS "uqcNotConfiguredCount",
   COUNT(*) FILTER(WHERE uqc_code IS NOT NULL AND upper(uqc_code)<>upper(unit_code))::int AS "uqcMismatchCount",
   COUNT(*) FILTER(WHERE catalogue_id IS NOT NULL AND uqc_code IS NOT NULL AND upper(uqc_code)=upper(unit_code))::int AS "configuredMatchCount"
  FROM (
   SELECT sales.source_type,sales.hsn_sac_code,sales.unit_code,c.id AS catalogue_id,c.uqc_code
   FROM (
    SELECT 'pos'::text AS source_type,bl.hsn_sac_code,u.code AS unit_code,b.posted_at::date AS transaction_date
    FROM billing.bill_lines bl JOIN billing.bills b ON b.id=bl.bill_id AND b.tenant_id=bl.tenant_id
    JOIN catalogue.product_variants v ON v.id=bl.variant_id AND v.tenant_id=bl.tenant_id
    JOIN catalogue.products p ON p.id=v.product_id AND p.tenant_id=v.tenant_id
    JOIN catalogue.units_of_measure u ON u.id=COALESCE(v.uom_id,p.base_uom_id)
    WHERE bl.tenant_id=:tenantId AND b.status IN ('posted','partially_refunded','refunded')
     AND b.posted_at::date BETWEEN CAST(:fromDate AS date) AND CAST(:toDate AS date) AND (:storeId IS NULL OR b.store_id=:storeId)
    UNION ALL
    SELECT 'ecommerce'::text,ol.hsn_sac_code,u.code,o.placed_at::date
    FROM commerce.order_lines ol JOIN commerce.orders o ON o.id=ol.order_id AND o.tenant_id=ol.tenant_id
    JOIN catalogue.product_variants v ON v.id=ol.variant_id AND v.tenant_id=ol.tenant_id
    JOIN catalogue.products p ON p.id=v.product_id AND p.tenant_id=v.tenant_id
    JOIN catalogue.units_of_measure u ON u.id=COALESCE(v.uom_id,p.base_uom_id)
    WHERE ol.tenant_id=:tenantId AND o.status='completed' AND o.payment_status IN ('paid','refunded')
     AND o.placed_at::date BETWEEN CAST(:fromDate AS date) AND CAST(:toDate AS date) AND (:storeId IS NULL OR o.store_id=:storeId)
   ) sales
   LEFT JOIN LATERAL (SELECT c.id,c.uqc_code FROM finance.gst_hsn_sac_catalogue c
    WHERE c.tenant_id=:tenantId AND c.classification_type IN ('hsn','sac') AND c.code=sales.hsn_sac_code AND c.status='approved'
     AND c.effective_from<=sales.transaction_date AND (c.effective_to IS NULL OR c.effective_to>=sales.transaction_date)
    ORDER BY c.effective_from DESC LIMIT 1) c ON true
  ) checked GROUP BY source_type ORDER BY source_type`,
  {replacements:{tenantId,fromDate:input.from,toDate:input.to,storeId:input.storeId??null},type:QueryTypes.SELECT,transaction:tx});
  const totals=rows.reduce((a:any,x:any)=>({lineCount:a.lineCount+Number(x.lineCount),missingCodeCount:a.missingCodeCount+Number(x.missingCodeCount),unmappedCodeCount:a.unmappedCodeCount+Number(x.unmappedCodeCount),uqcNotConfiguredCount:a.uqcNotConfiguredCount+Number(x.uqcNotConfiguredCount),uqcMismatchCount:a.uqcMismatchCount+Number(x.uqcMismatchCount),configuredMatchCount:a.configuredMatchCount+Number(x.configuredMatchCount)}),{lineCount:0,missingCodeCount:0,unmappedCodeCount:0,uqcNotConfiguredCount:0,uqcMismatchCount:0,configuredMatchCount:0});
  return {from:input.from,to:input.to,storeId:input.storeId??null,totals,groups:rows,classification:"tenant_approved_catalogue_match_only_not_official_gst_code_certification"};
 });
}

export async function getGstPurchaseHsnSacCatalogueValidation(tenantId:string,input:{from:string;to:string}){
 if(input.to<input.from)throw fail("INVALID_DATE_RANGE",400);
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT COUNT(*)::int AS "lineCount",
   COUNT(*) FILTER(WHERE hsn_sac_code IS NULL)::int AS "missingCodeCount",
   COUNT(*) FILTER(WHERE hsn_sac_code IS NOT NULL AND catalogue_id IS NULL)::int AS "unmappedCodeCount",
   COUNT(*) FILTER(WHERE catalogue_id IS NOT NULL AND catalogue_uqc_code IS NULL)::int AS "catalogueUqcMissingCount",
   COUNT(*) FILTER(WHERE catalogue_uqc_code IS NOT NULL AND invoice_uqc_code IS NULL)::int AS "invoiceUqcMissingCount",
   COUNT(*) FILTER(WHERE catalogue_uqc_code IS NOT NULL AND invoice_uqc_code IS NOT NULL AND upper(catalogue_uqc_code)<>upper(invoice_uqc_code))::int AS "uqcMismatchCount",
   COUNT(*) FILTER(WHERE catalogue_uqc_code IS NOT NULL AND invoice_uqc_code IS NOT NULL AND upper(catalogue_uqc_code)=upper(invoice_uqc_code))::int AS "configuredMatchCount"
  FROM (
   SELECT l.hsn_sac_code,l.uqc_code AS invoice_uqc_code,c.id AS catalogue_id,c.uqc_code AS catalogue_uqc_code
   FROM finance.supplier_invoice_lines l JOIN finance.supplier_invoices i ON i.id=l.invoice_id AND i.tenant_id=l.tenant_id
   LEFT JOIN LATERAL (SELECT c.id,c.uqc_code FROM finance.gst_hsn_sac_catalogue c
    WHERE c.tenant_id=:tenantId AND c.classification_type IN ('hsn','sac') AND c.code=l.hsn_sac_code AND c.status='approved'
     AND c.effective_from<=i.invoice_date AND (c.effective_to IS NULL OR c.effective_to>=i.invoice_date)
    ORDER BY c.effective_from DESC LIMIT 1) c ON true
   WHERE l.tenant_id=:tenantId AND i.status IN ('posted','partially_paid','paid')
    AND i.invoice_date BETWEEN CAST(:fromDate AS date) AND CAST(:toDate AS date)
  ) checked`,
  {replacements:{tenantId,fromDate:input.from,toDate:input.to},type:QueryTypes.SELECT,transaction:tx});
  return {from:input.from,to:input.to,totals:rows[0],classification:"tenant_approved_catalogue_match_only_not_official_supplier_code_or_uqc_certification"};
 });
}
