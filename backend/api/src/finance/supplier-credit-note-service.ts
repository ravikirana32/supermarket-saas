import {createHash} from "node:crypto";
import {QueryTypes} from "sequelize";
import {sequelize} from "../db/index.js";
import {withTenantTransaction} from "../tenancy/context.js";
import {createJournalInTransaction} from "./service.js";
const fail=(code:string,statusCode=409):never=>{throw Object.assign(new Error(code),{statusCode});};
const hash=(v:unknown)=>createHash("sha256").update(JSON.stringify(v)).digest("hex");
const milli=(v:string)=>{if(!/^\\d{1,12}(\\.\\d{1,3})?$/.test(v))fail("INVALID_CREDIT_QUANTITY",400);const [w,f=""]=v.split(".");return BigInt(w)*1000n+BigInt(f.padEnd(3,"0"));};
const round=(n:bigint,d:bigint)=>d<=0n?0n:(n+d/2n)/d;
const functional=(amount:bigint,rate:string)=>{
 if(!/^\\d{1,12}(\\.\\d{1,12})?$/.test(rate))fail("SUPPLIER_CREDIT_FX_RATE_INVALID");
 const [w,f=""]=rate.split("."),den=10n**BigInt(f.length),num=BigInt(w)*den+BigInt(f||"0");
 return round(amount*num,den);
};
type Allocation={matchId:string;supplierReturnReceiptLineId:string;quantity:string};
export async function issueSupplierCreditNote(tenantId:string,userId:string,input:{
 invoiceId:string;creditNoteNumber:string;creditDate:string;reason:string;idempotencyKey:string;allocations:Allocation[];
}){
 if(!/^[A-Za-z0-9._:-]{12,120}$/.test(input.idempotencyKey))fail("SUPPLIER_CREDIT_IDEMPOTENCY_KEY_INVALID",400);
 if(!input.reason.trim()||input.reason.trim().length<5)fail("SUPPLIER_CREDIT_REASON_REQUIRED",400);
 if(!input.allocations.length||input.allocations.length>100)fail("SUPPLIER_CREDIT_ALLOCATIONS_REQUIRED",400);
 if(new Set(input.allocations.map(x=>x.matchId)).size!==input.allocations.length||new Set(input.allocations.map(x=>x.supplierReturnReceiptLineId)).size!==input.allocations.length)fail("SUPPLIER_CREDIT_DUPLICATE_MATCH",400);
 const allocations=[...input.allocations].sort((a,b)=>a.matchId.localeCompare(b.matchId));
 const fingerprint=hash({...input,allocations});
 return withTenantTransaction(tenantId,async tx=>{
  await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:key,0))",
   {replacements:{key:tenantId+":supplier-credit:"+input.idempotencyKey},transaction:tx});
  const prior=await sequelize.query<any>(`SELECT id,request_fingerprint AS fingerprint,credit_note_number AS "creditNoteNumber",
   total_minor::text AS "totalMinor",functional_total_minor::text AS "functionalTotalMinor",status,
   journal_entry_id AS "journalEntryId" FROM finance.supplier_credit_notes
   WHERE tenant_id=:tenantId AND idempotency_key=:key`,
   {replacements:{tenantId,key:input.idempotencyKey},type:QueryTypes.SELECT,transaction:tx});
  if(prior.length){if(prior[0].fingerprint!==fingerprint)fail("SUPPLIER_CREDIT_IDEMPOTENCY_CONFLICT");return {...prior[0],replayed:true};}
  const invoices=await sequelize.query<any>(`SELECT i.*,w.store_id FROM finance.supplier_invoices i
   LEFT JOIN store.warehouses w ON w.id=i.warehouse_id AND w.tenant_id=i.tenant_id
   WHERE i.tenant_id=:tenantId AND i.id=:invoiceId AND i.status IN ('posted','partially_paid','paid')
   FOR UPDATE OF i`,
   {replacements:{tenantId,invoiceId:input.invoiceId},type:QueryTypes.SELECT,transaction:tx});
  if(!invoices.length)fail("POSTED_SUPPLIER_INVOICE_NOT_FOUND",404);
  const invoice=invoices[0];
  const settings=await sequelize.query<any>("SELECT functional_currency_code FROM finance.tenant_settings WHERE tenant_id=:tenantId",
   {replacements:{tenantId},type:QueryTypes.SELECT,transaction:tx});
  if(!settings.length)fail("FINANCE_NOT_INITIALIZED",409);
  const functionalCurrency=String(settings[0].functional_currency_code).trim();
  if(String(invoice.functional_currency_code??functionalCurrency).trim()!==functionalCurrency)fail("SUPPLIER_INVOICE_FUNCTIONAL_CURRENCY_MISMATCH");
  const rate=String(invoice.exchange_rate??"1");
  const journalLines:any[]=[];
  let taxableTotal=0n,taxTotal=0n,functionalCreditTotal=0n;
  const prepared:any[]=[];
  for(const allocation of allocations){
   const quantity=milli(allocation.quantity);
   if(quantity<=0n)fail("SUPPLIER_CREDIT_QUANTITY_MUST_BE_POSITIVE",400);
   const rows=await sequelize.query<any>(`SELECT m.id,m.invoice_line_id,m.receipt_line_id,m.matched_quantity::text,
    m.invoice_unit_price_minor::text,m.status AS match_status,l.taxable_minor::text,l.tax_minor::text,
    l.cgst_minor::text,l.sgst_minor::text,l.igst_minor::text,l.cess_minor::text,a.code AS account_code
    FROM procurement.supplier_invoice_receipt_matches m
    JOIN finance.supplier_invoice_lines l ON l.id=m.invoice_line_id AND l.tenant_id=m.tenant_id
    JOIN finance.accounts a ON a.id=l.account_id AND a.tenant_id=l.tenant_id
    WHERE m.tenant_id=:tenantId AND m.id=:matchId AND l.invoice_id=:invoiceId
    FOR UPDATE OF m,l`,
    {replacements:{tenantId,matchId:allocation.matchId,invoiceId:input.invoiceId},type:QueryTypes.SELECT,transaction:tx});
   if(!rows.length)fail("SUPPLIER_GRN_MATCH_NOT_FOUND_FOR_INVOICE",404);
   const m=rows[0];
   const returnEvidence=await sequelize.query<any>(`SELECT srl.id,srl.variant_id,srrl.accepted_quantity::text,
    sr.status AS return_status,sr.supplier_id,srr.outcome,grn.variant_id AS grn_variant_id
    FROM procurement.supplier_return_receipt_lines srrl
    JOIN procurement.supplier_return_receipts srr ON srr.id=srrl.receipt_id AND srr.tenant_id=srrl.tenant_id
    JOIN procurement.supplier_returns sr ON sr.id=srr.return_id AND sr.tenant_id=srr.tenant_id
    JOIN procurement.supplier_return_lines srl ON srl.id=srrl.return_line_id AND srl.tenant_id=srrl.tenant_id
    JOIN procurement.supplier_invoice_receipt_matches irm ON irm.id=:matchId AND irm.tenant_id=srrl.tenant_id
    JOIN warehouse_ops.receipt_lines grn ON grn.id=irm.receipt_line_id AND grn.tenant_id=irm.tenant_id
    WHERE srrl.tenant_id=:tenantId AND srrl.id=:returnReceiptLineId
    FOR SHARE OF srrl,srr,sr,srl,irm,grn`,
    {replacements:{tenantId,matchId:allocation.matchId,returnReceiptLineId:allocation.supplierReturnReceiptLineId},
     type:QueryTypes.SELECT,transaction:tx});
   if(!returnEvidence.length||returnEvidence[0].return_status!=="received_by_supplier"||
     !["accepted","partially_accepted"].includes(returnEvidence[0].outcome)||
     String(returnEvidence[0].supplier_id)!==String(invoice.supplier_id)||
     String(returnEvidence[0].variant_id)!==String(returnEvidence[0].grn_variant_id))
    fail("SUPPLIER_CREDIT_REQUIRES_ACCEPTED_RETURN_RECEIPT_FOR_MATCHED_ITEM",409);
   const priorReturnCredits=await sequelize.query<any>(`SELECT COALESCE(sum(credited_quantity),0)::numeric(18,3)::text quantity
    FROM finance.supplier_credit_note_lines WHERE tenant_id=:tenantId
     AND supplier_return_receipt_line_id=:returnReceiptLineId`,
    {replacements:{tenantId,returnReceiptLineId:allocation.supplierReturnReceiptLineId},type:QueryTypes.SELECT,transaction:tx});
   if(milli(String(priorReturnCredits[0].quantity))+quantity>milli(String(returnEvidence[0].accepted_quantity)))
    fail("SUPPLIER_CREDIT_EXCEEDS_SUPPLIER_ACCEPTED_RETURN_QUANTITY",409);
   const credited=await sequelize.query<any>(`SELECT COALESCE(sum(credited_quantity),0)::numeric(18,3)::text quantity,
    COALESCE(sum(taxable_minor),0)::text taxable,COALESCE(sum(tax_minor),0)::text tax
    FROM finance.supplier_credit_note_lines WHERE tenant_id=:tenantId AND match_id=:matchId`,
    {replacements:{tenantId,matchId:allocation.matchId},type:QueryTypes.SELECT,transaction:tx});
   const previousQuantity=milli(String(credited[0].quantity));
   if(previousQuantity+quantity>milli(String(m.matched_quantity)))fail("SUPPLIER_CREDIT_EXCEEDS_MATCHED_GRN_QUANTITY",409);
   const taxable=(quantity*BigInt(m.invoice_unit_price_minor)+500n)/1000n;
   if(taxable<=0n)fail("SUPPLIER_CREDIT_TAXABLE_VALUE_INVALID",409);
   const priorTaxable=BigInt(credited[0].taxable);
   const originalTaxable=BigInt(m.taxable_minor);
   if(priorTaxable+taxable>originalTaxable)fail("SUPPLIER_CREDIT_EXCEEDS_INVOICE_LINE_VALUE",409);
   const taxComponents:[string,string,string][]=[
    ["1310",String(m.cgst_minor??"0"),"Input CGST reversal"],
    ["1320",String(m.sgst_minor??"0"),"Input SGST reversal"],
    ["1330",String(m.igst_minor??"0"),"Input IGST reversal"],
    ["1340",String(m.cess_minor??"0"),"Input cess reversal"]
   ];
   const componentsTotal=taxComponents.reduce((s,x)=>s+BigInt(x[1]),0n);
   const originalTax=BigInt(m.tax_minor);
   const cumulativeComponent=(component:bigint,cumulative:bigint)=>round(cumulative*component,originalTaxable);
   let tax=0n;const taxLines:any[]=[];
   if(componentsTotal===originalTax&&componentsTotal>0n){
    for(const [code,value,label] of taxComponents){
     const component=BigInt(value),delta=cumulativeComponent(component,priorTaxable+taxable)-cumulativeComponent(component,priorTaxable);
     if(delta>0n){tax+=delta;taxLines.push({accountCode:code,debitMinor:"0",creditMinor:functional(delta,rate).toString(),description:label});}
    }
   }else if(originalTax>0n){
    tax=cumulativeComponent(originalTax,priorTaxable+taxable)-cumulativeComponent(originalTax,priorTaxable);
    if(tax>0n)taxLines.push({accountCode:"1300",debitMinor:"0",creditMinor:functional(tax,rate).toString(),description:"Input GST reversal"});
   }
   const functionalTaxable=functional(taxable,rate),functionalTax=functional(tax,rate);
   journalLines.push({accountCode:m.account_code,debitMinor:"0",creditMinor:functionalTaxable.toString(),description:"Supplier return credit against original invoice expense or asset"});
   journalLines.push(...taxLines);
   taxableTotal+=taxable;taxTotal+=tax;functionalCreditTotal+=functionalTaxable+functionalTax;
   prepared.push({matchId:allocation.matchId,invoiceLineId:m.invoice_line_id,receiptMatchId:m.id,supplierReturnReceiptLineId:allocation.supplierReturnReceiptLineId,
    quantity:allocation.quantity,taxable:taxable.toString(),tax:tax.toString()});
  }
  const total=taxableTotal+taxTotal;
  if(total<=0n||functionalCreditTotal<=0n)fail("SUPPLIER_CREDIT_TOTAL_INVALID",400);
  const invoiceCredits=await sequelize.query<any>(`SELECT COALESCE(sum(total_minor),0)::text amount,
   COALESCE(sum(functional_total_minor),0)::text functional
   FROM finance.supplier_credit_notes WHERE tenant_id=:tenantId AND supplier_invoice_id=:invoiceId AND status='posted'`,
   {replacements:{tenantId,invoiceId:input.invoiceId},type:QueryTypes.SELECT,transaction:tx});
  if(BigInt(invoiceCredits[0].amount)+total>BigInt(invoice.total_minor))fail("SUPPLIER_CREDIT_EXCEEDS_INVOICE_TOTAL",409);
  const payments=await sequelize.query<any>(`SELECT COALESCE(sum(carrying_ap_minor),0)::text carrying
   FROM finance.supplier_payments WHERE tenant_id=:tenantId AND invoice_id=:invoiceId`,
   {replacements:{tenantId,invoiceId:input.invoiceId},type:QueryTypes.SELECT,transaction:tx});
  const outstanding=BigInt(invoice.functional_total_minor??invoice.total_minor)-BigInt(payments[0].carrying)-BigInt(invoiceCredits[0].functional);
  const apDebit=outstanding>0n?(functionalCreditTotal<outstanding?functionalCreditTotal:outstanding):0n;
  const advanceDebit=functionalCreditTotal-apDebit;
  if(apDebit>0n)journalLines.push({accountCode:"2000",debitMinor:apDebit.toString(),creditMinor:"0",description:"Reduce supplier trade payable"});
  if(advanceDebit>0n)journalLines.push({accountCode:"1400",debitMinor:advanceDebit.toString(),creditMinor:"0",description:"Supplier credit balance reclassified as supplier advance"});
  const note=await sequelize.query<any>(`INSERT INTO finance.supplier_credit_notes
   (tenant_id,supplier_invoice_id,credit_note_number,credit_date,currency_code,subtotal_minor,input_tax_minor,total_minor,
    functional_total_minor,reason,status,idempotency_key,request_fingerprint,created_by)
   VALUES(:tenantId,:invoiceId,:number,:date,:currency,:subtotal,:tax,:total,:functional,:reason,'posted',:key,:fingerprint,:userId)
   RETURNING id,credit_note_number AS "creditNoteNumber",total_minor::text AS "totalMinor",
    functional_total_minor::text AS "functionalTotalMinor",status`,
   {replacements:{tenantId,invoiceId:input.invoiceId,number:input.creditNoteNumber.trim(),date:input.creditDate,
    currency:invoice.currency_code,subtotal:taxableTotal.toString(),tax:taxTotal.toString(),total:total.toString(),
    functional:functionalCreditTotal.toString(),reason:input.reason.trim(),key:input.idempotencyKey,fingerprint,userId},
    type:QueryTypes.SELECT,transaction:tx});
  for(const p of prepared)await sequelize.query(`INSERT INTO finance.supplier_credit_note_lines
   (tenant_id,credit_note_id,invoice_line_id,receipt_match_id,supplier_return_receipt_line_id,credited_quantity,taxable_minor,tax_minor)
   VALUES(:tenantId,:noteId,:invoiceLineId,:matchId,:returnReceiptLineId,:quantity,:taxable,:tax)`,
   {replacements:{tenantId,noteId:note[0].id,invoiceLineId:p.invoiceLineId,matchId:p.receiptMatchId,returnReceiptLineId:p.supplierReturnReceiptLineId,
    quantity:p.quantity,taxable:p.taxable,tax:p.tax},transaction:tx});
  const journal=await createJournalInTransaction(tx,tenantId,userId,{entryDate:input.creditDate,
   description:"Supplier credit note "+input.creditNoteNumber,reference:input.creditNoteNumber,
   sourceType:"supplier_credit_note",sourceId:note[0].id,currencyCode:functionalCurrency,lines:journalLines,post:true});
  await sequelize.query("UPDATE finance.supplier_credit_notes SET journal_entry_id=:journalId WHERE tenant_id=:tenantId AND id=:id",
   {replacements:{tenantId,journalId:journal.id,id:note[0].id},transaction:tx});
  return {...note[0],journal,replayed:false};
 });
}
export async function listSupplierCreditNotes(tenantId:string,invoiceId:string){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT n.id,n.credit_note_number AS "creditNoteNumber",
  n.credit_date AS "creditDate",n.currency_code AS "currencyCode",n.subtotal_minor::text AS "subtotalMinor",
  n.input_tax_minor::text AS "inputTaxMinor",n.total_minor::text AS "totalMinor",
  n.functional_total_minor::text AS "functionalTotalMinor",n.reason,n.status,
  n.journal_entry_id AS "journalEntryId",n.created_at AS "createdAt"
  FROM finance.supplier_credit_notes n WHERE n.tenant_id=:tenantId AND n.supplier_invoice_id=:invoiceId
  ORDER BY n.credit_date DESC,n.created_at DESC`,
  {replacements:{tenantId,invoiceId},type:QueryTypes.SELECT,transaction:tx}));
}
