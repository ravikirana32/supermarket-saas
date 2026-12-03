import {createHash} from "node:crypto";
import {QueryTypes} from "sequelize";
import {sequelize} from "../db/index.js";
import {withTenantTransaction} from "../tenancy/context.js";
const fail=(code:string,statusCode=409):never=>{throw Object.assign(new Error(code),{statusCode});};
const hash=(v:unknown)=>createHash("sha256").update(JSON.stringify(v)).digest("hex");
const milli=(v:string)=>{if(!/^\\d{1,12}(\\.\\d{1,3})?$/.test(v))fail("SUPPLIER_DEBIT_CLAIM_QUANTITY_INVALID",400);const [w,f=""]=v.split(".");return BigInt(w)*1000n+BigInt(f.padEnd(3,"0"));};
const round=(n:bigint,d:bigint)=>d<=0n?0n:(n+d/2n)/d;
type Allocation={matchId:string;supplierReturnReceiptLineId:string;quantity:string};
export async function createSupplierDebitNoteClaim(tenantId:string,userId:string,input:{
 invoiceId:string;claimNumber:string;claimDate:string;reason:string;idempotencyKey:string;allocations:Allocation[];
}){
 if(!/^[A-Za-z0-9._:-]{12,120}$/.test(input.idempotencyKey))fail("SUPPLIER_DEBIT_CLAIM_IDEMPOTENCY_KEY_INVALID",400);
 if(input.reason.trim().length<5||!input.allocations.length||input.allocations.length>100)fail("SUPPLIER_DEBIT_CLAIM_INPUT_INVALID",400);
 if(new Set(input.allocations.map(x=>x.matchId)).size!==input.allocations.length||
    new Set(input.allocations.map(x=>x.supplierReturnReceiptLineId)).size!==input.allocations.length)
  fail("SUPPLIER_DEBIT_CLAIM_DUPLICATE_ALLOCATION",400);
 const allocations=[...input.allocations].sort((a,b)=>a.matchId.localeCompare(b.matchId));
 const fingerprint=hash({...input,allocations});
 return withTenantTransaction(tenantId,async tx=>{
  await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:key,0))",
   {replacements:{key:tenantId+":supplier-debit-claim:"+input.idempotencyKey},transaction:tx});
  const prior=await sequelize.query<any>(`SELECT id,request_fingerprint AS fingerprint,claim_number AS "claimNumber",
   total_minor::text AS "totalMinor",status FROM finance.supplier_debit_note_claims
   WHERE tenant_id=:tenantId AND idempotency_key=:key`,
   {replacements:{tenantId,key:input.idempotencyKey},type:QueryTypes.SELECT,transaction:tx});
  if(prior.length){if(prior[0].fingerprint!==fingerprint)fail("SUPPLIER_DEBIT_CLAIM_IDEMPOTENCY_CONFLICT");return {...prior[0],replayed:true};}
  const invoices=await sequelize.query<any>(`SELECT id,supplier_id,currency_code,status FROM finance.supplier_invoices
   WHERE tenant_id=:tenantId AND id=:invoiceId AND status IN ('posted','partially_paid','paid') FOR UPDATE`,
   {replacements:{tenantId,invoiceId:input.invoiceId},type:QueryTypes.SELECT,transaction:tx});
  if(!invoices.length)fail("POSTED_SUPPLIER_INVOICE_NOT_FOUND",404);
  let total=0n;const prepared:any[]=[];let returnId:string|null=null;
  for(const a of allocations){
   const q=milli(a.quantity);if(q<=0n)fail("SUPPLIER_DEBIT_CLAIM_QUANTITY_MUST_BE_POSITIVE",400);
   const matches=await sequelize.query<any>(`SELECT m.id,m.invoice_line_id,m.receipt_line_id,m.matched_quantity::text,
    m.invoice_unit_price_minor::text,l.taxable_minor::text,l.tax_minor::text,
    grn.variant_id AS grn_variant_id
    FROM procurement.supplier_invoice_receipt_matches m
    JOIN finance.supplier_invoice_lines l ON l.id=m.invoice_line_id AND l.tenant_id=m.tenant_id
    JOIN warehouse_ops.receipt_lines grn ON grn.id=m.receipt_line_id AND grn.tenant_id=m.tenant_id
    WHERE m.tenant_id=:tenantId AND m.id=:matchId AND l.invoice_id=:invoiceId
    FOR SHARE OF m,l,grn`,
    {replacements:{tenantId,matchId:a.matchId,invoiceId:input.invoiceId},type:QueryTypes.SELECT,transaction:tx});
   if(!matches.length)fail("SUPPLIER_DEBIT_CLAIM_GRN_MATCH_NOT_FOUND",404);
   const returns=await sequelize.query<any>(`SELECT srrl.id,srrl.return_id,srrl.accepted_quantity::text,
    sr.supplier_id,sr.status,srr.outcome,srl.variant_id
    FROM procurement.supplier_return_receipt_lines srrl
    JOIN procurement.supplier_return_receipts srr ON srr.id=srrl.receipt_id AND srr.tenant_id=srrl.tenant_id
    JOIN procurement.supplier_returns sr ON sr.id=srr.return_id AND sr.tenant_id=srr.tenant_id
    JOIN procurement.supplier_return_lines srl ON srl.id=srrl.return_line_id AND srl.tenant_id=srrl.tenant_id
    WHERE srrl.tenant_id=:tenantId AND srrl.id=:returnLineId FOR SHARE OF srrl,srr,sr,srl`,
    {replacements:{tenantId,returnLineId:a.supplierReturnReceiptLineId},type:QueryTypes.SELECT,transaction:tx});
   if(!returns.length||returns[0].status!=="received_by_supplier"||
    !["accepted","partially_accepted"].includes(returns[0].outcome)||
    String(returns[0].supplier_id)!==String(invoices[0].supplier_id)||
    String(returns[0].variant_id)!==String(matches[0].grn_variant_id))
    fail("SUPPLIER_DEBIT_CLAIM_REQUIRES_ACCEPTED_RETURN_EVIDENCE",409);
   if(returnId&&returnId!==returns[0].return_id)fail("SUPPLIER_DEBIT_CLAIM_SINGLE_RETURN_REQUIRED",400);
   returnId=returns[0].return_id;
   const priorQty=await sequelize.query<any>(`SELECT COALESCE(sum(l.claimed_quantity),0)::numeric(18,3)::text quantity
    FROM finance.supplier_debit_note_claim_lines l JOIN finance.supplier_debit_note_claims c
     ON c.id=l.claim_id AND c.tenant_id=l.tenant_id
    WHERE l.tenant_id=:tenantId AND l.supplier_return_receipt_line_id=:returnLineId AND c.status<>'rejected'`,
    {replacements:{tenantId,returnLineId:a.supplierReturnReceiptLineId},type:QueryTypes.SELECT,transaction:tx});
   if(milli(String(priorQty[0].quantity))+q>milli(String(returns[0].accepted_quantity)))
    fail("SUPPLIER_DEBIT_CLAIM_EXCEEDS_ACCEPTED_RETURN_QUANTITY",409);
   const taxable=(q*BigInt(matches[0].invoice_unit_price_minor)+500n)/1000n;
   const originalTaxable=BigInt(matches[0].taxable_minor),originalTax=BigInt(matches[0].tax_minor);
   const tax=round(taxable*originalTax,originalTaxable);
   if(taxable<=0n||taxable>originalTaxable)fail("SUPPLIER_DEBIT_CLAIM_VALUE_INVALID",409);
   const previousValue=await sequelize.query<any>(`SELECT COALESCE(sum(l.taxable_minor),0)::text taxable,
    COALESCE(sum(l.tax_minor),0)::text tax
    FROM finance.supplier_debit_note_claim_lines l JOIN finance.supplier_debit_note_claims c
     ON c.id=l.claim_id AND c.tenant_id=l.tenant_id
    WHERE l.tenant_id=:tenantId AND l.invoice_line_id=:invoiceLineId AND c.status<>'rejected'`,
    {replacements:{tenantId,invoiceLineId:matches[0].invoice_line_id},type:QueryTypes.SELECT,transaction:tx});
   const priorTaxable=BigInt(previousValue[0].taxable),priorTax=BigInt(previousValue[0].tax);
   if(priorTaxable+taxable>originalTaxable)fail("SUPPLIER_DEBIT_CLAIM_EXCEEDS_INVOICE_LINE_VALUE",409);
   const cumulativeTax=round((priorTaxable+taxable)*originalTax,originalTaxable);
   tax=cumulativeTax-priorTax;
   if(tax<0n||priorTax+tax>originalTax)fail("SUPPLIER_DEBIT_CLAIM_TAX_ALLOCATION_INVALID",409);
   total+=taxable+tax;prepared.push({matchId:a.matchId,returnLineId:a.supplierReturnReceiptLineId,
    invoiceLineId:matches[0].invoice_line_id,quantity:a.quantity,taxable:taxable.toString(),tax:tax.toString()});
  }
  if(total<=0n)fail("SUPPLIER_DEBIT_CLAIM_TOTAL_INVALID",400);
  const head=await sequelize.query<any>(`INSERT INTO finance.supplier_debit_note_claims
   (tenant_id,supplier_invoice_id,supplier_return_id,claim_number,claim_date,currency_code,total_minor,
    status,reason,idempotency_key,request_fingerprint,created_by)
   VALUES(:tenantId,:invoiceId,:returnId,:number,:date,:currency,:total,'issued',:reason,:key,:fingerprint,:userId)
   RETURNING id,claim_number AS "claimNumber",claim_date AS "claimDate",currency_code AS "currencyCode",
    total_minor::text AS "totalMinor",status`,
   {replacements:{tenantId,invoiceId:input.invoiceId,returnId,number:input.claimNumber.trim(),date:input.claimDate,
    currency:invoices[0].currency_code,total:total.toString(),reason:input.reason.trim(),key:input.idempotencyKey,fingerprint,userId},
    type:QueryTypes.SELECT,transaction:tx});
  for(const p of prepared)await sequelize.query(`INSERT INTO finance.supplier_debit_note_claim_lines
   (tenant_id,claim_id,invoice_line_id,match_id,supplier_return_receipt_line_id,claimed_quantity,taxable_minor,tax_minor)
   VALUES(:tenantId,:claimId,:invoiceLineId,:matchId,:returnLineId,:quantity,:taxable,:tax)`,
   {replacements:{tenantId,claimId:head[0].id,invoiceLineId:p.invoiceLineId,matchId:p.matchId,
    returnLineId:p.returnLineId,quantity:p.quantity,taxable:p.taxable,tax:p.tax},transaction:tx});
  await sequelize.query(`INSERT INTO finance.supplier_debit_note_claim_events
   (tenant_id,claim_id,event_type,note,actor_user_id) VALUES(:tenantId,:claimId,'issued',:note,:userId)`,
   {replacements:{tenantId,claimId:head[0].id,note:input.reason.trim(),userId},transaction:tx});
  return {...head[0],replayed:false};
 });
}
export async function listSupplierDebitNoteClaims(tenantId:string,invoiceId:string){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT c.id,c.claim_number AS "claimNumber",
  c.claim_date AS "claimDate",c.currency_code AS "currencyCode",c.total_minor::text AS "totalMinor",
  c.settled_minor::text AS "settledMinor",c.status,c.reason,c.supplier_response_reference AS "supplierResponseReference",
  c.supplier_response_note AS "supplierResponseNote",c.created_at AS "createdAt",
  COALESCE(json_agg(json_build_object('matchId',l.match_id,'returnReceiptLineId',l.supplier_return_receipt_line_id,
   'quantity',l.claimed_quantity::text,'taxableMinor',l.taxable_minor::text,'taxMinor',l.tax_minor::text))
   FILTER(WHERE l.id IS NOT NULL),'[]'::json) AS allocations
  FROM finance.supplier_debit_note_claims c LEFT JOIN finance.supplier_debit_note_claim_lines l
   ON l.claim_id=c.id AND l.tenant_id=c.tenant_id
  WHERE c.tenant_id=:tenantId AND c.supplier_invoice_id=:invoiceId
  GROUP BY c.id ORDER BY c.claim_date DESC,c.created_at DESC`,
  {replacements:{tenantId,invoiceId},type:QueryTypes.SELECT,transaction:tx}));
}
export async function respondToSupplierDebitNoteClaim(tenantId:string,userId:string,claimId:string,input:{
 decision:"acknowledge"|"reject";note:string;reference?:string|null;
}){
 if(input.note.trim().length<5)fail("SUPPLIER_DEBIT_CLAIM_RESPONSE_NOTE_REQUIRED",400);
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT id,status FROM finance.supplier_debit_note_claims
   WHERE tenant_id=:tenantId AND id=:id FOR UPDATE`,
   {replacements:{tenantId,id:claimId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)fail("SUPPLIER_DEBIT_CLAIM_NOT_FOUND",404);
  if(rows[0].status!=="issued")fail("SUPPLIER_DEBIT_CLAIM_NOT_AWAITING_RESPONSE",409);
  const status=input.decision==="acknowledge"?"acknowledged":"rejected";
  const updated=await sequelize.query<any>(`UPDATE finance.supplier_debit_note_claims SET status=:status,
   supplier_response_reference=:reference,supplier_response_note=:note,responded_at=now(),updated_at=now()
   WHERE tenant_id=:tenantId AND id=:id RETURNING id,status`,
   {replacements:{tenantId,id:claimId,status,reference:input.reference?.trim()||null,note:input.note.trim()},
    type:QueryTypes.SELECT,transaction:tx});
  await sequelize.query(`INSERT INTO finance.supplier_debit_note_claim_events
   (tenant_id,claim_id,event_type,note,actor_user_id) VALUES(:tenantId,:claimId,:event,:note,:userId)`,
   {replacements:{tenantId,claimId,event:status,note:input.note.trim(),userId},transaction:tx});
  return updated[0];
 });
}
export async function settleSupplierDebitNoteClaim(tenantId:string,userId:string,claimId:string,input:{
 creditNoteId:string;idempotencyKey:string;note:string;
}){
 if(!/^[A-Za-z0-9._:-]{12,120}$/.test(input.idempotencyKey)||input.note.trim().length<5)
  fail("SUPPLIER_DEBIT_CLAIM_SETTLEMENT_INPUT_INVALID",400);
 return withTenantTransaction(tenantId,async tx=>{
  await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:key,0))",
   {replacements:{key:tenantId+":supplier-debit-claim-settle:"+input.idempotencyKey},transaction:tx});
  const prior=await sequelize.query<any>(`SELECT id,claim_id AS "claimId",supplier_credit_note_id AS "creditNoteId",
   settled_minor::text AS "settledMinor" FROM finance.supplier_debit_note_claim_settlements
   WHERE tenant_id=:tenantId AND idempotency_key=:key`,
   {replacements:{tenantId,key:input.idempotencyKey},type:QueryTypes.SELECT,transaction:tx});
  if(prior.length){if(prior[0].claimId!==claimId||prior[0].creditNoteId!==input.creditNoteId)fail("SUPPLIER_DEBIT_CLAIM_SETTLEMENT_IDEMPOTENCY_CONFLICT");return {...prior[0],replayed:true};}
  const claims=await sequelize.query<any>(`SELECT c.id,c.supplier_invoice_id,c.total_minor::text,c.settled_minor::text,c.status
   FROM finance.supplier_debit_note_claims c WHERE c.tenant_id=:tenantId AND c.id=:claimId FOR UPDATE`,
   {replacements:{tenantId,claimId},type:QueryTypes.SELECT,transaction:tx});
  if(!claims.length||!["acknowledged","partially_settled"].includes(claims[0].status))fail("ACKNOWLEDGED_SUPPLIER_DEBIT_CLAIM_REQUIRED",409);
  const notes=await sequelize.query<any>(`SELECT id,supplier_invoice_id,total_minor::text,status
   FROM finance.supplier_credit_notes WHERE tenant_id=:tenantId AND id=:creditNoteId FOR SHARE`,
   {replacements:{tenantId,creditNoteId:input.creditNoteId},type:QueryTypes.SELECT,transaction:tx});
  if(!notes.length||notes[0].status!=="posted"||notes[0].supplier_invoice_id!==claims[0].supplier_invoice_id)
   fail("POSTED_CREDIT_NOTE_FOR_SAME_INVOICE_REQUIRED",409);
  const amount=BigInt(notes[0].total_minor),remaining=BigInt(claims[0].total_minor)-BigInt(claims[0].settled_minor);
  if(amount<=0n||amount>remaining)fail("SUPPLIER_CREDIT_NOTE_EXCEEDS_DEBIT_CLAIM_BALANCE",409);
  const inserted=await sequelize.query<any>(`INSERT INTO finance.supplier_debit_note_claim_settlements
   (tenant_id,claim_id,supplier_credit_note_id,settled_minor,idempotency_key,note,created_by)
   VALUES(:tenantId,:claimId,:creditNoteId,:amount,:key,:note,:userId)
   RETURNING id,settled_minor::text AS "settledMinor"`,
   {replacements:{tenantId,claimId,creditNoteId:input.creditNoteId,amount:amount.toString(),key:input.idempotencyKey,note:input.note.trim(),userId},
    type:QueryTypes.SELECT,transaction:tx});
  const next=BigInt(claims[0].settled_minor)+amount;
  const status=next===BigInt(claims[0].total_minor)?"settled":"partially_settled";
  await sequelize.query("UPDATE finance.supplier_debit_note_claims SET settled_minor=:settled,status=:status,updated_at=now() WHERE tenant_id=:tenantId AND id=:claimId",
   {replacements:{tenantId,claimId,settled:next.toString(),status},transaction:tx});
  await sequelize.query(`INSERT INTO finance.supplier_debit_note_claim_events
   (tenant_id,claim_id,event_type,note,actor_user_id) VALUES(:tenantId,:claimId,'credit_note_settled',:note,:userId)`,
   {replacements:{tenantId,claimId,note:input.note.trim(),userId},transaction:tx});
  return {...inserted[0],status,replayed:false};
 });
}
