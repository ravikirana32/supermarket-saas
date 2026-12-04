import {createHash} from "node:crypto";
import {QueryTypes} from "sequelize";
import {sequelize} from "../db/index.js";
import {withTenantTransaction} from "../tenancy/context.js";
const fail=(code:string,statusCode=409):never=>{throw Object.assign(new Error(code),{statusCode});};
function csvCell(value:unknown){let text=String(value??"");if(/^[\s\u0000-\u001f]*[=+\-@]/.test(text))text="'"+text;return '"'+text.replace(/"/g,'""')+'"';}
export async function exportSupplierTdsRegister(tenantId:string,userId:string,input:{fromDate:string;toDate:string;sectionCode?:string;supplierId?:string}){
 if(input.fromDate>input.toDate)throw fail("SUPPLIER_TDS_REGISTER_DATE_RANGE_INVALID",400);
 const from=new Date(input.fromDate+"T00:00:00Z").getTime(),to=new Date(input.toDate+"T00:00:00Z").getTime();
 if(!Number.isFinite(from)||!Number.isFinite(to)||to-from>366*86400000)throw fail("SUPPLIER_TDS_REGISTER_MAX_RANGE_366_DAYS",400);
 const section=input.sectionCode?.trim().toUpperCase()||null;
 if(section&&!/^[A-Z0-9]{2,20}$/.test(section))throw fail("SUPPLIER_TDS_SECTION_INVALID",400);
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(\`SELECT p.id AS "paymentId",p.payment_date AS "paymentDate",i.invoice_number AS "invoiceNumber",s.supplier_code AS "supplierCode",s.legal_name AS "supplierName",tp.pan_masked AS "panMasked",tp.legal_entity_type AS "legalEntityType",tp.pan_holder_type AS "panHolderType",p.tds_section AS "tdsSection",p.tds_rate_basis_points AS "tdsRateBasisPoints",p.tds_base_minor::text AS "tdsBaseMinor",p.tds_amount_minor::text AS "tdsAmountMinor",p.currency_code AS "currencyCode",COALESCE(p.tds_certificate_number,p.tds_rule_snapshot->>'certificateNumber') AS "certificateNumber",p.journal_entry_id AS "journalEntryId"
   FROM finance.supplier_payments p
   JOIN finance.supplier_invoices i ON i.id=p.invoice_id AND i.tenant_id=p.tenant_id
   JOIN procurement.suppliers s ON s.id=i.supplier_id AND s.tenant_id=i.tenant_id
   LEFT JOIN procurement.supplier_tax_profiles tp ON tp.supplier_id=s.id AND tp.tenant_id=s.tenant_id
   WHERE p.tenant_id=:tenantId AND p.payment_date BETWEEN :fromDate AND :toDate AND p.tds_base_minor>0
    AND p.tds_section IS NOT NULL AND (:section IS NULL OR p.tds_section=:section)
    AND (:supplierId IS NULL OR i.supplier_id=:supplierId)
   ORDER BY p.payment_date,s.supplier_code,i.invoice_number,p.id LIMIT 50001\`,
   {replacements:{tenantId,fromDate:input.fromDate,toDate:input.toDate,section,supplierId:input.supplierId??null},type:QueryTypes.SELECT,transaction:tx});
  if(rows.length>50000)throw fail("SUPPLIER_TDS_REGISTER_ROW_LIMIT_EXCEEDED",413);
  const columns=["Payment date","Invoice number","Supplier code","Supplier legal name","PAN (masked)","Legal entity type","PAN holder type","TDS section","Effective rate (basis points)","Taxable base (minor units)","TDS amount (minor units)","Currency","Lower/nil certificate number","Journal entry ID"];
  const csv=[columns.map(csvCell).join(","),...rows.map((r:any)=>[r.paymentDate,r.invoiceNumber,r.supplierCode,r.supplierName,r.panMasked,r.legalEntityType,r.panHolderType,r.tdsSection,r.tdsRateBasisPoints,r.tdsBaseMinor,r.tdsAmountMinor,r.currencyCode,r.certificateNumber,r.journalEntryId].map(csvCell).join(","))].join("\r\n")+"\r\n";
  const sha256=createHash("sha256").update(csv,"utf8").digest("hex");
  const fileName="supplier-tds-register-"+input.fromDate+"-to-"+input.toDate+".csv";
  const audit=await sequelize.query<any>(\`INSERT INTO finance.supplier_tds_register_exports(tenant_id,requested_by,from_date,to_date,section_code,supplier_id,row_count,content_sha256,file_name,filters)
   VALUES(:tenantId,:userId,:fromDate,:toDate,:section,:supplierId,:count,:sha256,:fileName,CAST(:filters AS jsonb)) RETURNING id\`,
   {replacements:{tenantId,userId,fromDate:input.fromDate,toDate:input.toDate,section,supplierId:input.supplierId??null,count:rows.length,sha256,fileName,filters:JSON.stringify({fromDate:input.fromDate,toDate:input.toDate,sectionCode:section,supplierId:input.supplierId??null})},type:QueryTypes.SELECT,transaction:tx});
  return {exportId:audit[0].id,fileName,rowCount:rows.length,sha256,csv};
 });
}
