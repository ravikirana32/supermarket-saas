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
   LEFT JOIN finance.accounts a ON a.id=p.tds_account_id AND a.tenant_id=p.tenant_id
   LEFT JOIN finance.supplier_tds_rules r ON r.id=p.tds_rule_id AND r.tenant_id=p.tenant_id
   LEFT JOIN finance.supplier_tds_certificates c ON c.tenant_id=p.tenant_id AND c.id=CASE WHEN p.tds_rule_snapshot->>'certificateId' ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12} AND p.payment_date BETWEEN :fromDate AND :toDate AND p.tds_base_minor>0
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

export async function getSupplierTdsFilingReadiness(tenantId:string,input:{fromDate:string;toDate:string}){
 if(input.fromDate>input.toDate)throw fail("SUPPLIER_TDS_REGISTER_DATE_RANGE_INVALID",400);
 const from=new Date(input.fromDate+"T00:00:00Z").getTime(),to=new Date(input.toDate+"T00:00:00Z").getTime();
 if(!Number.isFinite(from)||!Number.isFinite(to)||to-from>366*86400000)throw fail("SUPPLIER_TDS_REGISTER_MAX_RANGE_366_DAYS",400);
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT p.id AS "paymentId",p.payment_date AS "paymentDate",i.invoice_number AS "invoiceNumber",s.supplier_code AS "supplierCode",s.legal_name AS "supplierName",p.tds_section AS "tdsSection",p.tds_base_minor::text AS "tdsBaseMinor",p.tds_amount_minor::text AS "tdsAmountMinor",p.journal_entry_id AS "journalEntryId",p.tds_account_id AS "tdsAccountId",a.code AS "tdsAccountCode",a.account_type AS "tdsAccountType",a.is_active AS "tdsAccountActive",p.tds_rule_id AS "tdsRuleId",r.section_code AS "ruleSectionCode",r.effective_from AS "ruleEffectiveFrom",r.effective_to AS "ruleEffectiveTo",p.tds_rule_snapshot->>'certificateId' AS "certificateId",c.status AS "certificateStatus",c.valid_from AS "certificateValidFrom",c.valid_to AS "certificateValidTo",tp.status AS "panStatus",tp.pan_holder_type AS "panHolderType"
   FROM finance.supplier_payments p
   JOIN finance.supplier_invoices i ON i.id=p.invoice_id AND i.tenant_id=p.tenant_id
   JOIN procurement.suppliers s ON s.id=i.supplier_id AND s.tenant_id=i.tenant_id
   LEFT JOIN procurement.supplier_tax_profiles tp ON tp.supplier_id=s.id AND tp.tenant_id=s.tenant_id
   WHERE p.tenant_id=:tenantId AND p.payment_date BETWEEN :fromDate AND :toDate
    AND (COALESCE(p.tds_base_minor,0)>0 OR COALESCE(p.tds_amount_minor,0)>0 OR p.tds_section IS NOT NULL)
   ORDER BY p.payment_date,s.supplier_code,i.invoice_number,p.id LIMIT 5001`,
   {replacements:{tenantId,fromDate:input.fromDate,toDate:input.toDate},type:QueryTypes.SELECT,transaction:tx});
  if(rows.length>5000)throw fail("SUPPLIER_TDS_READINESS_ROW_LIMIT_EXCEEDED",413);
  const items=rows.map((r:any)=>{
   const issues:string[]=[];
   if(!r.tdsSection)issues.push("TDS_SECTION_MISSING");
   if(BigInt(r.tdsBaseMinor??"0")>0n&&!r.panStatus)issues.push("SUPPLIER_PAN_PROFILE_MISSING");
   else if(BigInt(r.tdsBaseMinor??"0")>0n&&r.panStatus!=="accepted")issues.push("SUPPLIER_PAN_PROFILE_NOT_FINANCE_ACCEPTED");
   if(BigInt(r.tdsBaseMinor??"0")>0n&&!r.panHolderType)issues.push("PAN_HOLDER_CLASSIFICATION_MISSING");
   if(BigInt(r.tdsAmountMinor??"0")>0n&&!r.journalEntryId)issues.push("TDS_PAYMENT_JOURNAL_MISSING");
   if(BigInt(r.tdsAmountMinor??"0")>0n&&!r.tdsAccountId)issues.push("TDS_LIABILITY_ACCOUNT_MISSING");
   if(BigInt(r.tdsAmountMinor??"0")>0n&&r.tdsAccountId&&(r.tdsAccountType!=="liability"||!r.tdsAccountActive))issues.push("TDS_LIABILITY_ACCOUNT_INVALID");
   if(r.tdsRuleId&&!r.ruleSectionCode)issues.push("TDS_RULE_NOT_FOUND");
   if(r.tdsRuleId&&r.ruleSectionCode&&(r.ruleSectionCode!==r.tdsSection||String(r.ruleEffectiveFrom).slice(0,10)>String(r.paymentDate).slice(0,10)||(r.ruleEffectiveTo&&String(r.ruleEffectiveTo).slice(0,10)<String(r.paymentDate).slice(0,10))))issues.push("TDS_RULE_EFFECTIVE_DATE_MISMATCH");
   if(r.certificateId&&(r.certificateStatus!=="verified"||!r.certificateValidFrom||!r.certificateValidTo||String(r.certificateValidFrom).slice(0,10)>String(r.paymentDate).slice(0,10)||String(r.certificateValidTo).slice(0,10)<String(r.paymentDate).slice(0,10)))issues.push("TDS_CERTIFICATE_NOT_VALID_FOR_PAYMENT");
   return {paymentId:r.paymentId,paymentDate:r.paymentDate,invoiceNumber:r.invoiceNumber,supplierCode:r.supplierCode,supplierName:r.supplierName,tdsSection:r.tdsSection,tdsBaseMinor:r.tdsBaseMinor,tdsAmountMinor:r.tdsAmountMinor,issues};
  });
  const counts:Record<string,number>={};
  for(const item of items)for(const issue of item.issues)counts[issue]=(counts[issue]??0)+1;
  const outstanding=await sequelize.query<any>(`SELECT a.id,a.code,COALESCE(SUM(jl.credit_minor-jl.debit_minor),0)::text AS "outstandingMinor"
   FROM finance.accounts a JOIN finance.journal_lines jl ON jl.account_id=a.id AND jl.tenant_id=a.tenant_id
   JOIN finance.journal_entries j ON j.id=jl.journal_entry_id AND j.tenant_id=jl.tenant_id
   WHERE a.tenant_id=:tenantId AND a.account_type='liability'
    AND a.id IN (SELECT DISTINCT tds_account_id FROM finance.supplier_payments WHERE tenant_id=:tenantId AND tds_account_id IS NOT NULL)
    AND j.status='posted' AND j.source_type IN ('supplier_payment','supplier_tds_payment')
   GROUP BY a.id,a.code HAVING SUM(jl.credit_minor-jl.debit_minor)>0 ORDER BY a.code`,
   {replacements:{tenantId},type:QueryTypes.SELECT,transaction:tx});
  const pendingBankMatches=await sequelize.query<any>(`SELECT COUNT(*)::int AS count FROM finance.supplier_tds_payment_requests r
   WHERE r.tenant_id=:tenantId AND r.status='approved' AND r.payment_date BETWEEN :fromDate AND :toDate
    AND NOT EXISTS(SELECT 1 FROM finance.bank_reconciliation_matches m WHERE m.tenant_id=r.tenant_id AND m.source_type='supplier_tds_payment' AND m.source_id=r.id)`,
   {replacements:{tenantId,fromDate:input.fromDate,toDate:input.toDate},type:QueryTypes.SELECT,transaction:tx});
  const outstandingTotal=outstanding.reduce((sum:bigint,a:any)=>sum+BigInt(a.outstandingMinor),0n).toString();
  return {fromDate:input.fromDate,toDate:input.toDate,scannedCount:items.length,readyCount:items.filter(x=>x.issues.length===0).length,blockedCount:items.filter(x=>x.issues.length>0).length,issueCounts:counts,items:items.filter(x=>x.issues.length>0).slice(0,250),
   remittanceReadiness:{outstandingLiabilityAccounts:outstanding,outstandingLiabilityMinor:outstandingTotal,approvedPaymentBankMatchPendingCount:pendingBankMatches[0]?.count??0},
   classification:"internal_data_completeness_only_not_statutory_validation_or_filing"};
 });
}
 THEN (p.tds_rule_snapshot->>'certificateId')::uuid ELSE NULL END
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

export async function getSupplierTdsFilingReadiness(tenantId:string,input:{fromDate:string;toDate:string}){
 if(input.fromDate>input.toDate)throw fail("SUPPLIER_TDS_REGISTER_DATE_RANGE_INVALID",400);
 const from=new Date(input.fromDate+"T00:00:00Z").getTime(),to=new Date(input.toDate+"T00:00:00Z").getTime();
 if(!Number.isFinite(from)||!Number.isFinite(to)||to-from>366*86400000)throw fail("SUPPLIER_TDS_REGISTER_MAX_RANGE_366_DAYS",400);
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT p.id AS "paymentId",p.payment_date AS "paymentDate",i.invoice_number AS "invoiceNumber",s.supplier_code AS "supplierCode",s.legal_name AS "supplierName",p.tds_section AS "tdsSection",p.tds_base_minor::text AS "tdsBaseMinor",p.tds_amount_minor::text AS "tdsAmountMinor",p.journal_entry_id AS "journalEntryId",p.tds_account_id AS "tdsAccountId",a.code AS "tdsAccountCode",a.account_type AS "tdsAccountType",a.is_active AS "tdsAccountActive",p.tds_rule_id AS "tdsRuleId",r.section_code AS "ruleSectionCode",r.effective_from AS "ruleEffectiveFrom",r.effective_to AS "ruleEffectiveTo",p.tds_rule_snapshot->>'certificateId' AS "certificateId",c.status AS "certificateStatus",c.valid_from AS "certificateValidFrom",c.valid_to AS "certificateValidTo",tp.status AS "panStatus",tp.pan_holder_type AS "panHolderType"
   FROM finance.supplier_payments p
   JOIN finance.supplier_invoices i ON i.id=p.invoice_id AND i.tenant_id=p.tenant_id
   JOIN procurement.suppliers s ON s.id=i.supplier_id AND s.tenant_id=i.tenant_id
   LEFT JOIN procurement.supplier_tax_profiles tp ON tp.supplier_id=s.id AND tp.tenant_id=s.tenant_id
   WHERE p.tenant_id=:tenantId AND p.payment_date BETWEEN :fromDate AND :toDate
    AND (COALESCE(p.tds_base_minor,0)>0 OR COALESCE(p.tds_amount_minor,0)>0 OR p.tds_section IS NOT NULL)
   ORDER BY p.payment_date,s.supplier_code,i.invoice_number,p.id LIMIT 5001`,
   {replacements:{tenantId,fromDate:input.fromDate,toDate:input.toDate},type:QueryTypes.SELECT,transaction:tx});
  if(rows.length>5000)throw fail("SUPPLIER_TDS_READINESS_ROW_LIMIT_EXCEEDED",413);
  const items=rows.map((r:any)=>{
   const issues:string[]=[];
   if(!r.tdsSection)issues.push("TDS_SECTION_MISSING");
   if(BigInt(r.tdsBaseMinor??"0")>0n&&!r.panStatus)issues.push("SUPPLIER_PAN_PROFILE_MISSING");
   else if(BigInt(r.tdsBaseMinor??"0")>0n&&r.panStatus!=="accepted")issues.push("SUPPLIER_PAN_PROFILE_NOT_FINANCE_ACCEPTED");
   if(BigInt(r.tdsBaseMinor??"0")>0n&&!r.panHolderType)issues.push("PAN_HOLDER_CLASSIFICATION_MISSING");
   if(BigInt(r.tdsAmountMinor??"0")>0n&&!r.journalEntryId)issues.push("TDS_PAYMENT_JOURNAL_MISSING");
   return {paymentId:r.paymentId,paymentDate:r.paymentDate,invoiceNumber:r.invoiceNumber,supplierCode:r.supplierCode,supplierName:r.supplierName,tdsSection:r.tdsSection,tdsBaseMinor:r.tdsBaseMinor,tdsAmountMinor:r.tdsAmountMinor,issues};
  });
  const counts:Record<string,number>={};
  for(const item of items)for(const issue of item.issues)counts[issue]=(counts[issue]??0)+1;
  return {fromDate:input.fromDate,toDate:input.toDate,scannedCount:items.length,readyCount:items.filter(x=>x.issues.length===0).length,blockedCount:items.filter(x=>x.issues.length>0).length,issueCounts:counts,items:items.filter(x=>x.issues.length>0).slice(0,250),classification:"internal_data_completeness_only_not_statutory_validation_or_filing"};
 });
}
