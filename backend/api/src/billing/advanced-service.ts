import { createHash } from "node:crypto";
import { QueryTypes, type Transaction } from "sequelize";
import { sequelize } from "../db/index.js";
import { postExchangeReturnJournalInTransaction, postRefundJournalInTransaction } from "../finance/service.js";
import { withTenantTransaction } from "../tenancy/context.js";
import { returnSerialUnitsInTransaction } from "../inventory/batch-operations-service.js";
import { createCheckout, getReceipt, quoteCheckout } from "./service.js";
import { resolveProviderEventDisposition } from "./provider-event-contract.js";
import { refundRetryStatusAfterProviderCallback, hasRefundProviderReferenceConflict } from "./refund-recovery-contract.js";
import { assertExchangeCreditLinkage, deriveExchangeSettlementStatus } from "./exchange-settlement-contract.js";
import { refundCustomerNotificationKey } from "./refund-customer-notification-contract.js";
import { reverseLoyaltyRedemptionForConfirmedBillRefundInTransaction,reverseLoyaltyCampaignAwardsForConfirmedRefundInTransaction } from "../loyalty/service.js";


/** Queue a transactional customer notification in the same transaction as the refund outcome. */
async function enqueueRefundCustomerStatusNotificationInTransaction(tx:Transaction,tenantId:string,refundIntentId:string,status:"confirmed"|"failed"){
 await sequelize.query(`INSERT INTO identity.notification_outbox
  (tenant_id,user_id,channel,template_code,destination,payload,idempotency_key)
  SELECT r.tenant_id,u.id,
   CASE WHEN NULLIF(btrim(u.email),'') IS NOT NULL THEN 'email' ELSE 'sms' END,
   'commerce.pos_refund.status',COALESCE(NULLIF(btrim(u.email),''),NULLIF(btrim(u.phone),'')),
   jsonb_build_object('refundId',r.id,'status',r.status,'amountMinor',r.amount_minor::text,
    'currencyCode',r.currency_code,'billNumber',b.bill_number,'updatedAt',now()),
   :idempotencyKey
  FROM billing.refund_intents r
  JOIN billing.bill_adjustments a ON a.id=r.adjustment_id AND a.tenant_id=r.tenant_id
  JOIN billing.bills b ON b.id=a.original_bill_id AND b.tenant_id=a.tenant_id
  JOIN commerce.customers c ON c.id=CASE WHEN b.customer_reference ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
    THEN b.customer_reference::uuid ELSE NULL END AND c.tenant_id=b.tenant_id AND c.status='active'
  JOIN identity.users u ON u.id=c.user_id AND u.status='active'
  WHERE r.tenant_id=:tenantId AND r.id=:refundIntentId AND r.status=:status
   AND (NULLIF(btrim(u.email),'') IS NOT NULL OR NULLIF(btrim(u.phone),'') IS NOT NULL)
  ON CONFLICT(idempotency_key) WHERE idempotency_key IS NOT NULL DO NOTHING`,
  {replacements:{tenantId,refundIntentId,status,idempotencyKey:refundCustomerNotificationKey(refundIntentId,status)},transaction:tx});
}

type AdjustmentLine={billLineId:string;quantity:string;disposition:"sellable"|"damaged"|"quarantine"|"no_restock"};
const sha256=(v:string)=>createHash("sha256").update(v).digest("hex");
const qty=/^\d{1,12}(\.\d{1,3})?$/;
function fail(code:string,statusCode=409):never{throw Object.assign(new Error(code),{statusCode});}


const quantityMilli=(value:string)=>{const [whole,fraction=""]=value.split(".");return BigInt(whole)*1000n+BigInt((fraction+"000").slice(0,3));};
const roundRatio=(amount:bigint,numerator:bigint,denominator:bigint)=> (amount*numerator+denominator/2n)/denominator;
export function calculateExchangeNet(returnedMinor:bigint,replacementMinor:bigint){
 const delta=replacementMinor-returnedMinor;
 const settlement:"customer_due"|"customer_refund"|"even"=delta>0n?"customer_due":delta<0n?"customer_refund":"even";
 return {returnedMinor:returnedMinor.toString(),replacementMinor:replacementMinor.toString(),netMinor:(delta<0n?-delta:delta).toString(),settlement};
}

/** Price and validate an exchange before posting either leg. This is a preview only; it deliberately does not mutate stock or financial ledgers. */
/**
 * Posts return and replacement checkout mutations in one tenant transaction.
 * Refund intent creation is optional; external settlement remains asynchronous.
 */
