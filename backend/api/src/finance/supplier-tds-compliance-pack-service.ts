import {createHash} from "node:crypto";
import {QueryTypes} from "sequelize";
import {sequelize} from "../db/index.js";
import {withTenantTransaction} from "../tenancy/context.js";
import {exportSupplierTdsRegister} from "./supplier-tds-register-service.js";
import {listSupplierTdsRules} from "./supplier-tds-governance-service.js";
import {listSupplierTdsCertificates} from "./supplier-tds-certificate-service.js";
import {listSupplierTdsPaymentRequests} from "./supplier-tds-payment-service.js";
const fail=(code:string,statusCode=400)=>Object.assign(new Error(code),{statusCode});
export async function exportSupplierTdsCompliancePack(tenantId:string,userId:string,input:{from:string;to:string}){
 if(input.to<input.from)throw fail("INVALID_DATE_RANGE",400);
 const from=new Date(input.from+"T00:00:00Z").getTime(),to=new Date(input.to+"T00:00:00Z").getTime();
 if(!Number.isFinite(from)||!Number.isFinite(to)||to-from>366*86400000)throw fail("SUPPLIER_TDS_COMPLIANCE_MAX_RANGE_366_DAYS",400);
 const [register,rules,certificates,paymentRequests,profiles]=await Promise.all([
  exportSupplierTdsRegister(tenantId,userId,{fromDate:input.from,toDate:input.to}),
  listSupplierTdsRules(tenantId),
  listSupplierTdsCertificates(tenantId),
  listSupplierTdsPaymentRequests(tenantId),
  withTenantTransaction(tenantId,async tx=>{
   const pan=await sequelize.query<any>(`SELECT s.id AS "supplierId",s.supplier_code AS "supplierCode",s.legal_name AS "supplierName",
    tp.pan_masked AS "panMasked",tp.legal_entity_type AS "legalEntityType",tp.pan_holder_type AS "panHolderType",
    tp.status,tp.submitted_at AS "submittedAt",tp.reviewed_at AS "reviewedAt"
    FROM procurement.supplier_tax_profiles tp JOIN procurement.suppliers s ON s.id=tp.supplier_id AND s.tenant_id=tp.tenant_id
    WHERE tp.tenant_id=:tenantId ORDER BY s.supplier_code LIMIT 2000`,
    {replacements:{tenantId},type:QueryTypes.SELECT,transaction:tx});
   const foreign=await sequelize.query<any>(`SELECT s.supplier_code AS "supplierCode",s.legal_name AS "supplierName",
    f.country_code AS "countryCode",f.tin_masked AS "tinMasked",f.legal_entity_type AS "legalEntityType",
    f.tax_form_type AS "taxFormType",f.treaty_relief_claimed AS "treatyReliefClaimed",f.valid_from AS "validFrom",
    f.valid_to AS "validTo",f.status FROM procurement.supplier_foreign_tax_profiles f
    JOIN procurement.suppliers s ON s.id=f.supplier_id AND s.tenant_id=f.tenant_id
    WHERE f.tenant_id=:tenantId ORDER BY s.supplier_code,f.country_code LIMIT 2000`,
    {replacements:{tenantId},type:QueryTypes.SELECT,transaction:tx});
   const docs=await sequelize.query<any>(`SELECT certificate_id AS "certificateId",
    COUNT(*)::int AS "documentCount",COUNT(*) FILTER(WHERE status='accepted')::int AS "acceptedDocumentCount",
    COUNT(*) FILTER(WHERE status='pending_review')::int AS "pendingDocumentCount",
    COUNT(*) FILTER(WHERE status='rejected')::int AS "rejectedDocumentCount"
    FROM finance.supplier_tds_certificate_documents WHERE tenant_id=:tenantId GROUP BY certificate_id`,
    {replacements:{tenantId},type:QueryTypes.SELECT,transaction:tx});
   return {pan,foreign,documents:docs};
  })
 ]);
 const periodPayments=paymentRequests.filter((x:any)=>String(x.paymentDate).slice(0,10)>=input.from&&String(x.paymentDate).slice(0,10)<=input.to);
 const periodCertificates=certificates.filter((x:any)=>String(x.validFrom).slice(0,10)<=input.to&&String(x.validTo).slice(0,10)>=input.from);
 const rowCounts={tdsRegisterRows:register.rowCount,supplierPanProfiles:profiles.pan.length,foreignTaxProfiles:profiles.foreign.length,
  tdsRules:rules.length,certificates:periodCertificates.length,certificateDocumentRecords:profiles.documents.length,tdsPaymentRequests:periodPayments.length};
 const pack={schemaVersion:"1.0",generatedAt:new Date().toISOString(),period:{from:input.from,to:input.to},
  purpose:"supplier_tds_finance_and_tax_advisor_review_preparation_only",
  limitations:["Not Form 24Q or Form 26Q and not a statutory eTDS/FVU file","Not submitted to or verified by the Income Tax Department","PAN status reflects internal finance review, not government issuer verification","Certificate document acceptance is internal review, not issuer verification","TDS rates/sections/effective dates require tax-owner validation","Payment records and bank matches do not establish government challan/CIN verification"],
  tdsWithholdingRegister:{rowCount:register.rowCount,sha256:register.sha256,csv:register.csv},
  supplierPanProfiles:profiles.pan,foreignTaxProfiles:profiles.foreign,tdsRules:rules,lowerNilCertificates:periodCertificates,
  certificateDocumentStatus:profiles.documents,tdsPaymentRequests:periodPayments,rowCounts};
 const content=JSON.stringify(pack,null,2)+"\n",sha256=createHash("sha256").update(content,"utf8").digest("hex");
 const fileName="supplier-tds-compliance-"+input.from+"-to-"+input.to+".json";
 const audit=await withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`INSERT INTO finance.supplier_tds_compliance_exports(tenant_id,from_date,to_date,requested_by,file_name,row_counts,content_sha256,tds_register_sha256)
   VALUES(:tenantId,:fromDate,:toDate,:userId,:fileName,CAST(:counts AS jsonb),:sha256,:registerSha)
   RETURNING id`,
   {replacements:{tenantId,fromDate:input.from,toDate:input.to,userId,fileName,counts:JSON.stringify(rowCounts),sha256,registerSha:register.sha256},type:QueryTypes.SELECT,transaction:tx});
  return rows[0].id;
 });
 return {exportId:audit,fileName,rowCount:Object.values(rowCounts).reduce((a,b)=>a+b,0),sha256,content};
}
