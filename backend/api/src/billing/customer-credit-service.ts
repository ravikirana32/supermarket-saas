import { createHash } from "node:crypto";
import { QueryTypes } from "sequelize";
import { sequelize } from "../db/index.js";
import { withTenantTransaction } from "../tenancy/context.js";
import { postCustomerCreditNoteJournalInTransaction } from "../finance/service.js";

const fail=(code:string,statusCode=409):never=>{throw Object.assign(new Error(code),{statusCode});};
const sha256=(value:string)=>createHash("sha256").update(value).digest("hex");

export async function issueCustomerCreditNote(tenantId:string,actorId:string,input:{
 adjustmentId:string;amountMinor:string;idempotencyKey:string;reason:string;
}){
 if(!/^\d{1,14}$/.test(input.amountMinor)||BigInt(input.amountMinor)<=0n)fail("INVALID_CUSTOMER_CREDIT_AMOUNT",400);
 if(!/^[A-Za-z0-9._:-]{12,120}$/.test(input.idempotencyKey))fail("INVALID_CUSTOMER_CREDIT_IDEMPOTENCY_KEY",400);
 const fingerprint=sha256(JSON.stringify({adjustmentId:input.adjustmentId,amountMinor:input.amountMinor,reason:input.reason.trim()}));
 return withTenantTransaction(tenantId,async tx=>{
  await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:key,0))",
   {replacements:{key:`${tenantId}:customer-credit:${input.idempotencyKey}`},transaction:tx});
  const prior=await sequelize.query<any>(`SELECT id,request_fingerprint,amount_minor::text amount,remaining_minor::text remaining,
    currency_code,status FROM billing.customer_credit_notes WHERE tenant_id=:tenantId AND idempotency_key=:key`,
   {replacements:{tenantId,key:input.idempotencyKey},type:QueryTypes.SELECT,transaction:tx});
  if(prior.length){
   if(prior[0].request_fingerprint!==fingerprint)fail("CUSTOMER_CREDIT_IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_REQUEST");
   return {...prior[0],replayed:true};
  }
  const adjustments=await sequelize.query<any>(`SELECT a.id,a.adjustment_type,a.status,a.total_minor::text total,a.tax_minor::text tax,
    a.currency_code,b.store_id,b.customer_reference,c.id customer_id
   FROM billing.bill_adjustments a JOIN billing.bills b ON b.id=a.original_bill_id AND b.tenant_id=a.tenant_id
   JOIN commerce.customers c ON c.id=CASE WHEN b.customer_reference ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
    THEN b.customer_reference::uuid ELSE NULL END AND c.tenant_id=b.tenant_id AND c.status='active' 
   WHERE a.tenant_id=:tenantId AND a.id=:adjustmentId FOR UPDATE OF a,b,c`,
   {replacements:{tenantId,adjustmentId:input.adjustmentId},type:QueryTypes.SELECT,transaction:tx});
  const a=adjustments[0];
  if(!a)fail("RETURN_ADJUSTMENT_WITH_ACTIVE_CUSTOMER_REQUIRED",404);
  if(a.status!=="posted"||a.adjustment_type!=="return")fail("CUSTOMER_CREDIT_REQUIRES_POSTED_RETURN_ADJUSTMENT",409);
  const used=await sequelize.query<any>(`SELECT
    COALESCE((SELECT sum(amount_minor) FROM billing.refund_intents WHERE tenant_id=:tenantId AND adjustment_id=:adjustmentId AND status<>'failed'),0)::text refunded,
    COALESCE((SELECT sum(amount_minor) FROM billing.customer_credit_notes WHERE tenant_id=:tenantId AND adjustment_id=:adjustmentId
      AND status IN ('issued','partially_redeemed','redeemed')),0)::text credited`,
   {replacements:{tenantId,adjustmentId:input.adjustmentId},type:QueryTypes.SELECT,transaction:tx});
  const available=BigInt(a.total)-BigInt(used[0].refunded)-BigInt(used[0].credited);
  const amount=BigInt(input.amountMinor);
  if(available<=0n||amount>available)fail("CUSTOMER_CREDIT_EXCEEDS_UNSETTLED_RETURN_VALUE",409);
  const inserted=await sequelize.query<any>(`INSERT INTO billing.customer_credit_notes
   (tenant_id,customer_id,store_id,adjustment_id,currency_code,amount_minor,remaining_minor,status,idempotency_key,
    request_fingerprint,reason,issued_by)
   VALUES(:tenantId,:customerId,:storeId,:adjustmentId,:currency,:amount,:amount,'issued',:key,:fingerprint,:reason,:actor)
   RETURNING id,amount_minor::text amount,remaining_minor::text remaining,currency_code,status,created_at`,
   {replacements:{tenantId,customerId:a.customer_id,storeId:a.store_id,adjustmentId:input.adjustmentId,
    currency:String(a.currency_code).trim(),amount:input.amountMinor,key:input.idempotencyKey,fingerprint,
    reason:input.reason.trim(),actor:actorId},type:QueryTypes.SELECT,transaction:tx});
  const note=inserted[0];
  await sequelize.query(`INSERT INTO billing.customer_credit_note_events
   (tenant_id,credit_note_id,event_type,amount_minor,balance_after_minor,source_type,source_id,created_by)
   VALUES(:tenantId,:noteId,'issued',:amount,:amount,'credit_note',:noteId,:actor)`,
   {replacements:{tenantId,noteId:note.id,amount:input.amountMinor,actor:actorId},transaction:tx});
  const journal=await postCustomerCreditNoteJournalInTransaction(tx,tenantId,actorId,note.id);
  return {...note,customerId:a.customer_id,storeId:a.store_id,journal,replayed:false};
 });
}

export async function listCustomerCreditNotes(tenantId:string,customerId:string,storeId?:string){
 return withTenantTransaction(tenantId,async tx=>{
  const customer=await sequelize.query<any>(`SELECT id,display_name FROM commerce.customers
   WHERE tenant_id=:tenantId AND id=:customerId AND status='active'`,
   {replacements:{tenantId,customerId},type:QueryTypes.SELECT,transaction:tx});
  if(!customer.length)fail("CUSTOMER_NOT_FOUND",404);
  const notes=await sequelize.query<any>(`SELECT n.id,n.store_id,n.adjustment_id,n.currency_code,
    n.amount_minor::text amount_minor,n.remaining_minor::text remaining_minor,n.status,n.reason,n.created_at,
    n.idempotency_key
   FROM billing.customer_credit_notes n WHERE n.tenant_id=:tenantId AND n.customer_id=:customerId
    AND (:storeId IS NULL OR n.store_id=:storeId)
   ORDER BY n.created_at DESC,n.id DESC`,
   {replacements:{tenantId,customerId,storeId:storeId??null},type:QueryTypes.SELECT,transaction:tx});
  const totals=await sequelize.query<any>(`SELECT currency_code,sum(remaining_minor)::text available_minor
   FROM billing.customer_credit_notes WHERE tenant_id=:tenantId AND customer_id=:customerId
    AND (:storeId IS NULL OR store_id=:storeId)
    AND status IN ('issued','partially_redeemed') GROUP BY currency_code`,
   {replacements:{tenantId,customerId,storeId:storeId??null},type:QueryTypes.SELECT,transaction:tx});
  return {customer:customer[0],balances:totals,notes};
 });
}