export async function createAtomicExchange(
 tenantId:string,
 actorId:string,
 input:{
  idempotencyKey:string;
  adjustment:Parameters<typeof createAdjustment>[2];
  checkout:Parameters<typeof createCheckout>[2];
  refund?:Omit<Parameters<typeof createRefundIntent>[1],"adjustmentId"|"amountMinor">;
 }
){
 if(!/^[A-Za-z0-9._:-]{12,120}$/.test(input.idempotencyKey))fail("INVALID_EXCHANGE_IDEMPOTENCY_KEY",400);
 if(input.adjustment.type!=="exchange")fail("EXCHANGE_ADJUSTMENT_TYPE_REQUIRED",400);
 if(input.adjustment.storeId!==input.checkout.storeId)fail("EXCHANGE_STORE_MISMATCH",400);
 if(input.checkout.promotionCode||input.checkout.promotionCodes?.length)fail("EXCHANGE_PROMOTIONS_NOT_SUPPORTED",409);
 const fingerprint=sha256(JSON.stringify({adjustment:input.adjustment,checkout:input.checkout,refund:input.refund??null}));
 const priorRead=await withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT id,request_fingerprint,result_payload FROM billing.exchanges
  WHERE tenant_id=:tenantId AND idempotency_key=:key`,{replacements:{tenantId,key:input.idempotencyKey},type:QueryTypes.SELECT,transaction:tx}));
 if(priorRead.length){if(priorRead[0].request_fingerprint!==fingerprint)fail("EXCHANGE_IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_REQUEST");
  return {...priorRead[0].result_payload,replayed:true,exchangeId:priorRead[0].id};}
 const quote=await quoteExchange(tenantId,{billId:input.adjustment.billId,storeId:input.adjustment.storeId,
  returnLines:input.adjustment.lines,replacementLines:input.checkout.lines});
 return withTenantTransaction(tenantId,async tx=>{
  await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:k,0))",
   {replacements:{k:`${tenantId}:exchange:${input.idempotencyKey}`},transaction:tx});
  const prior=await sequelize.query<any>(`SELECT id,request_fingerprint,result_payload FROM billing.exchanges
   WHERE tenant_id=:tenantId AND idempotency_key=:key FOR UPDATE`,
   {replacements:{tenantId,key:input.idempotencyKey},type:QueryTypes.SELECT,transaction:tx});
  if(prior.length){
   if(prior[0].request_fingerprint!==fingerprint)fail("EXCHANGE_IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_REQUEST");
   return {...prior[0].result_payload,replayed:true,exchangeId:prior[0].id};
  }
  const adjustment=await createAdjustment(tenantId,actorId,{
   ...input.adjustment,idempotencyKey:`${input.idempotencyKey}:return`
  },tx);
  const returnSnapshot=await sequelize.query<any>(`SELECT subtotal_minor::text,tax_minor::text,total_minor::text,currency_code
   FROM billing.bill_adjustments WHERE tenant_id=:tenantId AND id=:id`,
   {replacements:{tenantId,id:adjustment.id},type:QueryTypes.SELECT,transaction:tx});
  const quotedReturnNet=quote.returnLines.reduce((sum:any,line:any)=>sum+BigInt(line.taxableMinor),0n);
  const quotedReturnTax=quote.returnLines.reduce((sum:any,line:any)=>sum+BigInt(line.taxMinor),0n);
  if(!returnSnapshot.length||BigInt(returnSnapshot[0].subtotal_minor)!==quotedReturnNet||
     BigInt(returnSnapshot[0].tax_minor)!==quotedReturnTax||BigInt(returnSnapshot[0].total_minor)!==BigInt(quote.returnedMinor)||
     String(returnSnapshot[0].currency_code).trim()!==quote.currencyCode)fail("EXCHANGE_RETURN_QUOTE_CHANGED",409);
  const replacementAmount=BigInt(quote.replacementMinor),returnedAmount=BigInt(returnSnapshot[0].total_minor);
  if(replacementAmount<=0n||returnedAmount<=0n)fail("ZERO_VALUE_EXCHANGE_NOT_SUPPORTED",409);
  await postExchangeReturnJournalInTransaction(tx,tenantId,actorId,String(adjustment.id));
  const exchangeCredit=returnedAmount<replacementAmount?returnedAmount:replacementAmount;
  const checkout=await createCheckout(tenantId,actorId,{
   ...input.checkout,idempotencyKey:`${input.idempotencyKey}:replacement`,
   exchangeAdjustmentId:String(adjustment.id),exchangeCreditMinor:exchangeCredit.toString()
  },tx);
  const replacementBill=(checkout as any).bill;
  if(!replacementBill?.id)fail("EXCHANGE_REPLACEMENT_BILL_MISSING",409);
  const replacementSnapshot=await sequelize.query<any>(`SELECT id,subtotal_minor::text,discount_minor::text,taxable_minor::text,
   tax_minor::text,total_minor::text,currency_code FROM billing.bills WHERE tenant_id=:tenantId AND id=:billId`,
   {replacements:{tenantId,billId:replacementBill?.id},type:QueryTypes.SELECT,transaction:tx});
  const postedReplacement=replacementSnapshot[0];
  const expected=quote.replacementQuote;
  if(!postedReplacement||BigInt(postedReplacement.subtotal_minor)!==BigInt(expected.subtotalMinor)||
     BigInt(postedReplacement.discount_minor)!==BigInt(expected.discountMinor)||
     BigInt(postedReplacement.taxable_minor)!==BigInt(expected.taxableMinor)||
     BigInt(postedReplacement.tax_minor)!==BigInt(expected.taxMinor)||
     BigInt(postedReplacement.total_minor)!==replacementAmount||String(postedReplacement.currency_code).trim()!==quote.currencyCode)
   fail("EXCHANGE_REPLACEMENT_QUOTE_CHANGED",409);
  const settlement=calculateExchangeNet(returnedAmount,replacementAmount);
  const settlementDetails={...settlement,exchangeCreditMinor:exchangeCredit.toString(),
   customerDueMinor:settlement.settlement==="customer_due"?settlement.netMinor:"0",
   customerRefundMinor:settlement.settlement==="customer_refund"?settlement.netMinor:"0"};
  if(settlement.settlement==="customer_refund"&&!input.refund)fail("EXCHANGE_REFUND_INTENT_REQUIRED",409);
  if(settlement.settlement!=="customer_refund"&&input.refund)fail("EXCHANGE_REFUND_NOT_DUE",409);
  const refund=input.refund?await createRefundIntent(tenantId,{
   ...input.refund,adjustmentId:String(adjustment.id),amountMinor:settlement.netMinor,
   idempotencyKey:`${input.idempotencyKey}:refund`
  },tx):null;
  const result={exchangeIdempotencyKey:input.idempotencyKey,requestFingerprint:fingerprint,quote,
   settlement:settlementDetails,adjustment,checkout,refund,atomic:true,
   notice:"Return and replacement mutations are committed atomically. Payment/refund settlement remains subject to the existing tender and refund workflows."};
  const inserted=await sequelize.query<any>(`INSERT INTO billing.exchanges
   (tenant_id,idempotency_key,request_fingerprint,original_bill_id,store_id,adjustment_id,replacement_bill_id,
    currency_code,returned_minor,replacement_minor,net_minor,settlement_type,quote_snapshot,result_payload,created_by)
   VALUES(:tenantId,:key,:fingerprint,:originalBillId,:storeId,:adjustmentId,:replacementBillId,:currency,
    :returned,:replacement,:net,:settlement,:quote::jsonb,:result::jsonb,:actorId)
   RETURNING id`,{replacements:{tenantId,key:input.idempotencyKey,fingerprint,originalBillId:input.adjustment.billId,
    storeId:input.adjustment.storeId,adjustmentId:adjustment.id,replacementBillId:replacementBill.id,
    currency:quote.currencyCode,returned:settlement.returnedMinor,replacement:settlement.replacementMinor,
    net:settlement.netMinor,settlement:settlement.settlement,quote:JSON.stringify(quote),result:JSON.stringify(result),actorId},
    type:QueryTypes.SELECT,transaction:tx});
  const linkedCredits=await sequelize.query<any>(`UPDATE billing.exchange_bill_credits SET exchange_id=:exchangeId
   WHERE tenant_id=:tenantId AND bill_id=:billId AND adjustment_id=:adjustmentId
   RETURNING amount_minor::text,currency_code,exchange_id`,
   {replacements:{tenantId,exchangeId:inserted[0].id,billId:replacementBill.id,adjustmentId:adjustment.id},
    type:QueryTypes.SELECT,transaction:tx});
  try {
   assertExchangeCreditLinkage(linkedCredits,{amountMinor:exchangeCredit.toString(),
    currencyCode:quote.currencyCode,exchangeId:String(inserted[0].id)});
  } catch {
   fail("EXCHANGE_CREDIT_LINKAGE_INTEGRITY_FAILED",409);
  }
  return {...result,exchangeId:inserted[0].id,replayed:false};
 });
}


export async function getExchangeReceipt(tenantId:string,exchangeId:string){
 const data=await withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT e.id,e.original_bill_id,e.adjustment_id,e.replacement_bill_id,e.store_id,
   e.currency_code,e.returned_minor::text,e.replacement_minor::text,e.net_minor::text,e.settlement_type,
   rb.status AS replacement_bill_status,e.quote_snapshot,e.created_at,e.created_by,a.adjustment_number,a.reason_code,a.reason,a.status AS adjustment_status,
   COALESCE((SELECT c.amount_minor::text FROM billing.exchange_bill_credits c WHERE c.tenant_id=e.tenant_id AND c.exchange_id=e.id), '0') AS exchange_credit_minor,
   COALESCE((SELECT jsonb_agg(jsonb_build_object('id',r.id,'method',r.method,'amountMinor',r.amount_minor::text,
    'status',r.status,'providerReference',r.provider_reference,'createdAt',r.created_at) ORDER BY r.created_at)
    FROM billing.refund_intents r WHERE r.tenant_id=e.tenant_id AND r.adjustment_id=e.adjustment_id),'[]'::jsonb) AS refunds,
   (SELECT jsonb_agg(jsonb_build_object('id',j.id,'journalNumber',j.journal_number,'sourceType',j.source_type,'sourceId',j.source_id,'status',j.status,
     'debitMinor',(SELECT COALESCE(SUM(l.debit_minor),0)::text FROM finance.journal_lines l WHERE l.tenant_id=j.tenant_id AND l.journal_entry_id=j.id),
     'creditMinor',(SELECT COALESCE(SUM(l.credit_minor),0)::text FROM finance.journal_lines l WHERE l.tenant_id=j.tenant_id AND l.journal_entry_id=j.id),
     'lineCount',(SELECT count(*)::int FROM finance.journal_lines l WHERE l.tenant_id=j.tenant_id AND l.journal_entry_id=j.id),
     'balanced',(SELECT count(*)>=2 AND COALESCE(SUM(l.debit_minor),0)=COALESCE(SUM(l.credit_minor),0) FROM finance.journal_lines l WHERE l.tenant_id=j.tenant_id AND l.journal_entry_id=j.id))
    ORDER BY j.created_at) FROM finance.journal_entries j WHERE j.tenant_id=e.tenant_id AND
    ((j.source_type='pos_exchange_return' AND j.source_id=e.adjustment_id::text) OR
     (j.source_type='pos_bill' AND j.source_id=e.replacement_bill_id::text) OR
     (j.source_type='pos_refund' AND j.source_id IN (SELECT r.id::text FROM billing.refund_intents r
       WHERE r.tenant_id=e.tenant_id AND r.adjustment_id=e.adjustment_id)))) AS journals
   FROM billing.exchanges e
   JOIN billing.bill_adjustments a ON a.id=e.adjustment_id AND a.tenant_id=e.tenant_id
   JOIN billing.bills rb ON rb.id=e.replacement_bill_id AND rb.tenant_id=e.tenant_id
   WHERE e.tenant_id=:tenantId AND e.id=:exchangeId`,
   {replacements:{tenantId,exchangeId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)fail("EXCHANGE_NOT_FOUND",404);
  const adjustmentLines=await sequelize.query<any>(`SELECT original_bill_line_id AS "originalBillLineId",variant_id AS "variantId",
   batch_id AS "batchId",quantity::text,disposition,unit_net_minor::text AS "unitNetMinor",tax_minor::text AS "taxMinor",total_minor::text AS "totalMinor"
   FROM billing.adjustment_lines WHERE tenant_id=:tenantId AND adjustment_id=:adjustmentId ORDER BY id`,
   {replacements:{tenantId,adjustmentId:rows[0].adjustment_id},type:QueryTypes.SELECT,transaction:tx});
  const tenders=await sequelize.query<any>(`SELECT id,method,status,amount_minor::text AS "amountMinor",
   provider_code AS "providerCode",provider_reference AS "providerReference"
   FROM billing.tenders WHERE tenant_id=:tenantId AND bill_id=:billId ORDER BY tender_number`,
   {replacements:{tenantId,billId:rows[0].replacement_bill_id},type:QueryTypes.SELECT,transaction:tx});
  const paymentCases=await sequelize.query<any>(`SELECT id,provider_code AS "providerCode",provider_event_id AS "providerEventId",
   reason,status,created_at AS "createdAt"
   FROM billing.payment_reconciliation_cases WHERE tenant_id=:tenantId AND bill_id=:billId AND status='open'
   ORDER BY created_at,id`,
   {replacements:{tenantId,billId:rows[0].replacement_bill_id},type:QueryTypes.SELECT,transaction:tx});
  const retryRows=await sequelize.query<any>(`SELECT j.id,j.status,j.attempt_no AS "attemptNo",
   EXISTS(SELECT 1 FROM billing.refund_retry_dispatch_events ev
     WHERE ev.tenant_id=j.tenant_id AND ev.retry_job_id=j.id AND ev.event_type='provider_reference_conflict') AS "providerReferenceConflict"
   FROM billing.refund_retry_jobs j
   JOIN billing.refund_intents r ON r.id=j.new_refund_intent_id AND r.tenant_id=j.tenant_id
   WHERE j.tenant_id=:tenantId AND r.adjustment_id=:adjustmentId ORDER BY j.attempt_no`,
   {replacements:{tenantId,adjustmentId:rows[0].adjustment_id},type:QueryTypes.SELECT,transaction:tx});
  const refundItems=Array.isArray(rows[0].refunds)?rows[0].refunds:[];
  const journalItems=Array.isArray(rows[0].journals)?rows[0].journals:[];
  const expectedJournalSources=[{sourceType:"pos_exchange_return",sourceId:String(rows[0].adjustment_id)}];
  if(rows[0].replacement_bill_status==="posted")expectedJournalSources.push({sourceType:"pos_bill",sourceId:String(rows[0].replacement_bill_id)});
  for(const refund of refundItems)if(String(refund.status)==="confirmed")expectedJournalSources.push({sourceType:"pos_refund",sourceId:String(refund.id)});
  const missingJournalSources=expectedJournalSources.filter(expected=>!journalItems.some((journal:any)=>String(journal.sourceType)===expected.sourceType&&String(journal.sourceId)===expected.sourceId&&String(journal.status)==="posted"));
  const unbalancedJournals=journalItems.filter((journal:any)=>journal.balanced!==true);
  const journalIntegrity={status:missingJournalSources.length||unbalancedJournals.length?"attention_required":"consistent",missingSources:missingJournalSources,unbalancedJournalIds:unbalancedJournals.map((journal:any)=>journal.id)};
  const retryStatuses=retryRows.flatMap((job:any)=>[
   String(job.status),...(job.providerReferenceConflict?["provider_reference_conflict"] : [])
  ]);
  const sumMinor=(items:any[],predicate:(item:any)=>boolean)=>items.filter(predicate).reduce((sum:bigint,item:any)=>sum+BigInt(String(item.amountMinor??"0")),0n);
  const expectedCustomerDueMinor=rows[0].settlement_type==="customer_due"?String(rows[0].net_minor):"0";
  const expectedCustomerRefundMinor=rows[0].settlement_type==="customer_refund"?String(rows[0].net_minor):"0";
  const confirmedTenderMinor=sumMinor(tenders,(t:any)=>String(t.status)==="confirmed").toString();
  const pendingTenderMinor=sumMinor(tenders,(t:any)=>["pending","processing","requires_action"].includes(String(t.status))).toString();
  const confirmedRefundMinor=sumMinor(refundItems,(r:any)=>String(r.status)==="confirmed").toString();
  const pendingRefundMinor=sumMinor(refundItems,(r:any)=>["pending","processing","outcome_unknown"].includes(String(r.status))).toString();
  const settlementStatus=deriveExchangeSettlementStatus({
   settlementType:rows[0].settlement_type,
   replacementBillStatus:rows[0].replacement_bill_status,
   tenderStatuses:tenders.map((t:any)=>String(t.status)),
   openPaymentReconciliationCount:paymentCases.length,
   refundStatuses:refundItems.map((r:any)=>String(r.status)),
   refundRetryStatuses:retryStatuses,expectedCustomerDueMinor,expectedCustomerRefundMinor,
   confirmedTenderMinor,confirmedRefundMinor
  });
  return {...rows[0],adjustmentLines,settlementRecovery:{
   status:settlementStatus,externalSettlementRequired:rows[0].settlement_type!=="even",
   expectedCustomerDueMinor,confirmedTenderMinor,pendingTenderMinor,
   tenderVarianceMinor:(BigInt(expectedCustomerDueMinor)-BigInt(confirmedTenderMinor)).toString(),
   expectedCustomerRefundMinor,confirmedRefundMinor,pendingRefundMinor,
   refundVarianceMinor:(BigInt(expectedCustomerRefundMinor)-BigInt(confirmedRefundMinor)).toString(),
   tenders,paymentReconciliationCases:paymentCases,refundRetryJobs:retryRows,journalIntegrity,journals:journalItems
  }};
 });
 const [originalBill,replacementBill]=await Promise.all([
  getReceipt(tenantId,data.original_bill_id),getReceipt(tenantId,data.replacement_bill_id)
 ]);
 return {exchange:data,originalBill,replacementBill,receiptType:"pos_exchange",settlementNotice:"This receipt records exchange posting and pending refund/payment states; it is not proof of external settlement unless the linked tender/refund is confirmed."};
}

