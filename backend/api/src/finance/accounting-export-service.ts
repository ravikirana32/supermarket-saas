import {createHash} from "node:crypto";
import {QueryTypes} from "sequelize";
import {sequelize} from "../db/index.js";
import {withTenantTransaction} from "../tenancy/context.js";
const fail=(message:string,statusCode=400)=>Object.assign(new Error(message),{statusCode});
type Pack="trial-balance"|"journal-register"|"tally-vouchers"|"zoho-journals"|"gst-purchase-register"|"gst-sales-register"|"tds-register"|"provider-settlements";
function csvCell(value:any){let text=value==null?"":String(value);if(/^[=+@\-\t\r]/.test(text))text="'"+text;if(/[",\r\n]/.test(text))text='"'+text.replace(/"/g,'""')+'"';return text;}
function csv(rows:any[],columns:string[]){return [columns.map(csvCell).join(","),...rows.map(row=>columns.map(c=>csvCell(row[c])).join(","))].join("\r\n")+"\r\n";}
function xml(value:any){return String(value??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&apos;");}
function dateStamp(value:any){const d=new Date(value);return d.toISOString().slice(0,10).replace(/-/g,"");}
function decimalMinor(value:any){const n=BigInt(String(value??0));const sign=n<0n?"-":"";const abs=n<0n?-n:n;return sign+(abs/100n).toString()+"."+(abs%100n).toString().padStart(2,"0");}
export async function createAccountingExport(tenantId:string,userId:string,pack:Pack,input:{from:string;to:string;companyName?:string}){
 const from=new Date(input.from+"T00:00:00Z"),to=new Date(input.to+"T00:00:00Z");
 if(!Number.isFinite(from.getTime())||!Number.isFinite(to.getTime())||to<from||(to.getTime()-from.getTime())/86400000>366)throw fail("ACCOUNTING_EXPORT_DATE_RANGE_INVALID");
 return withTenantTransaction(tenantId,async tx=>{
  let rows:any[]=[],content="",format="csv",contentType="text/csv; charset=utf-8",columns:string[]=[];
  const common={tenantId,from:input.from,to:input.to,limit:50000};
  if(pack==="trial-balance"){
   rows=await sequelize.query<any>("SELECT a.code AS "accountCode",a.name AS "accountName",a.account_type AS "accountType",a.normal_balance AS "normalBalance",COALESCE(x.debit_minor,0)::text AS "debitMinor",COALESCE(x.credit_minor,0)::text AS "creditMinor",(COALESCE(x.debit_minor,0)-COALESCE(x.credit_minor,0))::text AS "netDebitMinor" FROM finance.accounts a LEFT JOIN (SELECT l.account_id,SUM(l.debit_minor) AS debit_minor,SUM(l.credit_minor) AS credit_minor FROM finance.journal_lines l JOIN finance.journal_entries j ON j.id=l.journal_entry_id AND j.tenant_id=l.tenant_id WHERE l.tenant_id=:tenantId AND j.status='posted' AND j.entry_date BETWEEN CAST(:from AS date) AND CAST(:to AS date) GROUP BY l.account_id) x ON x.account_id=a.id WHERE a.tenant_id=:tenantId AND a.is_active=true ORDER BY a.code",
    {replacements:common,type:QueryTypes.SELECT,transaction:tx});
   columns=["accountCode","accountName","accountType","normalBalance","debitMinor","creditMinor","netDebitMinor"];
  }else if(pack==="journal-register"||pack==="zoho-journals"||pack==="tally-vouchers"){
   rows=await sequelize.query<any>("SELECT j.id AS \"journalId\",j.journal_number AS \"journalNumber\",j.entry_date AS \"journalDate\",j.description,j.reference,j.currency_code AS \"currencyCode\",l.line_number AS \"lineNumber\",a.code AS \"accountCode\",a.name AS \"accountName\",l.description AS \"lineDescription\",l.debit_minor::text AS \"debitMinor\",l.credit_minor::text AS \"creditMinor\" FROM finance.journal_entries j JOIN finance.journal_lines l ON l.journal_entry_id=j.id AND l.tenant_id=j.tenant_id JOIN finance.accounts a ON a.id=l.account_id AND a.tenant_id=l.tenant_id WHERE j.tenant_id=:tenantId AND j.status='posted' AND j.entry_date BETWEEN CAST(:from AS date) AND CAST(:to AS date) ORDER BY j.entry_date,j.journal_number,l.line_number LIMIT :limit",
    {replacements:common,type:QueryTypes.SELECT,transaction:tx});
   columns=["journalNumber","journalDate","reference","description","currencyCode","lineNumber","accountCode","accountName","lineDescription","debitMinor","creditMinor"];
  }else if(pack==="gst-purchase-register"){
   rows=await sequelize.query<any>("SELECT i.invoice_number AS \"invoiceNumber\",i.invoice_date AS \"invoiceDate\",i.supplier_id AS \"supplierId\",i.currency_code AS \"currencyCode\",l.line_number AS \"lineNumber\",l.description,l.hsn_sac_code AS \"hsnSacCode\",l.reverse_charge AS \"reverseCharge\",l.taxable_minor::text AS \"taxableMinor\",l.tax_minor::text AS \"taxMinor\",l.cgst_minor::text AS \"cgstMinor\",l.sgst_minor::text AS \"sgstMinor\",l.igst_minor::text AS \"igstMinor\",l.cess_minor::text AS \"cessMinor\" FROM finance.supplier_invoices i JOIN finance.supplier_invoice_lines l ON l.invoice_id=i.id AND l.tenant_id=i.tenant_id WHERE i.tenant_id=:tenantId AND i.status IN ('posted','partially_paid','paid') AND i.invoice_date BETWEEN CAST(:from AS date) AND CAST(:to AS date) ORDER BY i.invoice_date,i.invoice_number,l.line_number LIMIT :limit",
    {replacements:common,type:QueryTypes.SELECT,transaction:tx});
   columns=["invoiceNumber","invoiceDate","supplierId","currencyCode","lineNumber","description","hsnSacCode","reverseCharge","taxableMinor","taxMinor","cgstMinor","sgstMinor","igstMinor","cessMinor"];
  }else if(pack==="gst-sales-register"){
   rows=await sequelize.query<any>(`SELECT * FROM (
    SELECT 'pos'::text AS "documentType",b.bill_number AS "documentNumber",b.posted_at::date AS "documentDate",
     b.status AS "documentStatus",b.channel,b.store_id::text AS "storeId",COALESCE(b.customer_reference,'') AS "buyerReference",
     b.currency_code AS "currencyCode",bl.line_number AS "lineNumber",bl.sku,bl.hsn_sac_code AS "hsnSacCode",bl.hsn_sac_source AS "hsnSacSource",bl.product_name AS "description",
     bl.quantity::text AS "quantity",bl.cgst_bps AS "cgstRateBps",bl.sgst_bps AS "sgstRateBps",
     bl.igst_bps AS "igstRateBps",bl.cess_bps AS "cessRateBps",bl.taxable_minor::text AS "taxableMinor",
     bl.cgst_minor::text AS "cgstMinor",bl.sgst_minor::text AS "sgstMinor",bl.igst_minor::text AS "igstMinor",
     bl.cess_minor::text AS "cessMinor",bl.tax_minor::text AS "taxMinor",bl.total_minor::text AS "totalMinor"
    FROM billing.bills b JOIN billing.bill_lines bl ON bl.bill_id=b.id AND bl.tenant_id=b.tenant_id
    WHERE b.tenant_id=:tenantId AND b.status IN ('posted','partially_refunded','refunded')
     AND b.posted_at::date BETWEEN CAST(:from AS date) AND CAST(:to AS date)
    UNION ALL
    SELECT 'ecommerce'::text,o.order_number,o.placed_at::date,(o.status||'/'||o.payment_status)::text,o.channel,
     o.store_id::text,o.customer_id::text,o.currency_code,ol.line_number,ol.sku,ol.hsn_sac_code,ol.hsn_sac_source,ol.product_name,
     ol.quantity::text,ol.cgst_bps,ol.sgst_bps,ol.igst_bps,ol.cess_bps,ol.taxable_minor::text,
     ol.cgst_minor::text,ol.sgst_minor::text,ol.igst_minor::text,ol.cess_minor::text,ol.tax_minor::text,ol.total_minor::text
    FROM commerce.orders o JOIN commerce.order_lines ol ON ol.order_id=o.id AND ol.tenant_id=o.tenant_id
    WHERE o.tenant_id=:tenantId AND o.status='completed' AND o.payment_status IN ('paid','refunded')
     AND o.placed_at::date BETWEEN CAST(:from AS date) AND CAST(:to AS date)
    UNION ALL
    SELECT 'ecommerce_delivery'::text,o.order_number,o.placed_at::date,(o.status||'/'||o.payment_status)::text,o.channel,
     o.store_id::text,o.customer_id::text,o.currency_code,0,'DELIVERY'::text,NULL::text,'unclassified'::text,'Delivery service'::text,
     '1'::text,0,0,0,0,o.delivery_taxable_minor::text,o.delivery_cgst_minor::text,o.delivery_sgst_minor::text,
     o.delivery_igst_minor::text,o.delivery_cess_minor::text,
     (o.delivery_cgst_minor+o.delivery_sgst_minor+o.delivery_igst_minor+o.delivery_cess_minor)::text,
     (o.delivery_taxable_minor+o.delivery_cgst_minor+o.delivery_sgst_minor+o.delivery_igst_minor+o.delivery_cess_minor)::text
    FROM commerce.orders o
    WHERE o.tenant_id=:tenantId AND o.status='completed' AND o.payment_status IN ('paid','refunded')
     AND o.placed_at::date BETWEEN CAST(:from AS date) AND CAST(:to AS date)
     AND o.delivery_taxable_minor>0
   ) sales ORDER BY "documentDate","documentNumber","lineNumber" LIMIT :limit`,
    {replacements:common,type:QueryTypes.SELECT,transaction:tx});
   columns=["documentType","documentNumber","documentDate","documentStatus","channel","storeId","buyerReference","currencyCode",
    "lineNumber","sku","hsnSacCode","hsnSacSource","description","quantity","cgstRateBps","sgstRateBps","igstRateBps","cessRateBps","taxableMinor",
    "cgstMinor","sgstMinor","igstMinor","cessMinor","taxMinor","totalMinor"];
  }else if(pack==="tds-register"){
   rows=await sequelize.query<any>("SELECT p.payment_date AS \"paymentDate\",p.id AS \"paymentId\",i.invoice_number AS \"invoiceNumber\",i.supplier_id AS \"supplierId\",p.reference,p.currency_code AS \"currencyCode\",p.amount_minor::text AS \"paymentMinor\",p.tds_section AS \"sectionCode\",p.tds_rate_basis_points AS \"rateBasisPoints\",p.tds_base_minor::text AS \"taxableBaseMinor\",p.tds_amount_minor::text AS \"tdsMinor\",p.tds_certificate_number AS \"certificateNumber\" FROM finance.supplier_payments p JOIN finance.supplier_invoices i ON i.id=p.invoice_id AND i.tenant_id=p.tenant_id WHERE p.tenant_id=:tenantId AND p.tds_amount_minor>0 AND p.payment_date BETWEEN CAST(:from AS date) AND CAST(:to AS date) ORDER BY p.payment_date,p.id LIMIT :limit",
    {replacements:common,type:QueryTypes.SELECT,transaction:tx});
   columns=["paymentDate","paymentId","invoiceNumber","supplierId","reference","currencyCode","paymentMinor","sectionCode","rateBasisPoints","taxableBaseMinor","tdsMinor","certificateNumber"];
  }else{
   rows=await sequelize.query<any>("SELECT b.provider_code AS \"providerCode\",b.statement_reference AS \"statementReference\",b.settlement_date AS \"settlementDate\",b.reconciliation_status AS \"reconciliationStatus\",e.line_number AS \"lineNumber\",e.provider_reference AS \"providerReference\",e.direction,e.amount_minor::text AS \"amountMinor\",e.currency_code AS \"currencyCode\",e.match_status AS \"matchStatus\",e.owner_type AS \"ownerType\",e.owner_id AS \"ownerId\" FROM billing.provider_settlement_batches b LEFT JOIN billing.provider_settlement_entries e ON e.batch_id=b.id AND e.tenant_id=b.tenant_id WHERE b.tenant_id=:tenantId AND COALESCE(b.settlement_date,b.created_at::date) BETWEEN CAST(:from AS date) AND CAST(:to AS date) ORDER BY b.created_at,b.statement_reference,e.line_number LIMIT :limit",
    {replacements:common,type:QueryTypes.SELECT,transaction:tx});
   columns=["providerCode","statementReference","settlementDate","reconciliationStatus","lineNumber","providerReference","direction","amountMinor","currencyCode","matchStatus","ownerType","ownerId"];
  }
  if(rows.length>=50000)throw fail("ACCOUNTING_EXPORT_ROW_LIMIT_EXCEEDED",413);
  if(pack==="tally-vouchers"){
   if(!input.companyName?.trim())throw fail("TALLY_COMPANY_NAME_REQUIRED");
   if(rows.some(x=>x.currencyCode!=="INR"))throw fail("TALLY_XML_EXPORT_SUPPORTS_INR_ONLY",422);
   const groups=new Map<string,any[]>();for(const row of rows){const group=groups.get(row.journalId)??[];group.push(row);groups.set(row.journalId,group);}
   const vouchers=[...groups.values()].map(lines=>{
    const first=lines[0];const ledgerLines=lines.map(line=>{const debit=BigInt(line.debitMinor)>0n;const amount=decimalMinor(debit?line.debitMinor:line.creditMinor);return "<ALLLEDGERENTRIES.LIST><LEDGERNAME>"+xml(line.accountCode+" - "+line.accountName)+"</LEDGERNAME><ISDEEMEDPOSITIVE>"+(debit?"Yes":"No")+"</ISDEEMEDPOSITIVE><AMOUNT>"+(debit?"-":"")+amount+"</AMOUNT></ALLLEDGERENTRIES.LIST>";}).join("");
    return "<TALLYMESSAGE xmlns:UDF=\"TallyUDF\"><VOUCHER VCHTYPE=\"Journal\" ACTION=\"Create\"><DATE>"+dateStamp(first.journalDate)+"</DATE><VOUCHERTYPENAME>Journal</VOUCHERTYPENAME><VOUCHERNUMBER>"+xml(first.journalNumber)+"</VOUCHERNUMBER><REFERENCE>"+xml(first.reference??"")+"</REFERENCE><NARRATION>"+xml(first.description??"")+"</NARRATION>"+ledgerLines+"</VOUCHER></TALLYMESSAGE>";
   }).join("");
   content="<ENVELOPE><HEADER><TALLYREQUEST>Import Data</TALLYREQUEST></HEADER><BODY><IMPORTDATA><REQUESTDESC><REPORTNAME>Vouchers</REPORTNAME><STATICVARIABLES><SVCURRENTCOMPANY>"+xml(input.companyName??"")+"</SVCURRENTCOMPANY></STATICVARIABLES></REQUESTDESC><REQUESTDATA>"+vouchers+"</REQUESTDATA></IMPORTDATA></BODY></ENVELOPE>";
   format="xml";contentType="application/xml; charset=utf-8";
  }else content=csv(rows,columns);
  const sha256=createHash("sha256").update(content).digest("hex"),extension=format==="xml"?"xml":"csv",filename="accounting-"+pack+"-"+input.from+"-"+input.to+"."+extension;
  await sequelize.query("INSERT INTO finance.accounting_export_runs(tenant_id,pack_code,export_format,from_date,to_date,row_count,sha256,created_by) VALUES(:tenantId,:pack,:format,:from,:to,:count,:sha256,:userId)",
   {replacements:{tenantId,pack,format,from:input.from,to:input.to,count:rows.length,sha256,userId},transaction:tx});
  return {filename,contentType,content,sha256,rowCount:rows.length,format};
 });
}

export async function listAccountingExportRuns(tenantId:string,limit=100){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>("SELECT id,pack_code,export_format,from_date,to_date,row_count,sha256,created_by,created_at FROM finance.accounting_export_runs WHERE tenant_id=:tenantId ORDER BY created_at DESC LIMIT :limit",
  {replacements:{tenantId,limit:Math.min(Math.max(Math.trunc(limit)||100,1),500)},type:QueryTypes.SELECT,transaction:tx}));
}