export async function quoteExchange(tenantId:string,input:{billId:string;storeId:string;returnLines:AdjustmentLine[];replacementLines:Array<{variantId:string;quantity:string}>}){
 if(!input.returnLines.length||input.returnLines.length>100||!input.replacementLines.length||input.replacementLines.length>100)fail("EXCHANGE_LINES_REQUIRED",400);
 if(input.returnLines.some(x=>!qty.test(x.quantity)||Number(x.quantity)<=0)||input.replacementLines.some(x=>!qty.test(x.quantity)||Number(x.quantity)<=0))fail("INVALID_EXCHANGE_QUANTITY",400);
 if(new Set(input.returnLines.map(x=>x.billLineId)).size!==input.returnLines.length||new Set(input.replacementLines.map(x=>x.variantId)).size!==input.replacementLines.length)fail("DUPLICATE_EXCHANGE_LINES",400);
 const original=await withTenantTransaction(tenantId,async tx=>{
  const bills=await sequelize.query<any>(`SELECT id,store_id,currency_code,status FROM billing.bills WHERE tenant_id=:tenantId AND id=:billId FOR UPDATE`,{replacements:{tenantId,billId:input.billId},type:QueryTypes.SELECT,transaction:tx});
  const bill=bills[0];if(!bill||bill.store_id!==input.storeId)fail("BILL_NOT_FOUND",404);
  if(!["posted","partially_refunded"].includes(bill.status))fail("BILL_NOT_RETURNABLE");
  let returned=0n;const lineSummary=[];
  for(const line of input.returnLines){
   const rows=await sequelize.query<any>(`SELECT id,quantity::text,taxable_minor::text,tax_minor::text FROM billing.bill_lines WHERE tenant_id=:tenantId AND bill_id=:billId AND id=:lineId FOR UPDATE`,{replacements:{tenantId,billId:input.billId,lineId:line.billLineId},type:QueryTypes.SELECT,transaction:tx});
   const row=rows[0];if(!row)fail("ORIGINAL_BILL_LINE_NOT_FOUND",404);
   const requested=quantityMilli(line.quantity),sold=quantityMilli(String(row.quantity));
   const prior=await sequelize.query<any>(`SELECT COALESCE(sum(al.quantity),0)::text quantity FROM billing.adjustment_lines al JOIN billing.bill_adjustments a ON a.id=al.adjustment_id AND a.tenant_id=al.tenant_id WHERE a.tenant_id=:tenantId AND a.original_bill_id=:billId AND al.original_bill_line_id=:lineId AND a.status='posted'`,{replacements:{tenantId,billId:input.billId,lineId:line.billLineId},type:QueryTypes.SELECT,transaction:tx});
   const already=quantityMilli(String(prior[0].quantity));if(requested+already>sold)fail("RETURN_QUANTITY_EXCEEDS_NET_SOLD");
   const taxable=roundRatio(BigInt(row.taxable_minor),requested,sold),tax=roundRatio(BigInt(row.tax_minor),requested,sold),value=taxable+tax;returned+=value;
   lineSummary.push({billLineId:line.billLineId,quantity:line.quantity,disposition:line.disposition,returnedMinor:value.toString(),taxableMinor:taxable.toString(),taxMinor:tax.toString()});
  }
  return {currencyCode:String(bill.currency_code).trim(),returnedMinor:returned.toString(),lines:lineSummary};
 });
 const replacement=await quoteCheckout(tenantId,{storeId:input.storeId,lines:input.replacementLines});
 if(replacement.currencyCode!==original.currencyCode)fail("EXCHANGE_CURRENCY_MISMATCH");
 const net=calculateExchangeNet(BigInt(original.returnedMinor),BigInt(replacement.totalMinor));
 return {billId:input.billId,storeId:input.storeId,currencyCode:original.currencyCode,returnLines:original.lines,replacementLines:input.replacementLines,
  returnedMinor:net.returnedMinor,replacementMinor:net.replacementMinor,netMinor:net.netMinor,settlement:net.settlement,
  replacementQuote:{subtotalMinor:replacement.subtotalMinor,discountMinor:replacement.discountMinor,taxableMinor:replacement.taxableMinor,taxMinor:replacement.taxMinor,totalMinor:replacement.totalMinor},
  executable:false,notice:"Quote only. No return, replacement bill, stock movement, tender or refund has been posted."};
}

export async function createAdjustment(tenantId:string,actorId:string,input:{
 billId:string;storeId:string;type:"void"|"return"|"exchange";reasonCode:string;reason:string;
 idempotencyKey:string;lines:AdjustmentLine[];supervisorId:string;
}, transaction?:Transaction){
 if(input.type==="exchange"&&!transaction)fail("EXCHANGE_REQUIRES_ATOMIC_WORKFLOW_USE_EXCHANGE_QUOTE_FIRST",409);
 if(input.reason.trim().length<5||!input.lines.length||input.lines.some(x=>!qty.test(x.quantity)||Number(x.quantity)<=0))fail("INVALID_ADJUSTMENT_INPUT",400);
 const requestFingerprint=sha256(JSON.stringify({billId:input.billId,storeId:input.storeId,type:input.type,reasonCode:input.reasonCode,reason:input.reason,
  lines:input.lines.map(x=>({billLineId:x.billLineId,quantity:x.quantity,disposition:x.disposition})),supervisorId:input.supervisorId,actorId}));
 const execute=async(tx:Transaction)=>{
  await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:k,0))",{replacements:{k:`${tenantId}:adjustment:${input.idempotencyKey}`},transaction:tx});
  const replay=await sequelize.query<any>(`SELECT id,adjustment_number,status,total_minor::text,request_fingerprint FROM billing.bill_adjustments WHERE tenant_id=:tenantId AND idempotency_key=:key`,
   {replacements:{tenantId,key:input.idempotencyKey},type:QueryTypes.SELECT,transaction:tx});
  if(replay.length){if(replay[0].request_fingerprint!==requestFingerprint)fail("ADJUSTMENT_IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_REQUEST");
   const {request_fingerprint,...result}=replay[0];return {...result,replayed:true};}
  const bills=await sequelize.query<any>(`SELECT id,store_id,currency_code,status FROM billing.bills WHERE tenant_id=:tenantId AND id=:billId FOR UPDATE`,
   {replacements:{tenantId,billId:input.billId},type:QueryTypes.SELECT,transaction:tx});
  const bill=bills[0]; if(!bill||bill.store_id!==input.storeId)fail("BILL_NOT_FOUND",404);
  if(bill.status!=="posted"&&bill.status!=="partially_refunded")fail("BILL_NOT_RETURNABLE");
  if(input.type==="void"){
   const count=await sequelize.query<any>(`SELECT count(*)::int n FROM billing.bill_lines WHERE tenant_id=:tenantId AND bill_id=:billId`,
    {replacements:{tenantId,billId:input.billId},type:QueryTypes.SELECT,transaction:tx});
   if(Number(count[0].n)!==input.lines.length)fail("VOID_REQUIRES_EVERY_ORIGINAL_LINE");
  }
  const approval=await sequelize.query<any>(`INSERT INTO billing.supervisor_approvals(tenant_id,action_type,reference_type,reference_id,requested_by,approved_by,reason_code,reason)
   VALUES(:tenantId,:action,:refType,:billId,:actorId,:supervisorId,:reasonCode,:reason) RETURNING id`,
   {replacements:{tenantId,action:input.type==="void"?"void":"return",refType:"bill",billId:input.billId,actorId,supervisorId:input.supervisorId,reasonCode:input.reasonCode,reason:input.reason},type:QueryTypes.SELECT,transaction:tx});
  const seq=await sequelize.query<any>(`INSERT INTO billing.adjustment_sequences(tenant_id,store_id,business_date,last_value)
   VALUES(:tenantId,:storeId,current_date,1) ON CONFLICT(tenant_id,store_id,business_date) DO UPDATE SET last_value=billing.adjustment_sequences.last_value+1
   RETURNING last_value`,{replacements:{tenantId,storeId:input.storeId},type:QueryTypes.SELECT,transaction:tx});
  const number=`ADJ-${new Date().toISOString().slice(0,10).replace(/-/g,"")}-${String(seq[0].last_value).padStart(6,"0")}`;
  const totals={subtotal:0,tax:0,total:0};
  const resolved=[];
  for(const line of input.lines){
   const rows=await sequelize.query<any>(`SELECT bl.id,bl.line_number,bl.variant_id,bl.quantity::text,bl.taxable_minor::text,bl.tax_minor::text,bl.total_minor::text,
     bl.discount_minor::text,bl.bill_id FROM billing.bill_lines bl WHERE bl.id=:lineId AND bl.bill_id=:billId AND bl.tenant_id=:tenantId FOR UPDATE`,
    {replacements:{lineId:line.billLineId,billId:input.billId,tenantId},type:QueryTypes.SELECT,transaction:tx});
   const original=rows[0];if(!original)fail("ORIGINAL_BILL_LINE_NOT_FOUND",404);
   const prior=await sequelize.query<any>(`SELECT COALESCE(sum(al.quantity),0)::text quantity FROM billing.adjustment_lines al
    JOIN billing.bill_adjustments a ON a.id=al.adjustment_id AND a.tenant_id=al.tenant_id
    WHERE a.tenant_id=:tenantId AND a.original_bill_id=:billId AND al.original_bill_line_id=:lineId AND a.status='posted'`,
    {replacements:{tenantId,billId:input.billId,lineId:line.billLineId},type:QueryTypes.SELECT,transaction:tx});
   if(Number(prior[0].quantity)+Number(line.quantity)>Number(original.quantity)+1e-9)fail("RETURN_QUANTITY_EXCEEDS_NET_SOLD");
   if(input.type==="void" && Number(line.quantity)!==Number(original.quantity))fail("VOID_REQUIRES_FULL_LINE_QUANTITY");
   const issued=await sequelize.query<any>(`SELECT batch_id,abs(quantity_delta)::text issued_quantity FROM inventory.stock_movements WHERE tenant_id=:tenantId
    AND reference_type='bill' AND reference_id=:billId AND movement_type='issue'
    AND idempotency_key LIKE :key ORDER BY occurred_at,id`,
    {replacements:{tenantId,billId:input.billId,key:`bill:${input.billId}:line:${original.line_number}%`},type:QueryTypes.SELECT,transaction:tx});
   const batchPolicy=await sequelize.query<any>(`SELECT batch_tracking FROM inventory.variant_batch_policies WHERE tenant_id=:tenantId AND variant_id=:variantId`,
    {replacements:{tenantId,variantId:original.variant_id},type:QueryTypes.SELECT,transaction:tx});
   if(batchPolicy[0]?.batch_tracking&&!issued.length)fail("ORIGINAL_SALE_BATCH_TRACE_MISSING",409);
   const priorByBatch=await sequelize.query<any>(`SELECT al.batch_id,COALESCE(sum(al.quantity),0)::text returned_quantity
    FROM billing.adjustment_lines al JOIN billing.bill_adjustments a ON a.id=al.adjustment_id AND a.tenant_id=al.tenant_id
    WHERE a.tenant_id=:tenantId AND a.original_bill_id=:billId AND al.original_bill_line_id=:lineId AND a.status='posted'
    GROUP BY al.batch_id`,{replacements:{tenantId,billId:input.billId,lineId:line.billLineId},type:QueryTypes.SELECT,transaction:tx});
   let remainingReturn=Number(line.quantity);const allocations:any[]=[];
   for(const movement of issued){if(remainingReturn<=0)break;
    const priorBatch=priorByBatch.find((x:any)=>x.batch_id===movement.batch_id);
    const available=Math.max(0,Number(movement.issued_quantity)-Number(priorBatch?.returned_quantity??0));
    const take=Math.min(remainingReturn,available);if(take>0){allocations.push({batchId:movement.batch_id??null,quantity:take});remainingReturn-=take;}
   }
   if(!issued.length)allocations.push({batchId:null,quantity:Number(line.quantity)});
   if(remainingReturn>0.0005)fail("RETURN_BATCH_QUANTITY_EXCEEDS_ORIGINAL_SALE",409);
   const ratio=Number(line.quantity)/Number(original.quantity);
   const taxable=Math.round(Number(original.taxable_minor)*ratio),tax=Math.round(Number(original.tax_minor)*ratio);
   totals.subtotal+=taxable;totals.tax+=tax;totals.total+=taxable+tax;
   resolved.push({...line,variantId:original.variant_id,batchAllocations:allocations,taxable,tax,total:taxable+tax});
  }
  const adj=await sequelize.query<any>(`INSERT INTO billing.bill_adjustments(tenant_id,store_id,original_bill_id,adjustment_number,adjustment_type,reason_code,reason,subtotal_minor,tax_minor,total_minor,currency_code,idempotency_key,cashier_user_id,supervisor_approval_id,request_fingerprint)
   VALUES(:tenantId,:storeId,:billId,:number,:type,:reasonCode,:reason,:subtotal,:tax,:total,:currency,:key,:actorId,:approvalId,:fingerprint) RETURNING id`,
   {replacements:{tenantId,storeId:input.storeId,billId:input.billId,number,type:input.type,reasonCode:input.reasonCode,reason:input.reason,subtotal:totals.subtotal,tax:totals.tax,total:totals.total,currency:bill.currency_code,key:input.idempotencyKey,actorId,approvalId:approval[0].id,fingerprint:requestFingerprint},type:QueryTypes.SELECT,transaction:tx});
  for(const l of resolved){
   const allocations=l.batchAllocations??[{batchId:null,quantity:Number(l.quantity)}];
   let taxableRemaining=Number(l.taxable),taxRemaining=Number(l.tax),quantityRemaining=Number(l.quantity);
   for(let ai=0;ai<allocations.length;ai++){
    const allocation=allocations[ai];const isLast=ai===allocations.length-1;
    const lineTaxable=isLast?taxableRemaining:Math.round(Number(l.taxable)*allocation.quantity/Number(l.quantity));
    const lineTax=isLast?taxRemaining:Math.round(Number(l.tax)*allocation.quantity/Number(l.quantity));
    taxableRemaining-=lineTaxable;taxRemaining-=lineTax;quantityRemaining-=allocation.quantity;
    await sequelize.query(`INSERT INTO billing.adjustment_lines(tenant_id,adjustment_id,original_bill_line_id,variant_id,batch_id,quantity,disposition,unit_net_minor,tax_minor,total_minor)
     VALUES(:tenantId,:adjustmentId,:lineId,:variantId,:batchId,:quantity,:disposition,:net,:tax,:total)`,
     {replacements:{tenantId,adjustmentId:adj[0].id,lineId:l.billLineId,variantId:l.variantId,batchId:allocation.batchId,quantity:allocation.quantity.toFixed(3),
      disposition:l.disposition,net:lineTaxable,tax:lineTax,total:lineTaxable+lineTax},transaction:tx});
    await returnSerialUnitsInTransaction(tenantId,tx,{variantId:l.variantId,batchId:allocation.batchId,referenceType:"bill",referenceId:input.billId,
     returnReferenceId:adj[0].id,quantity:allocation.quantity.toFixed(3),disposition:l.disposition,idempotencyKey:`${input.idempotencyKey}:${l.billLineId}:${ai}:serial`,actorUserId:actorId});
    if(l.disposition==="no_restock")continue;
    const balances=await sequelize.query<any>(`SELECT warehouse_id,stock_location_id FROM billing.bills WHERE id=:billId AND tenant_id=:tenantId`,
     {replacements:{billId:input.billId,tenantId},type:QueryTypes.SELECT,transaction:tx});
    const delta=Number(allocation.quantity);
    await sequelize.query(`INSERT INTO inventory.stock_balances(tenant_id,warehouse_id,location_id,variant_id,on_hand,damaged,quarantined)
     VALUES(:tenantId,:warehouseId,:locationId,:variantId,:delta,:damaged,:quarantined)
     ON CONFLICT(tenant_id,location_id,variant_id) DO UPDATE SET on_hand=inventory.stock_balances.on_hand+EXCLUDED.on_hand,
      damaged=inventory.stock_balances.damaged+EXCLUDED.damaged,quarantined=inventory.stock_balances.quarantined+EXCLUDED.quarantined,
      version=inventory.stock_balances.version+1,updated_at=now()`,
     {replacements:{tenantId,warehouseId:balances[0].warehouse_id,locationId:balances[0].stock_location_id,variantId:l.variantId,delta,
      damaged:l.disposition==="damaged"?delta:0,quarantined:l.disposition==="quarantine"?delta:0},transaction:tx});
    if(allocation.batchId){
     await sequelize.query(`INSERT INTO inventory.batch_stock_balances(tenant_id,batch_id,warehouse_id,location_id,variant_id,on_hand,damaged,quarantined)
      VALUES(:tenantId,:batchId,:warehouseId,:locationId,:variantId,:delta,:damaged,:quarantined)
      ON CONFLICT(tenant_id,batch_id,location_id) DO UPDATE SET on_hand=inventory.batch_stock_balances.on_hand+EXCLUDED.on_hand,
       damaged=inventory.batch_stock_balances.damaged+EXCLUDED.damaged,quarantined=inventory.batch_stock_balances.quarantined+EXCLUDED.quarantined,updated_at=now()`,
      {replacements:{tenantId,batchId:allocation.batchId,warehouseId:balances[0].warehouse_id,locationId:balances[0].stock_location_id,variantId:l.variantId,delta,
       damaged:l.disposition==="damaged"?delta:0,quarantined:l.disposition==="quarantine"?delta:0},transaction:tx});
    }
    await sequelize.query(`INSERT INTO inventory.stock_movements(tenant_id,warehouse_id,location_id,variant_id,batch_id,movement_type,quantity_delta,on_hand_after,reserved_after,
     reference_type,reference_id,idempotency_key,notes,actor_user_id,request_fingerprint)
     SELECT :tenantId,sb.warehouse_id,sb.location_id,:variantId,:batchId,'receipt',:delta,sb.on_hand,sb.reserved,'bill_adjustment',:adjustmentId,:movementKey,:notes,:actorId,:fingerprint
     FROM inventory.stock_balances sb WHERE sb.tenant_id=:tenantId AND sb.location_id=:locationId AND sb.variant_id=:variantId`,
     {replacements:{tenantId,variantId:l.variantId,batchId:allocation.batchId,delta,adjustmentId:adj[0].id,
      movementKey:`${input.idempotencyKey}:${l.billLineId}:${ai}`,notes:`Return disposition ${l.disposition}`,actorId,locationId:balances[0].stock_location_id,
      fingerprint:sha256(JSON.stringify({operation:"pos_return_stock",adjustmentId:adj[0].id,billLineId:l.billLineId,batchId:allocation.batchId,
       variantId:l.variantId,quantity:delta,disposition:l.disposition}))},transaction:tx});
   }
  }
  return {id:adj[0].id,adjustmentNumber:number,type:input.type,totalMinor:String(totals.total),currencyCode:bill.currency_code,replayed:false};
 };
 // A supplied transaction must be an active tenant-scoped transaction created by withTenantTransaction.
 // The caller owns commit/rollback; this function never commits a caller-owned transaction.
 return transaction ? execute(transaction) : withTenantTransaction(tenantId,execute);
}

export async function createRefundIntent(tenantId:string,input:{adjustmentId:string;method:"cash"|"upi"|"card"|"external";amountMinor:string;currencyCode:string;providerCode?:string|null;idempotencyKey:string;tenderId?:string|null;cashShiftId?:string|null}, transaction?:Transaction){
 if(!/^\d{1,14}$/.test(input.amountMinor)||BigInt(input.amountMinor)<=0n)fail("INVALID_REFUND_AMOUNT",400);
 if(!input.tenderId)fail("REFUND_REQUIRES_ORIGINAL_TENDER_ALLOCATION",400);
 const requestFingerprint=sha256(JSON.stringify({adjustmentId:input.adjustmentId,tenderId:input.tenderId,method:input.method,amountMinor:input.amountMinor,
  currencyCode:input.currencyCode,providerCode:input.providerCode??null,cashShiftId:input.cashShiftId??null}));
 const execute=async(tx:Transaction)=>{
  await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:k,0))",{replacements:{k:`${tenantId}:refund:${input.idempotencyKey}`},transaction:tx});
  const existing=await sequelize.query<any>(`SELECT id,status,amount_minor::text,request_fingerprint FROM billing.refund_intents WHERE tenant_id=:tenantId AND idempotency_key=:key`,
   {replacements:{tenantId,key:input.idempotencyKey},type:QueryTypes.SELECT,transaction:tx});
  if(existing.length){if(existing[0].request_fingerprint!==requestFingerprint)fail("REFUND_IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_REQUEST");
   const {request_fingerprint,...result}=existing[0];return {...result,replayed:true};}
  const a=await sequelize.query<any>(`SELECT a.id,a.total_minor,a.currency_code,b.id bill_id,b.store_id FROM billing.bill_adjustments a
   JOIN billing.bills b ON b.id=a.original_bill_id AND b.tenant_id=a.tenant_id
   WHERE a.tenant_id=:tenantId AND a.id=:id FOR UPDATE OF a,b`,
   {replacements:{tenantId,id:input.adjustmentId},type:QueryTypes.SELECT,transaction:tx});
  if(!a.length)fail("ADJUSTMENT_NOT_FOUND",404);
  if(input.currencyCode!==a[0].currency_code)fail("REFUND_CURRENCY_MISMATCH",400);
  const tender=await sequelize.query<any>(`SELECT t.id,t.bill_id,t.method,t.status,t.amount_minor::text,t.currency_code
   FROM billing.tenders t WHERE t.tenant_id=:tenantId AND t.id=:tenderId FOR UPDATE`,
   {replacements:{tenantId,tenderId:input.tenderId},type:QueryTypes.SELECT,transaction:tx});
  if(!tender.length||tender[0].bill_id!==a[0].bill_id)fail("REFUND_TENDER_NOT_FROM_ORIGINAL_BILL",409);
  if(tender[0].status!=="confirmed")fail("REFUND_TENDER_NOT_CONFIRMED",409);
  if(tender[0].method!==input.method)fail("REFUND_METHOD_MUST_MATCH_ORIGINAL_TENDER",409);
  if(String(tender[0].currency_code).trim()!==input.currencyCode)fail("REFUND_CURRENCY_MISMATCH",400);
  const tenderRefunds=await sequelize.query<any>(`SELECT COALESCE(sum(amount_minor),0)::text amount FROM billing.refund_intents
   WHERE tenant_id=:tenantId AND tender_id=:tenderId AND status IN ('pending','confirmed')`,
   {replacements:{tenantId,tenderId:input.tenderId},type:QueryTypes.SELECT,transaction:tx});
  if(BigInt(tenderRefunds[0].amount)+BigInt(input.amountMinor)>BigInt(tender[0].amount_minor))fail("REFUND_EXCEEDS_ORIGINAL_TENDER_AMOUNT");
  const sum=await sequelize.query<any>(`SELECT COALESCE(sum(amount_minor),0)::text amount FROM billing.refund_intents
   WHERE tenant_id=:tenantId AND adjustment_id=:id AND status IN ('pending','confirmed')`,
   {replacements:{tenantId,id:input.adjustmentId},type:QueryTypes.SELECT,transaction:tx});
  if(BigInt(sum[0].amount)+BigInt(input.amountMinor)>BigInt(a[0].total_minor))fail("REFUND_EXCEEDS_ADJUSTMENT");
  let cashShiftId:string|null=null;
  if(input.method==="cash"){
   if(!input.cashShiftId)fail("CASH_REFUND_REQUIRES_OPEN_SHIFT",400);
   const shift=await sequelize.query<any>(`SELECT id,currency_code FROM cash.shifts WHERE tenant_id=:tenantId AND id=:id AND store_id=:storeId AND status='open' FOR UPDATE`,
    {replacements:{tenantId,id:input.cashShiftId,storeId:a[0].store_id},type:QueryTypes.SELECT,transaction:tx});
   if(!shift.length)fail("OPEN_CASH_SHIFT_NOT_FOUND",404);
   if(String(shift[0].currency_code)!==input.currencyCode)fail("REFUND_CURRENCY_MISMATCH",400);
   cashShiftId=input.cashShiftId;
  }
  const rows=await sequelize.query<any>(`INSERT INTO billing.refund_intents(tenant_id,adjustment_id,tender_id,method,amount_minor,currency_code,provider_code,idempotency_key,cash_shift_id,request_fingerprint)
   VALUES(:tenantId,:adjustmentId,:tenderId,:method,:amount,:currency,:provider,:key,:cashShiftId,:fingerprint) RETURNING id,status`,
   {replacements:{tenantId,adjustmentId:input.adjustmentId,tenderId:input.tenderId,method:input.method,amount:input.amountMinor,currency:input.currencyCode,
    provider:input.providerCode??null,key:input.idempotencyKey,cashShiftId,fingerprint:requestFingerprint},type:QueryTypes.SELECT,transaction:tx});
  return {...rows[0],amountMinor:input.amountMinor,replayed:false};
 };
 // A caller-owned transaction is never committed or rolled back here.
 return transaction ? execute(transaction) : withTenantTransaction(tenantId,execute);
}

/** Keeps a retry job and its append-only dispatch history in step with the authoritative refund callback. */
async function syncRefundRetryJobFromCallback(tx: Transaction, tenantId: string, input: {
 refundIntentId: string; providerEventId: string; providerReference: string; outcome: "confirmed" | "failed"; detail?: string;
}) {
 const jobs = await sequelize.query<any>(`SELECT id,status,provider_reference FROM billing.refund_retry_jobs
  WHERE tenant_id=:tenantId AND new_refund_intent_id=:refundIntentId FOR UPDATE`,
  { replacements: { tenantId, refundIntentId: input.refundIntentId }, type: QueryTypes.SELECT, transaction: tx });
 for (const job of jobs) {
  if (hasRefundProviderReferenceConflict(job.provider_reference, input.providerReference)) {
   // Do not overwrite a previously bound provider reference with conflicting
   // callback evidence. The enclosing callback transaction must be rolled back.
   fail("REFUND_RETRY_PROVIDER_REFERENCE_CONFLICT", 409);
  }
  const nextStatus = refundRetryStatusAfterProviderCallback(job.status, input.outcome);
  if (nextStatus) {
   await sequelize.query(`UPDATE billing.refund_retry_jobs SET status=:status,
    provider_reference=COALESCE(:reference,provider_reference),
    last_dispatch_error=CASE WHEN :status='dispatch_failed' THEN :detail ELSE NULL END,
    dispatched_at=CASE WHEN :status='submitted' THEN COALESCE(dispatched_at,now()) ELSE dispatched_at END,
    lease_until=NULL,updated_at=now() WHERE tenant_id=:tenantId AND id=:jobId`,
    { replacements: { tenantId, jobId: job.id, status: nextStatus, reference: input.providerReference,
      detail: (input.detail ?? "Provider callback confirmed refund failure").slice(0, 500) }, transaction: tx });
  }
  const eventType = input.outcome === "confirmed" ? "callback_confirmed" : "callback_failed";
  const marker = `providerEventId=${input.providerEventId};`;
  const priorCallbackEvent = await sequelize.query<any>(`SELECT id FROM billing.refund_retry_dispatch_events
   WHERE tenant_id=:tenantId AND retry_job_id=:jobId AND event_type=:event AND position(:marker in detail)=1 LIMIT 1`,
   { replacements: { tenantId, jobId: job.id, event: eventType, marker }, type: QueryTypes.SELECT, transaction: tx });
  if (!priorCallbackEvent.length) {
   await sequelize.query(`INSERT INTO billing.refund_retry_dispatch_events
    (tenant_id,retry_job_id,event_type,provider_reference,detail)
    VALUES(:tenantId,:jobId,:event,:reference,:detail)`,
    { replacements: { tenantId, jobId: job.id, event: eventType, reference: input.providerReference,
     detail: `${marker} jobStatus=${nextStatus ?? "cancelled_preserved"}; ${(input.detail ?? "").slice(0, 300)}`.slice(0, 500) }, transaction: tx });
  }
 }
}

export async function confirmRefundFromAdapter(tenantId:string,input:{refundIntentId:string;providerCode:string;providerEventId:string;providerReference:string;payloadHash:string}){
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT id,status,provider_code,provider_reference FROM billing.refund_intents WHERE tenant_id=:tenantId AND id=:id FOR UPDATE`,
   {replacements:{tenantId,id:input.refundIntentId},type:QueryTypes.SELECT,transaction:tx});
  const r=rows[0];if(!r)fail("REFUND_INTENT_NOT_FOUND",404);
  if(r.provider_code!==input.providerCode)fail("REFUND_PROVIDER_MISMATCH",409);
  if(hasRefundProviderReferenceConflict(r.provider_reference,input.providerReference))fail("REFUND_INTENT_PROVIDER_REFERENCE_CONFLICT",409);
  const priorEvent=await sequelize.query<any>(`SELECT refund_intent_id,provider_reference,payload_hash,event_type
   FROM billing.refund_events WHERE tenant_id=:tenantId AND provider_code=:provider AND provider_event_id=:event FOR UPDATE`,
   {replacements:{tenantId,provider:input.providerCode,event:input.providerEventId},type:QueryTypes.SELECT,transaction:tx});
  const event=priorEvent[0];
  const disposition=resolveProviderEventDisposition(priorEvent.length?{ownerId:event.refund_intent_id,providerReference:event.provider_reference,
   payloadHash:event.payload_hash,eventType:event.event_type}:null,
   {ownerId:r.id,providerReference:input.providerReference,payloadHash:input.payloadHash,eventType:"refund_confirmed"},r.status==="confirmed");
  if(disposition==="replay") {
   await syncRefundRetryJobFromCallback(tx, tenantId, { refundIntentId: r.id, providerEventId: input.providerEventId,
    providerReference: input.providerReference, outcome: "confirmed" });
   return {id:r.id,status:r.status,replayed:true};
  }
  if(disposition==="reconciliation_required"){
   const queued=await sequelize.query<any>(`SELECT owner_type,owner_id,provider_reference,event_type,payload_hash
    FROM billing.provider_callback_reconciliation_cases WHERE tenant_id=:tenantId AND provider_code=:provider
     AND provider_event_id=:eventId FOR UPDATE`,{replacements:{tenantId,provider:input.providerCode,eventId:input.providerEventId},type:QueryTypes.SELECT,transaction:tx});
   if(queued.length&&(queued[0].owner_type!=="refund"||queued[0].owner_id!==r.id||
      queued[0].provider_reference!==input.providerReference||queued[0].event_type!=="refund_confirmed"||queued[0].payload_hash!==input.payloadHash))
    fail("PROVIDER_EVENT_ID_REUSED_WITH_DIFFERENT_PAYLOAD",409);
   await sequelize.query(`INSERT INTO billing.provider_callback_reconciliation_cases
    (tenant_id,owner_type,owner_id,provider_code,provider_event_id,provider_reference,event_type,payload_hash,reason)
    VALUES(:tenantId,'refund',:ownerId,:provider,:eventId,:reference,'refund_confirmed',:hash,'REFUND_ALREADY_CONFIRMED_WITH_NEW_EVENT')
    ON CONFLICT(tenant_id,provider_code,provider_event_id) DO NOTHING`,
    {replacements:{tenantId,ownerId:r.id,provider:input.providerCode,eventId:input.providerEventId,
     reference:input.providerReference,hash:input.payloadHash},transaction:tx});
   return {id:r.id,status:r.status,reconciliationRequired:true,replayed:false,reason:"REFUND_ALREADY_CONFIRMED_WITH_NEW_EVENT"};
  }
  if(r.status!=="pending")fail("REFUND_INTENT_NOT_CONFIRMABLE");
  await sequelize.query(`INSERT INTO billing.refund_events(tenant_id,refund_intent_id,provider_code,provider_event_id,provider_reference,payload_hash,event_type)
   VALUES(:tenantId,:id,:provider,:event,:reference,:hash,'refund_confirmed')`,
   {replacements:{tenantId,id:r.id,provider:input.providerCode,event:input.providerEventId,reference:input.providerReference,hash:input.payloadHash},transaction:tx});
  await sequelize.query(`UPDATE billing.refund_intents SET status='confirmed',provider_reference=COALESCE(provider_reference,:reference),confirmed_at=now() WHERE tenant_id=:tenantId AND id=:id`,
   {replacements:{tenantId,id:r.id,reference:input.providerReference},transaction:tx});
  const loyaltyRefund=await sequelize.query<any>(`SELECT a.original_bill_id AS bill_id,b.total_minor::text AS bill_total_minor,b.store_id,
    (SELECT COALESCE(SUM(r2.amount_minor),0)::text FROM billing.refund_intents r2
     JOIN billing.bill_adjustments a2 ON a2.id=r2.adjustment_id AND a2.tenant_id=r2.tenant_id
     WHERE r2.tenant_id=ri.tenant_id AND a2.original_bill_id=a.original_bill_id AND r2.status='confirmed') AS confirmed_total_minor
   FROM billing.refund_intents ri JOIN billing.bill_adjustments a
    ON a.id=ri.adjustment_id AND a.tenant_id=ri.tenant_id
   JOIN billing.bills b ON b.id=a.original_bill_id AND b.tenant_id=a.tenant_id
   WHERE ri.tenant_id=:tenantId AND ri.id=:refundId`,
   {replacements:{tenantId,refundId:r.id},type:QueryTypes.SELECT,transaction:tx});
  if(loyaltyRefund.length)await reverseLoyaltyRedemptionForConfirmedBillRefundInTransaction(tx,tenantId,
   loyaltyRefund[0].bill_id,r.id,loyaltyRefund[0].bill_total_minor,"Confirmed POS provider refund");
  if(loyaltyRefund.length)await reverseLoyaltyCampaignAwardsForConfirmedRefundInTransaction(tx,tenantId,
   loyaltyRefund[0].store_id,"pos_bill",loyaltyRefund[0].bill_id,"pos_refund_intent",r.id,
   loyaltyRefund[0].bill_total_minor,loyaltyRefund[0].confirmed_total_minor);
  await postRefundJournalInTransaction(tx,tenantId,null,r.id);
  await syncRefundRetryJobFromCallback(tx, tenantId, { refundIntentId: r.id, providerEventId: input.providerEventId,
   providerReference: input.providerReference, outcome: "confirmed" });
  await enqueueRefundCustomerStatusNotificationInTransaction(tx,tenantId,r.id,"confirmed");
  return {id:r.id,status:"confirmed",replayed:false};
 });
}
export async function failRefundFromAdapter(tenantId:string,input:{refundIntentId:string;providerCode:string;providerEventId:string;providerReference:string;failureReason:string;payloadHash:string}){
 if(input.failureReason.trim().length<3)fail("REFUND_FAILURE_REASON_REQUIRED",400);
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT id,status,provider_code,provider_reference FROM billing.refund_intents WHERE tenant_id=:tenantId AND id=:id FOR UPDATE`,
   {replacements:{tenantId,id:input.refundIntentId},type:QueryTypes.SELECT,transaction:tx});
  const r=rows[0];if(!r)fail("REFUND_INTENT_NOT_FOUND",404);
  if(r.provider_code!==input.providerCode)fail("REFUND_PROVIDER_MISMATCH",409);
  if(hasRefundProviderReferenceConflict(r.provider_reference,input.providerReference))fail("REFUND_INTENT_PROVIDER_REFERENCE_CONFLICT",409);
  const prior=await sequelize.query<any>(`SELECT id,refund_intent_id,event_type,payload_hash FROM billing.refund_events WHERE tenant_id=:tenantId AND provider_code=:provider AND provider_event_id=:event`,
   {replacements:{tenantId,provider:input.providerCode,event:input.providerEventId},type:QueryTypes.SELECT,transaction:tx});
  if(prior.length){if(prior[0].refund_intent_id!==r.id||prior[0].payload_hash!==input.payloadHash||prior[0].event_type!=="refund_failed")fail("REFUND_PROVIDER_EVENT_ID_REUSED",409);
   await syncRefundRetryJobFromCallback(tx, tenantId, { refundIntentId: r.id, providerEventId: input.providerEventId,
    providerReference: input.providerReference, outcome: "failed", detail: input.failureReason.trim() });
   return {id:r.id,status:r.status,replayed:true};}
  if(r.status!=="pending")fail("REFUND_INTENT_NOT_FAILABLE",409);
  await sequelize.query(`INSERT INTO billing.refund_events(tenant_id,refund_intent_id,provider_code,provider_event_id,provider_reference,payload_hash,event_type)
   VALUES(:tenantId,:id,:provider,:event,:reference,:hash,'refund_failed')`,
   {replacements:{tenantId,id:r.id,provider:input.providerCode,event:input.providerEventId,reference:input.providerReference,hash:input.payloadHash},transaction:tx});
  await sequelize.query(`UPDATE billing.refund_intents SET status='failed',provider_reference=COALESCE(provider_reference,:reference),failure_reason=:reason,failed_at=now()
   WHERE tenant_id=:tenantId AND id=:id`,
   {replacements:{tenantId,id:r.id,reference:input.providerReference,reason:input.failureReason.trim().slice(0,500)},transaction:tx});
  await syncRefundRetryJobFromCallback(tx, tenantId, { refundIntentId: r.id, providerEventId: input.providerEventId,
   providerReference: input.providerReference, outcome: "failed", detail: input.failureReason.trim() });
  await enqueueRefundCustomerStatusNotificationInTransaction(tx,tenantId,r.id,"failed");
  return {id:r.id,status:"failed",replayed:false};
 });
}

export async function confirmCashRefund(tenantId:string,actorId:string,refundIntentId:string){
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT id,status,method FROM billing.refund_intents WHERE tenant_id=:tenantId AND id=:id FOR UPDATE`,
   {replacements:{tenantId,id:refundIntentId},type:QueryTypes.SELECT,transaction:tx});
  const r=rows[0];if(!r)fail("REFUND_INTENT_NOT_FOUND",404);
  if(r.method!=="cash"||r.status!=="pending")fail("CASH_REFUND_NOT_CONFIRMABLE");
  const refund=await sequelize.query<any>(`SELECT amount_minor::text,cash_shift_id FROM billing.refund_intents WHERE tenant_id=:tenantId AND id=:id`,
   {replacements:{tenantId,id:refundIntentId},type:QueryTypes.SELECT,transaction:tx});
  if(!refund[0].cash_shift_id)fail("CASH_REFUND_SHIFT_REQUIRED");
  const openShift=await sequelize.query<any>(`SELECT id FROM cash.shifts WHERE tenant_id=:tenantId AND id=:shiftId AND status='open' FOR UPDATE`,
   {replacements:{tenantId,shiftId:refund[0].cash_shift_id},type:QueryTypes.SELECT,transaction:tx});
  if(!openShift.length)fail("CASH_REFUND_SHIFT_CLOSED");
  const available=await sequelize.query<any>(`SELECT
    (COALESCE((SELECT sum(t.amount_minor) FROM billing.tenders t JOIN billing.bills b ON b.id=t.bill_id AND b.tenant_id=t.tenant_id
      WHERE t.tenant_id=s.tenant_id AND t.cash_shift_id=s.id AND t.method='cash' AND t.status='confirmed' AND b.status<>'cancelled'),0)
     +COALESCE((SELECT sum(m.signed_amount_minor) FROM cash.movements m WHERE m.tenant_id=s.tenant_id AND m.shift_id=s.id),0))::text available
    FROM cash.shifts s WHERE s.tenant_id=:tenantId AND s.id=:shiftId FOR UPDATE`,
   {replacements:{tenantId,shiftId:refund[0].cash_shift_id},type:QueryTypes.SELECT,transaction:tx});
  if(BigInt(available[0].available)<BigInt(refund[0].amount_minor))fail("CASH_DRAWER_INSUFFICIENT_BALANCE");
  await sequelize.query(`INSERT INTO cash.movements(tenant_id,shift_id,movement_type,amount_minor,signed_amount_minor,reason_code,reason,idempotency_key,reference_type,reference_id,actor_user_id)
   VALUES(:tenantId,:shiftId,'cash_refund',:amount,:negative,'CASH_REFUND','Confirmed customer cash refund',:key,'refund_intent',:refundId,:actorId)`,
   {replacements:{tenantId,shiftId:refund[0].cash_shift_id,amount:refund[0].amount_minor,negative:`-${refund[0].amount_minor}`,key:`cash-refund:${refundIntentId}`,refundId:refundIntentId,actorId},transaction:tx});
  await sequelize.query(`UPDATE billing.refund_intents SET status='confirmed',confirmed_at=now() WHERE tenant_id=:tenantId AND id=:id`,
   {replacements:{tenantId,id:refundIntentId},transaction:tx});
  const loyaltyRefund=await sequelize.query<any>(`SELECT a.original_bill_id AS bill_id,b.total_minor::text AS bill_total_minor,b.store_id,
    (SELECT COALESCE(SUM(r2.amount_minor),0)::text FROM billing.refund_intents r2
     JOIN billing.bill_adjustments a2 ON a2.id=r2.adjustment_id AND a2.tenant_id=r2.tenant_id
     WHERE r2.tenant_id=ri.tenant_id AND a2.original_bill_id=a.original_bill_id AND r2.status='confirmed') AS confirmed_total_minor
   FROM billing.refund_intents ri JOIN billing.bill_adjustments a
    ON a.id=ri.adjustment_id AND a.tenant_id=ri.tenant_id
   JOIN billing.bills b ON b.id=a.original_bill_id AND b.tenant_id=a.tenant_id
   WHERE ri.tenant_id=:tenantId AND ri.id=:refundId`,
   {replacements:{tenantId,refundId:refundIntentId},type:QueryTypes.SELECT,transaction:tx});
  if(loyaltyRefund.length)await reverseLoyaltyRedemptionForConfirmedBillRefundInTransaction(tx,tenantId,
   loyaltyRefund[0].bill_id,refundIntentId,loyaltyRefund[0].bill_total_minor,"Confirmed POS cash refund");
  if(loyaltyRefund.length)await reverseLoyaltyCampaignAwardsForConfirmedRefundInTransaction(tx,tenantId,
   loyaltyRefund[0].store_id,"pos_bill",loyaltyRefund[0].bill_id,"pos_refund_intent",refundIntentId,
   loyaltyRefund[0].bill_total_minor,loyaltyRefund[0].confirmed_total_minor);
  await postRefundJournalInTransaction(tx,tenantId,actorId,refundIntentId);
  await enqueueRefundCustomerStatusNotificationInTransaction(tx,tenantId,refundIntentId,"confirmed");
  return {id:r.id,status:"confirmed",confirmedBy:actorId};
 });
}

export async function failCashRefund(tenantId:string,actorId:string,refundIntentId:string,reason:string){
 if(reason.trim().length<5)fail("REFUND_FAILURE_REASON_REQUIRED",400);
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT id,status,method FROM billing.refund_intents WHERE tenant_id=:tenantId AND id=:id FOR UPDATE`,
   {replacements:{tenantId,id:refundIntentId},type:QueryTypes.SELECT,transaction:tx});
  const r=rows[0];if(!r)fail("REFUND_INTENT_NOT_FOUND",404);
  if(r.method!=="cash"||r.status!=="pending")fail("CASH_REFUND_NOT_FAILABLE");
  await sequelize.query(`UPDATE billing.refund_intents SET status='failed',failure_reason=:reason,failed_by=:actorId,failed_at=now()
   WHERE tenant_id=:tenantId AND id=:id`,
   {replacements:{tenantId,id:refundIntentId,reason,actorId},transaction:tx});
  await enqueueRefundCustomerStatusNotificationInTransaction(tx,tenantId,refundIntentId,"failed");
  return {id:r.id,status:"failed",reason,recordedBy:actorId};
 });
}


/** Lists late/conflicting provider callbacks for human reconciliation. */
export async function listProviderCallbackReconciliationCases(tenantId:string,input:{status?:"open"|"resolved"|"rejected";ownerType?:"payment"|"refund";limit?:number}={}){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT id,owner_type AS "ownerType",owner_id AS "ownerId",
  provider_code AS "providerCode",provider_event_id AS "providerEventId",provider_reference AS "providerReference",
  event_type AS "eventType",reason,status,resolution_note AS "resolutionNote",resolution_reference AS "resolutionReference",
  created_at AS "createdAt",resolved_at AS "resolvedAt" FROM billing.provider_callback_reconciliation_cases
  WHERE tenant_id=:tenantId AND (:status::varchar IS NULL OR status=:status::varchar)
   AND (:ownerType::varchar IS NULL OR owner_type=:ownerType::varchar)
  ORDER BY created_at DESC LIMIT :limit`,{replacements:{tenantId,status:input.status??null,ownerType:input.ownerType??null,
   limit:Math.max(1,Math.min(input.limit??50,200))},type:QueryTypes.SELECT,transaction:tx}));
}
export async function resolveProviderCallbackReconciliationCase(tenantId:string,actorId:string,caseId:string,input:{
 outcome:"resolved"|"rejected";note:string;reference?:string|null;
}){
 if(input.note.trim().length<5)fail("PROVIDER_RECONCILIATION_NOTE_REQUIRED",400);
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`UPDATE billing.provider_callback_reconciliation_cases SET status=:outcome,
   resolution_note=:note,resolution_reference=:reference,resolved_by=:actorId,resolved_at=now()
   WHERE tenant_id=:tenantId AND id=:id AND status='open'
   RETURNING id,status,resolution_note AS "resolutionNote",resolution_reference AS "resolutionReference",resolved_at AS "resolvedAt"`,
   {replacements:{tenantId,id:caseId,outcome:input.outcome,note:input.note.trim(),reference:input.reference??null,actorId},
    type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)fail("OPEN_PROVIDER_RECONCILIATION_CASE_NOT_FOUND",404);
  return rows[0];
 });
}
