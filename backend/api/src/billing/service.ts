import { createHash } from "node:crypto";
import { QueryTypes, type Transaction } from "sequelize";
import { sequelize } from "../db/index.js";
import { withTenantTransaction } from "../tenancy/context.js";
import { resolveProviderEventDisposition } from "./provider-event-contract.js";
import { evaluatePaymentStatusEvidence } from "./payment-status-convergence-contract.js";
import { shouldCreateLateCaptureRecovery } from "./late-capture-recovery-contract.js";
import { assertPartialPaymentResumeEligibility } from "./pending-payment-recovery-contract.js";
import { evaluatePartialRecoveryClosure, evaluateProviderCaptureResolution } from "./payment-reconciliation-resolution-contract.js";
import { quotePrice } from "../pricing/service.js";
import { postPosBillSalesJournalInTransaction, createJournalInTransaction } from "../finance/service.js";
import { allocateProportionalDiscount,calculateTaxBreakdown } from "./calculations.js";
import { reserveSerialUnitsInTransaction,fulfillSerialUnitsInTransaction,issueSerialUnitsInTransaction,releaseSerialUnitsInTransaction } from "../inventory/batch-operations-service.js";
import { getPosCustomerLoyalty,consumeLoyaltyPointsForBillInTransaction,accrueLoyaltyForPostedPosBillInTransaction } from "../loyalty/service.js";

type TenderInput={method:"cash"|"upi"|"card"|"external"|"store_credit";amountMinor:string;providerCode?:string|null;storeCreditNoteId?:string|null;idempotencyKey:string};
type CheckoutInput={
 storeId:string;warehouseId:string;stockLocationId:string;terminalId?:string|null;
 idempotencyKey:string;customerReference?:string|null;promotionCode?:string|null;promotionCodes?:string[];loyaltyPointsToRedeem?:string|null;
 lines:Array<{variantId:string;quantity:string}>;
 tenders:TenderInput[];
 exchangeAdjustmentId?:string|null;
 exchangeCreditMinor?:string;
 expectedTotalMinor?:string;
 expectedCurrencyCode?:string;
};
type Quote=Record<string,any>;
const sha256=(v:string)=>createHash("sha256").update(v).digest("hex");
const bi=(v:unknown)=>BigInt(String(v??"0"));
const pendingPaymentTtlMinutes=Math.min(Math.max(Math.trunc(Number(process.env.POS_PENDING_PAYMENT_TTL_MINUTES??15))||15,1),120);
function allocateDiscount(lines:any[],discount:bigint){
 const selected=lines.filter(x=>x.eligible);
 const shares=allocateProportionalDiscount(selected.map(x=>x.discountBasis),discount);
 selected.forEach((line,index)=>{line.discount=shares[index];});
}
function recalculateLine(line:any,interstate:boolean){
 line.result=calculateTaxBreakdown({
  grossMinor:bi(line.quote.total_minor),taxableMinor:bi(line.quote.taxable_minor),discountMinor:line.discount,
  isTaxInclusive:Boolean(line.quote.is_tax_inclusive),cgstBps:bi(line.quote.cgst_bps),
  sgstBps:bi(line.quote.sgst_bps),igstBps:bi(line.quote.igst_bps),cessBps:bi(line.quote.cess_bps),interstate
 });
}
async function reserveBillStock(tenantId:string,transaction:any,bill:any,lines:any[],actorUserId:string,idempotencyScope=`bill:${bill.id}`){
 const location=await sequelize.query<any>(
  `SELECT l.id FROM inventory.stock_locations l JOIN store.warehouses w
   ON w.id=l.warehouse_id AND w.tenant_id=l.tenant_id
   WHERE l.id=:locationId AND l.warehouse_id=:warehouseId AND l.tenant_id=:tenantId
    AND w.store_id=:storeId AND l.status='active' AND w.status='active' FOR UPDATE`,
  {replacements:{tenantId,locationId:bill.stock_location_id,warehouseId:bill.warehouse_id,storeId:bill.store_id},
   type:QueryTypes.SELECT,transaction});
 if(!location.length)throw Object.assign(new Error("BILL_STOCK_LOCATION_NOT_IN_STORE"),{statusCode:409});
 for(const line of lines){
  const updated=await sequelize.query<any>(
   `UPDATE inventory.stock_balances SET reserved=reserved+:quantity::numeric,version=version+1,updated_at=now()
    WHERE tenant_id=:tenantId AND warehouse_id=:warehouseId AND location_id=:locationId AND variant_id=:variantId
     AND on_hand-reserved-damaged-quarantined>=:quantity::numeric RETURNING on_hand::text,reserved::text`,
   {replacements:{tenantId,warehouseId:bill.warehouse_id,locationId:bill.stock_location_id,variantId:line.variant_id,quantity:line.quantity},type:QueryTypes.SELECT,transaction});
  if(!updated.length)throw Object.assign(new Error("INSUFFICIENT_AVAILABLE_STOCK"),{statusCode:409});
  const policy=await sequelize.query<any>(`SELECT batch_tracking,require_expiry,serial_tracking FROM inventory.variant_batch_policies WHERE tenant_id=:tenantId AND variant_id=:variantId`,
   {replacements:{tenantId,variantId:line.variant_id},type:QueryTypes.SELECT,transaction});
  if(policy[0]?.batch_tracking){
   const batches=await sequelize.query<any>(`SELECT bs.batch_id,b.batch_code,b.expiry_date,
    GREATEST(0,bs.on_hand-bs.reserved-bs.damaged-bs.quarantined)::text available
    FROM inventory.batch_stock_balances bs JOIN inventory.batches b ON b.id=bs.batch_id AND b.tenant_id=bs.tenant_id
    WHERE bs.tenant_id=:tenantId AND bs.warehouse_id=:warehouseId AND bs.location_id=:locationId AND bs.variant_id=:variantId
     AND b.status='active' AND (b.expiry_date IS NULL OR b.expiry_date>=CURRENT_DATE)
     AND (NOT :requireExpiry OR b.expiry_date IS NOT NULL) AND bs.on_hand>bs.reserved+bs.damaged+bs.quarantined
    ORDER BY b.expiry_date ASC NULLS LAST,b.received_date,b.batch_code FOR UPDATE OF bs`,
    {replacements:{tenantId,warehouseId:bill.warehouse_id,locationId:bill.stock_location_id,variantId:line.variant_id,requireExpiry:Boolean(policy[0].require_expiry)},type:QueryTypes.SELECT,transaction});
   let remaining=Number(line.quantity),index=0;
   for(const batch of batches){if(remaining<=0)break;const take=Math.min(remaining,Number(batch.available));if(take<=0)continue;
    await sequelize.query(`UPDATE inventory.batch_stock_balances SET reserved=reserved+:q::numeric,updated_at=now()
     WHERE tenant_id=:tenantId AND batch_id=:batchId AND location_id=:locationId`,
     {replacements:{tenantId,batchId:batch.batch_id,locationId:bill.stock_location_id,q:take.toFixed(3)},transaction});
    await sequelize.query(`INSERT INTO inventory.stock_reservations(tenant_id,warehouse_id,location_id,variant_id,batch_id,reference_type,reference_id,quantity,status,expires_at)
     VALUES(:tenantId,:warehouseId,:locationId,:variantId,:batchId,'bill',:billId,:quantity,'active',now()+(:ttlMinutes * interval '1 minute'))`,
     {replacements:{tenantId,warehouseId:bill.warehouse_id,locationId:bill.stock_location_id,variantId:line.variant_id,batchId:batch.batch_id,billId:bill.id,quantity:take.toFixed(3),ttlMinutes:pendingPaymentTtlMinutes},transaction});
    await sequelize.query(`INSERT INTO inventory.stock_movements(tenant_id,warehouse_id,location_id,variant_id,batch_id,movement_type,quantity_delta,on_hand_after,reserved_after,
     reference_type,reference_id,idempotency_key,notes,actor_user_id,request_fingerprint)
     VALUES(:tenantId,:warehouseId,:locationId,:variantId,:batchId,'reserve',0,:onHand,:reserved,'bill',:billId,:key,'Pending payment batch hold',:actor,:fingerprint)`,
     {replacements:{tenantId,warehouseId:bill.warehouse_id,locationId:bill.stock_location_id,variantId:line.variant_id,batchId:batch.batch_id,
      onHand:updated[0].on_hand,reserved:updated[0].reserved,billId:bill.id,key:`${idempotencyScope}:reserve:${line.line_number}:${index++}`,
      actor:actorUserId,fingerprint:sha256(JSON.stringify({operation:"pos_bill_batch_reserve",billId:bill.id,lineNumber:line.line_number,batchId:batch.batch_id,quantity:take}))},transaction});
    await reserveSerialUnitsInTransaction(tenantId,transaction,{variantId:line.variant_id,warehouseId:bill.warehouse_id,locationId:bill.stock_location_id,
     batchId:batch.batch_id,quantity:take.toFixed(3),referenceType:"bill",referenceId:bill.id,idempotencyKey:`${idempotencyScope}:reserve:${line.line_number}:${index}:serial`,actorUserId});
    remaining-=take;
   }
   if(remaining>0)throw Object.assign(new Error("INSUFFICIENT_FEFO_BATCH_STOCK"),{statusCode:409});
  }else{
   await sequelize.query(`INSERT INTO inventory.stock_reservations(tenant_id,warehouse_id,location_id,variant_id,reference_type,reference_id,quantity,status,expires_at)
    VALUES(:tenantId,:warehouseId,:locationId,:variantId,'bill',:billId,:quantity,'active',now()+(:ttlMinutes * interval '1 minute'))`,
    {replacements:{tenantId,warehouseId:bill.warehouse_id,locationId:bill.stock_location_id,variantId:line.variant_id,billId:bill.id,quantity:line.quantity,ttlMinutes:pendingPaymentTtlMinutes},transaction});
   await sequelize.query(`INSERT INTO inventory.stock_movements(tenant_id,warehouse_id,location_id,variant_id,movement_type,quantity_delta,on_hand_after,reserved_after,reference_type,reference_id,idempotency_key,notes,actor_user_id,request_fingerprint)
    VALUES(:tenantId,:warehouseId,:locationId,:variantId,'reserve',0,:onHand,:reserved,'bill',:billId,:key,'Pending payment stock hold',:actor,:fingerprint)`,
    {replacements:{tenantId,warehouseId:bill.warehouse_id,locationId:bill.stock_location_id,variantId:line.variant_id,onHand:updated[0].on_hand,reserved:updated[0].reserved,billId:bill.id,
     key:`${idempotencyScope}:reserve:${line.line_number}`,actor:actorUserId,fingerprint:sha256(JSON.stringify({operation:"pos_bill_reserve",billId:bill.id,lineNumber:line.line_number,variantId:line.variant_id,quantity:line.quantity}))},transaction});
   await reserveSerialUnitsInTransaction(tenantId,transaction,{variantId:line.variant_id,warehouseId:bill.warehouse_id,locationId:bill.stock_location_id,
    batchId:null,quantity:line.quantity,referenceType:"bill",referenceId:bill.id,idempotencyKey:`${idempotencyScope}:reserve:${line.line_number}:serial`,actorUserId});
  }
 }
}
async function applyStockIssue(tenantId:string,transaction:any,bill:any,lines:any[],actorUserId:string|null,consumeReservation=false){
 const location=await sequelize.query<any>(
  `SELECT l.id FROM inventory.stock_locations l JOIN store.warehouses w ON w.id=l.warehouse_id AND w.tenant_id=l.tenant_id
   WHERE l.id=:locationId AND l.warehouse_id=:warehouseId AND l.tenant_id=:tenantId AND w.store_id=:storeId
    AND l.status='active' AND w.status='active' FOR UPDATE`,
  {replacements:{tenantId,locationId:bill.stock_location_id,warehouseId:bill.warehouse_id,storeId:bill.store_id},type:QueryTypes.SELECT,transaction});
 if(!location.length)throw Object.assign(new Error("BILL_STOCK_LOCATION_NOT_IN_STORE"),{statusCode:409});
 for(const line of lines){
  const reservations=consumeReservation?await sequelize.query<any>(`SELECT id,batch_id,quantity::text FROM inventory.stock_reservations
   WHERE tenant_id=:tenantId AND reference_type='bill' AND reference_id=:billId AND location_id=:locationId AND variant_id=:variantId
    AND status='active' ORDER BY batch_id NULLS LAST,id FOR UPDATE`,
   {replacements:{tenantId,billId:bill.id,locationId:bill.stock_location_id,variantId:line.variant_id},type:QueryTypes.SELECT,transaction}):[];
  if(consumeReservation&&!reservations.length)throw Object.assign(new Error("BILL_STOCK_RESERVATION_MISSING"),{statusCode:409});
  const totalReserved=reservations.reduce((sum:any,r:any)=>sum+Number(r.quantity),0);
  if(consumeReservation&&Math.abs(totalReserved-Number(line.quantity))>0.0005)throw Object.assign(new Error("BILL_STOCK_RESERVATION_QUANTITY_MISMATCH"),{statusCode:409});
  const updated=await sequelize.query<any>(`UPDATE inventory.stock_balances SET on_hand=on_hand-:quantity::numeric,
   reserved=reserved-CASE WHEN :consumeReservation THEN :quantity::numeric ELSE 0 END,version=version+1,updated_at=now()
   WHERE tenant_id=:tenantId AND warehouse_id=:warehouseId AND location_id=:locationId AND variant_id=:variantId
    AND on_hand>=:quantity::numeric AND (CASE WHEN :consumeReservation THEN reserved>=:quantity::numeric
      ELSE on_hand-reserved-damaged-quarantined>=:quantity::numeric END) RETURNING on_hand::text,reserved::text`,
   {replacements:{tenantId,warehouseId:bill.warehouse_id,locationId:bill.stock_location_id,variantId:line.variant_id,quantity:line.quantity,consumeReservation},type:QueryTypes.SELECT,transaction});
  if(!updated.length)throw Object.assign(new Error("INSUFFICIENT_AVAILABLE_STOCK"),{statusCode:409});
  if(consumeReservation){
   for(let i=0;i<reservations.length;i++){
    const r=reservations[i];
    if(r.batch_id){
     const batch=await sequelize.query<any>(`UPDATE inventory.batch_stock_balances SET on_hand=on_hand-:q::numeric,reserved=reserved-:q::numeric,updated_at=now()
      WHERE tenant_id=:tenantId AND batch_id=:batchId AND location_id=:locationId AND on_hand>=:q::numeric AND reserved>=:q::numeric RETURNING id`,
      {replacements:{tenantId,batchId:r.batch_id,locationId:bill.stock_location_id,q:r.quantity},type:QueryTypes.SELECT,transaction});
     if(!batch.length)throw Object.assign(new Error("BILL_BATCH_RESERVATION_MISMATCH"),{statusCode:409});
    }
    await sequelize.query(`UPDATE inventory.stock_reservations SET status='fulfilled',updated_at=now() WHERE tenant_id=:tenantId AND id=:id`,
     {replacements:{tenantId,id:r.id},transaction});
    await sequelize.query(`INSERT INTO inventory.stock_movements(tenant_id,warehouse_id,location_id,variant_id,batch_id,movement_type,quantity_delta,on_hand_after,reserved_after,
     reference_type,reference_id,idempotency_key,notes,actor_user_id,request_fingerprint)
     VALUES(:tenantId,:warehouseId,:locationId,:variantId,:batchId,'issue',-:quantity::numeric,:onHand,:reserved,'bill',:billId,:key,
      'POS bill stock issue',:actor,:fingerprint)`,
     {replacements:{tenantId,warehouseId:bill.warehouse_id,locationId:bill.stock_location_id,variantId:line.variant_id,batchId:r.batch_id??null,quantity:r.quantity,
      onHand:updated[0].on_hand,reserved:updated[0].reserved,billId:bill.id,key:`bill:${bill.id}:line:${line.line_number}:${i}`,
      actor:actorUserId,fingerprint:sha256(JSON.stringify({operation:"pos_bill_issue",billId:bill.id,lineNumber:line.line_number,batchId:r.batch_id??null,quantity:r.quantity}))},transaction});
    await fulfillSerialUnitsInTransaction(tenantId,transaction,{variantId:line.variant_id,referenceType:"bill",referenceId:bill.id,quantity:r.quantity,
     idempotencyKey:`bill:${bill.id}:issue:${line.line_number}:${i}:serial`,actorUserId,batchId:r.batch_id??null});
   }
  }else{
   const policy=await sequelize.query<any>(`SELECT batch_tracking,require_expiry,serial_tracking FROM inventory.variant_batch_policies WHERE tenant_id=:tenantId AND variant_id=:variantId`,
    {replacements:{tenantId,variantId:line.variant_id},type:QueryTypes.SELECT,transaction});
   if(policy[0]?.batch_tracking){
    const batches=await sequelize.query<any>(`SELECT bs.batch_id,GREATEST(0,bs.on_hand-bs.reserved-bs.damaged-bs.quarantined)::text available
     FROM inventory.batch_stock_balances bs JOIN inventory.batches b ON b.id=bs.batch_id AND b.tenant_id=bs.tenant_id
     WHERE bs.tenant_id=:tenantId AND bs.warehouse_id=:warehouseId AND bs.location_id=:locationId AND bs.variant_id=:variantId
      AND b.status='active' AND (b.expiry_date IS NULL OR b.expiry_date>=CURRENT_DATE)
      AND (NOT :requireExpiry OR b.expiry_date IS NOT NULL) AND bs.on_hand>bs.reserved+bs.damaged+bs.quarantined
     ORDER BY b.expiry_date ASC NULLS LAST,b.received_date,b.batch_code FOR UPDATE OF bs`,
     {replacements:{tenantId,warehouseId:bill.warehouse_id,locationId:bill.stock_location_id,variantId:line.variant_id,requireExpiry:Boolean(policy[0].require_expiry)},type:QueryTypes.SELECT,transaction});
    let remaining=Number(line.quantity),batchIndex=0;
    for(const batch of batches){if(remaining<=0)break;const take=Math.min(remaining,Number(batch.available));if(take<=0)continue;
     const changed=await sequelize.query<any>(`UPDATE inventory.batch_stock_balances SET on_hand=on_hand-:q::numeric,updated_at=now()
      WHERE tenant_id=:tenantId AND batch_id=:batchId AND location_id=:locationId AND on_hand-reserved-damaged-quarantined>=:q::numeric RETURNING id`,
      {replacements:{tenantId,batchId:batch.batch_id,locationId:bill.stock_location_id,q:take.toFixed(3)},type:QueryTypes.SELECT,transaction});
     if(!changed.length)throw Object.assign(new Error("INSUFFICIENT_BATCH_AVAILABLE_STOCK"),{statusCode:409});
     await sequelize.query(`INSERT INTO inventory.stock_movements(tenant_id,warehouse_id,location_id,variant_id,batch_id,movement_type,quantity_delta,on_hand_after,reserved_after,
      reference_type,reference_id,idempotency_key,notes,actor_user_id,request_fingerprint)
      VALUES(:tenantId,:warehouseId,:locationId,:variantId,:batchId,'issue',-:quantity::numeric,:onHand,:reserved,'bill',:billId,:key,'POS bill stock issue',:actor,:fingerprint)`,
      {replacements:{tenantId,warehouseId:bill.warehouse_id,locationId:bill.stock_location_id,variantId:line.variant_id,batchId:batch.batch_id,quantity:take.toFixed(3),
       onHand:updated[0].on_hand,reserved:updated[0].reserved,billId:bill.id,key:`bill:${bill.id}:line:${line.line_number}:${batchIndex++}`,actor:actorUserId,
       fingerprint:sha256(JSON.stringify({operation:"pos_bill_issue",billId:bill.id,lineNumber:line.line_number,batchId:batch.batch_id,quantity:take}))},transaction});
     await issueSerialUnitsInTransaction(tenantId,transaction,{variantId:line.variant_id,warehouseId:bill.warehouse_id,locationId:bill.stock_location_id,
      batchId:batch.batch_id,quantity:take.toFixed(3),referenceType:"bill",referenceId:bill.id,idempotencyKey:`bill:${bill.id}:issue:${line.line_number}:${batchIndex}:serial`,actorUserId});
     remaining-=take;
    }
    if(remaining>0)throw Object.assign(new Error("INSUFFICIENT_FEFO_BATCH_STOCK"),{statusCode:409});
   }else{
    await sequelize.query(`INSERT INTO inventory.stock_movements(tenant_id,warehouse_id,location_id,variant_id,movement_type,quantity_delta,on_hand_after,reserved_after,
     reference_type,reference_id,idempotency_key,notes,actor_user_id,request_fingerprint)
     VALUES(:tenantId,:warehouseId,:locationId,:variantId,'issue',-:quantity::numeric,:onHand,:reserved,'bill',:billId,:key,'POS bill stock issue',:actor,:fingerprint)`,
     {replacements:{tenantId,warehouseId:bill.warehouse_id,locationId:bill.stock_location_id,variantId:line.variant_id,quantity:line.quantity,onHand:updated[0].on_hand,reserved:updated[0].reserved,
      billId:bill.id,key:`bill:${bill.id}:line:${line.line_number}`,actor:actorUserId,fingerprint:sha256(JSON.stringify({operation:"pos_bill_issue",billId:bill.id,lineNumber:line.line_number,variantId:line.variant_id,quantity:line.quantity}))},transaction});
    await issueSerialUnitsInTransaction(tenantId,transaction,{variantId:line.variant_id,warehouseId:bill.warehouse_id,locationId:bill.stock_location_id,
     batchId:null,quantity:line.quantity,referenceType:"bill",referenceId:bill.id,idempotencyKey:`bill:${bill.id}:issue:${line.line_number}:serial`,actorUserId});
   }
  }
 }
}

async function promotionForCheckout(tenantId:string,transaction:any,code:string,channel:string,subtotal:bigint,customerReference?:string|null){
 const rows=await sequelize.query<any>(
  `SELECT id,discount_type,discount_value,max_discount_minor,min_subtotal_minor,usage_limit,max_per_customer,stacking_mode,requires_approval,approved_at
   FROM pricing.promotions WHERE tenant_id=:tenantId AND (upper(code)=upper(:code) OR upper(coupon_code)=upper(:code)) AND status='active' AND archived_at IS NULL
    AND (requires_approval=false OR approved_at IS NOT NULL)
    AND channel IN (:channel,'all') AND valid_from<=now() AND (valid_to IS NULL OR valid_to>now())
   FOR UPDATE`,
  {replacements:{tenantId,code,channel},type:QueryTypes.SELECT,transaction});
 if(!rows.length)throw Object.assign(new Error("PROMOTION_NOT_VALID"),{statusCode:400});
 const p=rows[0];
 if(subtotal<bi(p.min_subtotal_minor))throw Object.assign(new Error("PROMOTION_MINIMUM_NOT_MET"),{statusCode:400});
 if(customerReference){
  const customers=await sequelize.query<any>(`SELECT id FROM commerce.customers WHERE tenant_id=:tenantId AND (id::text=:reference OR user_id::text=:reference OR lower(email)=lower(:reference) OR phone=:reference) LIMIT 1`,{replacements:{tenantId,reference:customerReference},type:QueryTypes.SELECT,transaction});
  if(customers.length)p.customerId=customers[0].id;
 }
 if(p.max_per_customer!==null){
  if(!p.customerId)throw Object.assign(new Error("PROMOTION_CUSTOMER_REFERENCE_REQUIRED"),{statusCode:400});
  const used=await sequelize.query<any>(`SELECT count(*)::int AS used FROM pricing.promotion_customer_redemptions WHERE tenant_id=:tenantId AND promotion_id=:promotionId AND customer_id=:customerId`,{replacements:{tenantId,promotionId:p.id,customerId:p.customerId},type:QueryTypes.SELECT,transaction});
  if(Number(used[0].used)>=Number(p.max_per_customer))throw Object.assign(new Error("PROMOTION_CUSTOMER_LIMIT_REACHED"),{statusCode:409});
 }
 if(p.usage_limit!==null){
  const count=await sequelize.query<any>(`SELECT ((SELECT count(*) FROM billing.promotion_redemptions WHERE tenant_id=:tenantId AND promotion_id=:id)+(SELECT count(*) FROM pricing.promotion_customer_redemptions WHERE tenant_id=:tenantId AND promotion_id=:id AND order_id IS NOT NULL))::int AS used`,
   {replacements:{tenantId,id:p.id},type:QueryTypes.SELECT,transaction});
  if(Number(count[0].used)>=Number(p.usage_limit))throw Object.assign(new Error("PROMOTION_USAGE_LIMIT_REACHED"),{statusCode:409});
 }
 return p;
}

async function resolvePosLoyaltyCustomer(tenantId:string,customerReference?:string|null){
 if(!customerReference?.trim())throw Object.assign(new Error("LOYALTY_REDEMPTION_REQUIRES_CUSTOMER"),{statusCode:400});
 const rows=await withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT id FROM commerce.customers
  WHERE tenant_id=:tenantId AND status='active'
   AND (id::text=:reference OR user_id::text=:reference OR lower(email)=lower(:reference) OR phone=:reference)
  ORDER BY CASE WHEN id::text=:reference THEN 0 ELSE 1 END LIMIT 1`,
  {replacements:{tenantId,reference:customerReference.trim()},type:QueryTypes.SELECT,transaction:tx}));
 if(!rows.length)throw Object.assign(new Error("ACTIVE_LOYALTY_CUSTOMER_NOT_FOUND"),{statusCode:404});
 return String(rows[0].id);
}
async function getPosLoyaltyQuote(tenantId:string,storeId:string,customerReference:string|undefined|null,points:string){
 const customerId=await resolvePosLoyaltyCustomer(tenantId,customerReference);
 const summary=await getPosCustomerLoyalty(tenantId,storeId,customerId,points);
 if(!summary.active||!summary.quote)throw Object.assign(new Error("LOYALTY_PROGRAM_NOT_ACTIVE"),{statusCode:409});
 return {customerId,points:summary.quote.points,discountMinor:summary.quote.discountMinor};
}

export async function quoteCheckout(tenantId:string,input:{storeId:string;lines:Array<{variantId:string;quantity:string}>;promotionCode?:string|null;promotionCodes?:string[];customerReference?:string|null;loyaltyPointsToRedeem?:string|null}){
 if(!input.lines.length||input.lines.length>100)throw Object.assign(new Error("CHECKOUT_LINES_REQUIRED"),{statusCode:400});
 const storeRows=await withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT s.currency_code,a.state_code FROM store.stores s JOIN store.store_addresses a ON a.store_id=s.id AND a.tenant_id=s.tenant_id AND a.address_type='registered' WHERE s.id=:storeId AND s.tenant_id=:tenantId AND s.status='active' LIMIT 1`,{replacements:{tenantId,storeId:input.storeId},type:QueryTypes.SELECT,transaction:tx}));
 if(!storeRows.length)throw Object.assign(new Error("ACTIVE_STORE_NOT_FOUND"),{statusCode:404});
 const lineData:any[]=[];for(let i=0;i<input.lines.length;i++){const line=input.lines[i];const quote=await quotePrice(tenantId,{variantId:line.variantId,quantity:line.quantity,channel:"pos",storeId:input.storeId,stateCode:String(storeRows[0].state_code)});lineData.push({quote,variant_id:quote.variant_id,quantity:line.quantity,discountBasis:Boolean(quote.is_tax_inclusive)?bi(quote.total_minor):bi(quote.taxable_minor),discount:0n,line_number:i+1});}
 const codes=[...new Set([...(input.promotionCodes??[]),...(input.promotionCode?[input.promotionCode]:[])].map(x=>x.trim()).filter(Boolean).sort((a,b)=>a.localeCompare(b)))];if(codes.length>3)throw Object.assign(new Error("MAXIMUM_THREE_PROMOTION_CODES"),{statusCode:400});
 const promos=await withTenantTransaction(tenantId,async tx=>{const applied:any[]=[];let discount=0n;for(const code of codes){const promo=await promotionForCheckout(tenantId,tx,code,"pos",lineData.reduce((a,l)=>a+l.discountBasis,0n)-discount,input.customerReference);if(applied.length&&(promo.stacking_mode!=="stackable"||applied.some(x=>x.promo.stacking_mode!=="stackable")))throw Object.assign(new Error("PROMOTION_COMBINATION_NOT_ALLOWED"),{statusCode:409});const variants=await sequelize.query<any>(`SELECT variant_id,product_id FROM catalogue.product_variants WHERE tenant_id=:tenantId AND variant_id IN (:ids)`,{replacements:{tenantId,ids:lineData.map(l=>l.variant_id)},type:QueryTypes.SELECT,transaction:tx});const allowed=await sequelize.query<any>(`SELECT product_id FROM pricing.promotion_products WHERE tenant_id=:tenantId AND promotion_id=:id`,{replacements:{tenantId,id:promo.id},type:QueryTypes.SELECT,transaction:tx});const map=new Map(variants.map((v:any)=>[v.variant_id,v.product_id]));const allowedIds=new Set(allowed.map((x:any)=>x.product_id));const eligible=lineData.filter(l=>(!allowed.length||allowedIds.has(map.get(l.variant_id)))&&l.discountBasis>l.discount);const base=eligible.reduce((a,l)=>a+l.discountBasis-l.discount,0n);if(base<bi(promo.min_subtotal_minor))throw Object.assign(new Error("PROMOTION_MINIMUM_NOT_MET"),{statusCode:400});let value=promo.discount_type==="percent"?base*bi(promo.discount_value)/10000n:bi(promo.discount_value);if(promo.max_discount_minor!==null&&value>bi(promo.max_discount_minor))value=bi(promo.max_discount_minor);if(value>base)value=base;const shares=allocateProportionalDiscount(eligible.map(l=>l.discountBasis-l.discount),value);eligible.forEach((l,i)=>l.discount+=shares[i]);discount+=value;applied.push({promo,discount:value});}return applied;});
 let loyaltyQuote:{customerId:string;points:string;discountMinor:string}|null=null;
 if(input.loyaltyPointsToRedeem){
  loyaltyQuote=await getPosLoyaltyQuote(tenantId,input.storeId,input.customerReference,input.loyaltyPointsToRedeem);
  const discount=BigInt(loyaltyQuote.discountMinor),eligible=lineData.map(l=>l.discountBasis-l.discount);
  const eligibleBase=eligible.reduce((sum,value)=>sum+(value>0n?value:0n),0n);
  if(discount<=0n||discount>eligibleBase)throw Object.assign(new Error("LOYALTY_REDEMPTION_EXCEEDS_CART_SUBTOTAL"),{statusCode:409});
  const indexes=eligible.map((value,index)=>value>0n?index:-1).filter(index=>index>=0);
  const shares=allocateProportionalDiscount(indexes.map(index=>eligible[index]),discount);
  indexes.forEach((index,position)=>{lineData[index].discount+=shares[position];});
 }
 lineData.forEach(l=>recalculateLine(l,false));const taxable=lineData.reduce((a,l)=>a+l.result.taxable,0n),tax=lineData.reduce((a,l)=>a+l.result.tax,0n),total=lineData.reduce((a,l)=>a+l.result.total,0n),discount=lineData.reduce((a,l)=>a+l.discount,0n);
 return {currencyCode:String(storeRows[0].currency_code).trim(),subtotalMinor:lineData.reduce((a,l)=>a+l.discountBasis,0n).toString(),discountMinor:discount.toString(),taxableMinor:taxable.toString(),taxMinor:tax.toString(),totalMinor:total.toString(),promotions:promos.map(x=>({code:x.promo.code,discountMinor:x.discount.toString()})),loyaltyRedemption:loyaltyQuote?{points:loyaltyQuote.points,discountMinor:loyaltyQuote.discountMinor}:null};
}

export async function createCheckout(tenantId:string,actorUserId:string,input:CheckoutInput, callerTransaction?:Transaction){
 if(!input.lines.length||input.lines.length>100)throw Object.assign(new Error("CHECKOUT_LINES_REQUIRED"),{statusCode:400});
 if(input.tenders.length>5)throw Object.assign(new Error("MAXIMUM_FIVE_TENDERS"),{statusCode:400});
 const exchangeCreditText=input.exchangeCreditMinor??"0";
 if(!/^\d{1,14}$/.test(exchangeCreditText))throw Object.assign(new Error("INVALID_EXCHANGE_CREDIT"),{statusCode:400});
 const exchangeCredit=bi(exchangeCreditText);
 if(input.loyaltyPointsToRedeem&&input.tenders.some(t=>t.method!=="cash"&&t.method!=="store_credit"))throw Object.assign(new Error("LOYALTY_REDEMPTION_REQUIRES_CONFIRMED_TENDERS"),{statusCode:409});
 if(exchangeCredit<0n||exchangeCredit>0n&&!input.exchangeAdjustmentId||exchangeCredit===0n&&input.exchangeAdjustmentId)
  throw Object.assign(new Error("INVALID_EXCHANGE_CREDIT"),{statusCode:400});
 if(!input.tenders.length&&exchangeCredit===0n)throw Object.assign(new Error("CHECKOUT_TENDERS_REQUIRED"),{statusCode:400});
 if(!/^[A-Za-z0-9._:-]{12,120}$/.test(input.idempotencyKey))throw Object.assign(new Error("INVALID_IDEMPOTENCY_KEY"),{statusCode:400});
 const seen=new Set<string>();
 for(const line of input.lines){if(seen.has(line.variantId))throw Object.assign(new Error("DUPLICATE_VARIANT_LINES_NOT_ALLOWED"),{statusCode:400});seen.add(line.variantId);
  if(!/^\d{1,9}(\.\d{1,3})?$/.test(line.quantity)||Number(line.quantity)<=0)throw Object.assign(new Error("INVALID_LINE_QUANTITY"),{statusCode:400});}
 if(input.tenders.some(t=>!/^[1-9]\d{0,13}$/.test(t.amountMinor)||
    !/^[-A-Za-z0-9._:]{8,120}$/.test(t.idempotencyKey)||
    (t.method!=="cash"&&t.method!=="store_credit"&&!t.providerCode?.trim())||
    (t.method==="store_credit"&&!t.storeCreditNoteId)||
    (t.method!=="store_credit"&&t.storeCreditNoteId)))
  throw Object.assign(new Error("INVALID_TENDER"),{statusCode:400});
 if(input.tenders.some(t=>t.method==="store_credit")&&input.tenders.some(t=>t.method!=="cash"&&t.method!=="store_credit"))
  throw Object.assign(new Error("STORE_CREDIT_CANNOT_COMBINE_WITH_PENDING_PROVIDER_TENDER"),{statusCode:409});
 const tenderTotal=input.tenders.reduce((a,t)=>a+bi(t.amountMinor),0n);
 const checkoutFingerprint=sha256(JSON.stringify({storeId:input.storeId,warehouseId:input.warehouseId,stockLocationId:input.stockLocationId,
  terminalId:input.terminalId??null,customerReference:input.customerReference??null,loyaltyPointsToRedeem:input.loyaltyPointsToRedeem??null,expectedTotalMinor:input.expectedTotalMinor??null,expectedCurrencyCode:input.expectedCurrencyCode??null,
  promotionCodes:[...(input.promotionCodes??[]),...(input.promotionCode?[input.promotionCode]:[])].map(x=>x.trim()).filter(Boolean).sort(),
  lines:input.lines.map(x=>({variantId:x.variantId,quantity:x.quantity})),
  tenders:input.tenders.map(x=>({method:x.method,amountMinor:x.amountMinor,providerCode:x.providerCode??null,
   storeCreditNoteId:x.storeCreditNoteId??null,idempotencyKey:x.idempotencyKey})),
  ...(exchangeCredit>0n?{exchangeAdjustmentId:input.exchangeAdjustmentId,exchangeCreditMinor:exchangeCredit.toString()}:{})}));
 const existingBill=await withTenantTransaction(tenantId,tx=>sequelize.query<any>(
  `SELECT id,bill_number,status,total_minor,paid_minor,balance_minor,request_fingerprint FROM billing.bills
   WHERE tenant_id=:tenantId AND idempotency_key=:key`,
  {replacements:{tenantId,key:input.idempotencyKey},type:QueryTypes.SELECT,transaction:tx}));
 if(existingBill.length){if(existingBill[0].request_fingerprint!==checkoutFingerprint)throw Object.assign(new Error("CHECKOUT_IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_REQUEST"),{statusCode:409});
  const {request_fingerprint,...bill}=existingBill[0];return {replayed:true,bill};}
 const storeRows=await withTenantTransaction(tenantId,tx=>sequelize.query<any>(
  `SELECT s.code,s.currency_code,s.timezone,a.state_code FROM store.stores s JOIN store.store_addresses a
   ON a.store_id=s.id AND a.tenant_id=s.tenant_id AND a.address_type='registered'
   WHERE s.id=:storeId AND s.tenant_id=:tenantId AND s.status='active' LIMIT 1`,
  {replacements:{tenantId,storeId:input.storeId},type:QueryTypes.SELECT,transaction:tx}));
 if(!storeRows.length)throw Object.assign(new Error("ACTIVE_STORE_NOT_FOUND"),{statusCode:404});
 const currency=String(storeRows[0].currency_code).trim(),stateCode=String(storeRows[0].state_code);
 const assortment=await withTenantTransaction(tenantId,tx=>sequelize.query<any>(
  `SELECT v.id FROM catalogue.product_variants v
   JOIN catalogue.products p ON p.id=v.product_id AND p.tenant_id=v.tenant_id
   JOIN catalogue.tenant_assortments ta ON ta.tenant_id=p.tenant_id AND ta.product_id=p.id AND ta.is_enabled=true
   LEFT JOIN catalogue.store_assortments sa ON sa.tenant_id=p.tenant_id AND sa.product_id=p.id AND sa.store_id=:storeId
   WHERE v.tenant_id=:tenantId AND v.id IN (:variantIds) AND v.status='active'
    AND p.status='active' AND COALESCE(sa.is_enabled,true)=true`,
  {replacements:{tenantId,storeId:input.storeId,variantIds:input.lines.map(x=>x.variantId)},type:QueryTypes.SELECT,transaction:tx}));
 if(assortment.length!==input.lines.length)throw Object.assign(new Error("VARIANT_NOT_IN_STORE_ASSORTMENT"),{statusCode:404});
 const quotes:Quote[]=[];
 for(const line of input.lines){
  const q=await quotePrice(tenantId,{variantId:line.variantId,quantity:line.quantity,channel:"pos",storeId:input.storeId,stateCode,supplyInterstate:false});
  if(String(q.currency_code).trim()!==currency)throw Object.assign(new Error("PRICE_CURRENCY_MISMATCH"),{statusCode:409});
  quotes.push(q);
 }
 const lineData=quotes.map((q,i)=>{
  const inclusive=Boolean(q.is_tax_inclusive),basis=inclusive?bi(q.total_minor):bi(q.taxable_minor);
  return {quote:q,variant_id:q.variant_id,quantity:input.lines[i].quantity,
   discountBasis:basis,discount:0n,eligible:true,line_number:i+1};
 });
 const baseSubtotal=lineData.reduce((a,l)=>a+l.discountBasis,0n);
 const loyaltyQuote=input.loyaltyPointsToRedeem
  ? await getPosLoyaltyQuote(tenantId,input.storeId,input.customerReference,input.loyaltyPointsToRedeem)
  : null;
 const execute=async(transaction:Transaction)=>{
  await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:lockKey,0))",
   {replacements:{lockKey:`billing:${tenantId}:${input.idempotencyKey}`},transaction});
  const prior=await sequelize.query<any>(
   `SELECT id,bill_number,status,total_minor,paid_minor,balance_minor,request_fingerprint FROM billing.bills
    WHERE tenant_id=:tenantId AND idempotency_key=:key`,
   {replacements:{tenantId,key:input.idempotencyKey},type:QueryTypes.SELECT,transaction});
  if(prior.length){if(prior[0].request_fingerprint!==checkoutFingerprint)throw Object.assign(new Error("CHECKOUT_IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_REQUEST"),{statusCode:409});
   const {request_fingerprint,...bill}=prior[0];return {replayed:true,bill};}
  if(exchangeCredit>0n){
   const creditSource=await sequelize.query<any>(`SELECT a.id,a.total_minor,a.currency_code,a.adjustment_type,b.store_id
    FROM billing.bill_adjustments a JOIN billing.bills b ON b.id=a.original_bill_id AND b.tenant_id=a.tenant_id
    WHERE a.tenant_id=:tenantId AND a.id=:adjustmentId AND a.status='posted' FOR SHARE OF a,b`,
    {replacements:{tenantId,adjustmentId:input.exchangeAdjustmentId},type:QueryTypes.SELECT,transaction});
   if(!creditSource.length||creditSource[0].adjustment_type!=="exchange"||creditSource[0].store_id!==input.storeId||
      String(creditSource[0].currency_code).trim()!==currency||exchangeCredit>bi(creditSource[0].total_minor))
    throw Object.assign(new Error("EXCHANGE_CREDIT_SOURCE_INVALID"),{statusCode:409});
  }
  const promoCodes=[...new Set([...(input.promotionCodes??[]),...(input.promotionCode?[input.promotionCode]:[])].map(x=>x.trim()).filter(Boolean).sort((a,b)=>a.localeCompare(b)))];
  if(promoCodes.length>3)throw Object.assign(new Error("MAXIMUM_THREE_PROMOTION_CODES"),{statusCode:400});
  const promosApplied:Array<{promo:any;discount:bigint}>=[];
  let discount=0n;
  if(promoCodes.length){
   const productIds=await sequelize.query<any>(`SELECT variant_id,product_id FROM catalogue.product_variants WHERE tenant_id=:tenantId AND variant_id IN (:ids)`,{replacements:{tenantId,ids:lineData.map(x=>x.variant_id)},type:QueryTypes.SELECT,transaction});
   const productByVariant=new Map(productIds.map((x:any)=>[x.variant_id,x.product_id]));
   for(const code of promoCodes){
    const promo=await promotionForCheckout(tenantId,transaction,code,"pos",baseSubtotal-discount,input.customerReference);
    if(promosApplied.length&&(promo.stacking_mode!=="stackable"||promosApplied.some(x=>x.promo.stacking_mode!=="stackable")))throw Object.assign(new Error("PROMOTION_COMBINATION_NOT_ALLOWED"),{statusCode:409});
    const allowed=await sequelize.query<any>(`SELECT product_id FROM pricing.promotion_products WHERE tenant_id=:tenantId AND promotion_id=:promotionId`,{replacements:{tenantId,promotionId:promo.id},type:QueryTypes.SELECT,transaction});
    const allowedIds=new Set(allowed.map((x:any)=>x.product_id));
    const eligible=lineData.filter(l=>(!allowed.length||allowedIds.has(productByVariant.get(l.variant_id)))&&l.discountBasis>l.discount);
    if(!eligible.length)throw Object.assign(new Error("PROMOTION_NOT_APPLICABLE"),{statusCode:400});
    const eligibleBase=eligible.reduce((a,l)=>a+(l.discountBasis-l.discount),0n);
    if(eligibleBase<bi(promo.min_subtotal_minor))throw Object.assign(new Error("PROMOTION_MINIMUM_NOT_MET"),{statusCode:400});
    let promoDiscount=promo.discount_type==="percent"?(eligibleBase*bi(promo.discount_value))/10000n:bi(promo.discount_value);
    if(promo.max_discount_minor!==null)promoDiscount=promoDiscount<bi(promo.max_discount_minor)?promoDiscount:bi(promo.max_discount_minor);
    if(promoDiscount>eligibleBase)promoDiscount=eligibleBase;
    const shares=allocateProportionalDiscount(eligible.map(l=>l.discountBasis-l.discount),promoDiscount);
    eligible.forEach((line,index)=>{line.discount+=shares[index];});
    discount+=promoDiscount;promosApplied.push({promo,discount:promoDiscount});
   }
  }
  if(loyaltyQuote){
   const requested=bi(loyaltyQuote.discountMinor),bases=lineData.map(line=>line.discountBasis-line.discount);
   const eligibleBase=bases.reduce((sum,value)=>sum+(value>0n?value:0n),0n);
   if(requested<=0n||requested>eligibleBase)throw Object.assign(new Error("LOYALTY_REDEMPTION_EXCEEDS_CART_SUBTOTAL"),{statusCode:409});
   const indexes=bases.map((value,index)=>value>0n?index:-1).filter(index=>index>=0);
   const shares=allocateProportionalDiscount(indexes.map(index=>bases[index]),requested);
   indexes.forEach((index,position)=>{lineData[index].discount+=shares[position];});
   discount+=requested;
  }
  const interstate=false;
  lineData.forEach(l=>recalculateLine(l,interstate));
  const subtotal=baseSubtotal;
  const taxable=lineData.reduce((a,l)=>a+l.result.taxable,0n);
  const tax=lineData.reduce((a,l)=>a+l.result.tax,0n);
  const total=lineData.reduce((a,l)=>a+l.result.total,0n);
  if(input.expectedTotalMinor!==undefined&&total!==bi(input.expectedTotalMinor))throw Object.assign(new Error("CHECKOUT_EXPECTED_TOTAL_MISMATCH"),{statusCode:409});
  if(input.expectedCurrencyCode!==undefined&&currency.toUpperCase()!==input.expectedCurrencyCode.trim().toUpperCase())throw Object.assign(new Error("CHECKOUT_EXPECTED_CURRENCY_MISMATCH"),{statusCode:409});
  const appliedDiscount=lineData.reduce((a,l)=>a+l.discount,0n);
  if(appliedDiscount!==discount)throw new Error("DISCOUNT_ALLOCATION_MISMATCH");
  if(tenderTotal+exchangeCredit!==total)throw Object.assign(new Error("TENDER_AND_EXCHANGE_CREDIT_MUST_EQUAL_BILL_TOTAL"),{statusCode:400});
  const tenderRows=input.tenders.map(t=>({...t,status:t.method==="cash"||t.method==="store_credit"?"confirmed":"pending"}));
  const paid=exchangeCredit+tenderRows.filter(t=>t.status==="confirmed").reduce((a,t)=>a+bi(t.amountMinor),0n);
  const status=paid===total?"posted":"pending_payment";
  const sequence=await sequelize.query<any>(
   `INSERT INTO billing.bill_sequences(tenant_id,store_id,business_date,last_value)
    VALUES(:tenantId,:storeId,(now() AT TIME ZONE :timezone)::date,1)
    ON CONFLICT(tenant_id,store_id,business_date) DO UPDATE SET last_value=billing.bill_sequences.last_value+1
    RETURNING to_char(business_date,'YYYYMMDD') AS business_date_key,last_value`,
   {replacements:{tenantId,storeId:input.storeId,timezone:storeRows[0].timezone},type:QueryTypes.SELECT,transaction});
  const businessDate=String(sequence[0].business_date_key);
  const billPrefix=String(storeRows[0].code).replace(/[^A-Za-z0-9-]/g,"").toUpperCase().slice(0,20);
  const billNumber=`${billPrefix}-${businessDate}-${String(sequence[0].last_value).padStart(6,"0")}`;
  const bills=await sequelize.query<any>(
   `INSERT INTO billing.bills(tenant_id,store_id,warehouse_id,stock_location_id,bill_number,idempotency_key,
    channel,status,currency_code,subtotal_minor,discount_minor,taxable_minor,tax_minor,total_minor,paid_minor,balance_minor,
    promotion_id,customer_reference,cashier_user_id,terminal_id,posted_at,request_fingerprint)
    VALUES(:tenantId,:storeId,:warehouseId,:locationId,:billNumber,:key,'pos',:status,:currency,:subtotal,:discount,
     :taxable,:tax,:total,:paid,:balance,:promotionId,:customerReference,:actor,:terminalId,
     NULL,:fingerprint)
    RETURNING id,bill_number,status,total_minor,paid_minor,balance_minor`,
   {replacements:{tenantId,storeId:input.storeId,warehouseId:input.warehouseId,locationId:input.stockLocationId,
    billNumber,key:input.idempotencyKey,status:'pending_payment',currency,subtotal:subtotal.toString(),discount:appliedDiscount.toString(),
    taxable:taxable.toString(),tax:tax.toString(),total:total.toString(),paid:paid.toString(),balance:(total-paid).toString(),
    promotionId:promosApplied[0]?.promo.id??null,customerReference:input.customerReference??null,actor:actorUserId,terminalId:input.terminalId??null,fingerprint:checkoutFingerprint},
    type:QueryTypes.SELECT,transaction});
  let bill=bills[0];
  if(loyaltyQuote){
   await consumeLoyaltyPointsForBillInTransaction(transaction,tenantId,input.storeId,loyaltyQuote.customerId,
    bill.id,loyaltyQuote.points,loyaltyQuote.discountMinor);
  }
  if(exchangeCredit>0n){
   await sequelize.query(`INSERT INTO billing.exchange_bill_credits(tenant_id,bill_id,adjustment_id,amount_minor,currency_code,idempotency_key)
    VALUES(:tenantId,:billId,:adjustmentId,:amount,:currency,:key)`,
    {replacements:{tenantId,billId:bill.id,adjustmentId:input.exchangeAdjustmentId,amount:exchangeCredit.toString(),currency,
     key:`${input.idempotencyKey}:exchange-credit`},transaction});
  }
  for(const line of lineData){
   const q=line.quote,res=line.result;
   await sequelize.query(
    `INSERT INTO billing.bill_lines(tenant_id,bill_id,line_number,variant_id,sku,product_name,quantity,mrp_minor,
     unit_price_minor,is_tax_inclusive,discount_minor,hsn_sac_code,hsn_sac_source,taxable_minor,cgst_bps,sgst_bps,igst_bps,cess_bps,
     cgst_minor,sgst_minor,igst_minor,cess_minor,tax_minor,total_minor)
     VALUES(:tenantId,:billId,:line,:variantId,:sku,:name,:quantity,:mrp,:unit,:inclusive,:discount,:hsnSacCode,:hsnSacSource,:taxable,
      :cgstBps,:sgstBps,:igstBps,:cessBps,:cgst,:sgst,:igst,:cess,:tax,:total)`,
    {replacements:{tenantId,billId:bill.id,line:line.line_number,variantId:line.variant_id,sku:q.sku,name:q.product_name,
     quantity:line.quantity,mrp:q.mrp_minor,unit:q.selling_price_minor,inclusive:q.is_tax_inclusive,
     discount:line.discount.toString(),hsnSacCode:q.hsn_sac_code??null,hsnSacSource:q.hsn_sac_code?"catalogue_snapshot":"unclassified",taxable:res.taxable.toString(),cgstBps:q.cgst_bps,sgstBps:q.sgst_bps,
     igstBps:q.igst_bps,cessBps:q.cess_bps,cgst:res.amounts.cgst.toString(),sgst:res.amounts.sgst.toString(),
     igst:res.amounts.igst.toString(),cess:res.amounts.cess.toString(),tax:res.tax.toString(),total:res.total.toString()},
     transaction});
  }
  for(let i=0;i<tenderRows.length;i++){
   const t=tenderRows[i];
   let cashShiftId:string|null=null;
   if(t.method==="cash"){
    const activeShift=await sequelize.query<any>(`SELECT id FROM cash.shifts
      WHERE tenant_id=:tenantId AND store_id=:storeId AND terminal_id=:terminalId
       AND cashier_user_id=:actor AND status='open' FOR UPDATE`,
      {replacements:{tenantId,storeId:input.storeId,terminalId:input.terminalId,actor:actorUserId},type:QueryTypes.SELECT,transaction});
    if(!activeShift.length)throw Object.assign(new Error("OPEN_CASH_SHIFT_REQUIRED"),{statusCode:409});
    cashShiftId=activeShift[0].id;
   }
   if(t.method==="store_credit"){
    if(!input.customerReference||!/^([0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/i.test(input.customerReference))
     throw Object.assign(new Error("STORE_CREDIT_REQUIRES_CUSTOMER_REFERENCE"),{statusCode:400});
    const debited=await sequelize.query<any>(`UPDATE billing.customer_credit_notes
     SET remaining_minor=remaining_minor-:amount::bigint,
      status=CASE WHEN remaining_minor-:amount::bigint=0 THEN 'redeemed' ELSE 'partially_redeemed' END,
      updated_at=now()
     WHERE tenant_id=:tenantId AND id=:noteId AND customer_id=:customerId AND store_id=:storeId
      AND currency_code=:currency AND status IN ('issued','partially_redeemed')
      AND remaining_minor>=:amount::bigint
     RETURNING remaining_minor::text remaining`,
     {replacements:{tenantId,noteId:t.storeCreditNoteId,customerId:input.customerReference,storeId:input.storeId,
      currency,amount:t.amountMinor},type:QueryTypes.SELECT,transaction});
    if(!debited.length)throw Object.assign(new Error("CUSTOMER_CREDIT_NOTE_UNAVAILABLE_OR_INSUFFICIENT"),{statusCode:409});
   }
   const tenderInsert=await sequelize.query<any>(
    `INSERT INTO billing.tenders(tenant_id,bill_id,tender_number,method,status,amount_minor,currency_code,provider_code,idempotency_key,confirmed_at,cash_shift_id)
     VALUES(:tenantId,:billId,:number,:method,:status,:amount,:currency,:provider,:key,
      CASE WHEN :status='confirmed' THEN now() ELSE NULL END,:cashShiftId) RETURNING id`,
    {replacements:{tenantId,billId:bill.id,number:i+1,method:t.method,status:t.status,amount:t.amountMinor,
     currency,provider:t.providerCode??null,key:t.idempotencyKey,cashShiftId},type:QueryTypes.SELECT,transaction});
   if(t.method==="store_credit"){
    const remaining=await sequelize.query<any>(`SELECT remaining_minor::text FROM billing.customer_credit_notes
     WHERE tenant_id=:tenantId AND id=:noteId`,{replacements:{tenantId,noteId:t.storeCreditNoteId},type:QueryTypes.SELECT,transaction});
    await sequelize.query(`INSERT INTO billing.customer_credit_note_events
     (tenant_id,credit_note_id,event_type,amount_minor,balance_after_minor,source_type,source_id,bill_id,tender_id,created_by)
     VALUES(:tenantId,:noteId,'redeemed',:amount,:remaining,'pos_bill_tender',:tenderId,:billId,:tenderId,:actor)`,
     {replacements:{tenantId,noteId:t.storeCreditNoteId,amount:t.amountMinor,remaining:remaining[0].remaining_minor,
      tenderId:tenderInsert[0].id,billId:bill.id,actor:actorUserId},transaction});
   }
  }
  for(const applied of promosApplied){
   await sequelize.query(`INSERT INTO billing.promotion_redemptions(tenant_id,promotion_id,bill_id,discount_minor) VALUES(:tenantId,:promotionId,:billId,:discount)`,{replacements:{tenantId,promotionId:applied.promo.id,billId:bill.id,discount:applied.discount.toString()},transaction});
   if(applied.promo.customerId) await sequelize.query(`INSERT INTO pricing.promotion_customer_redemptions(tenant_id,promotion_id,customer_id,bill_id,discount_minor) VALUES(:tenantId,:promotionId,:customerId,:billId,:discount)`,{replacements:{tenantId,promotionId:applied.promo.id,customerId:applied.promo.customerId,billId:bill.id,discount:applied.discount.toString()},transaction});
  }
  const stockBill={...bill,warehouse_id:input.warehouseId,stock_location_id:input.stockLocationId,store_id:input.storeId};
  const stockLines=lineData.map(l=>({...l,quantity:l.quantity,line_number:l.line_number,variant_id:l.variant_id}));
  if(status==="posted"){
   await applyStockIssue(tenantId,transaction,stockBill,stockLines,actorUserId,false);
   const posted=await sequelize.query<any>(
    `UPDATE billing.bills SET status='posted',posted_at=now(),updated_at=now()
     WHERE tenant_id=:tenantId AND id=:billId AND status='pending_payment'
     RETURNING id,bill_number,status,total_minor,paid_minor,balance_minor`,
    {replacements:{tenantId,billId:bill.id},type:QueryTypes.SELECT,transaction});
   bill=posted[0];
   await accrueLoyaltyForPostedPosBillInTransaction(transaction,tenantId,input.storeId,bill.id,input.customerReference);
  }else await reserveBillStock(tenantId,transaction,stockBill,stockLines,actorUserId);
  return {replayed:false,bill};
 };
 // A caller-owned transaction is never committed or rolled back here. This
 // allows higher-level workflows to compose checkout writes with return and
 // accounting writes under one tenant-scoped transaction.
 return callerTransaction ? execute(callerTransaction) : withTenantTransaction(tenantId,execute);
}
async function recordLateCaptureRecoveryObligation(transaction:Transaction,tenantId:string,input:{
 tenderId:string;billId:string;providerCode:string;providerEventId:string;providerReference:string;
 amountMinor:string;currencyCode:string;payloadHash:string;
}){
 const cases=await sequelize.query<any>(`SELECT id FROM billing.payment_reconciliation_cases
  WHERE tenant_id=:tenantId AND provider_code=:provider AND provider_event_id=:eventId FOR UPDATE`,
  {replacements:{tenantId,provider:input.providerCode,eventId:input.providerEventId},type:QueryTypes.SELECT,transaction});
 if(!cases.length)throw Object.assign(new Error("LATE_CAPTURE_RECONCILIATION_CASE_MISSING"),{statusCode:409});
 const inserted=await sequelize.query<any>(`INSERT INTO billing.payment_capture_recovery_obligations
  (tenant_id,reconciliation_case_id,tender_id,bill_id,provider_code,provider_event_id,provider_reference,amount_minor,currency_code,payload_hash)
  VALUES(:tenantId,:caseId,:tenderId,:billId,:provider,:eventId,:reference,:amount,:currency,:hash)
  ON CONFLICT(tenant_id,reconciliation_case_id) DO NOTHING RETURNING id`,
  {replacements:{tenantId,caseId:cases[0].id,tenderId:input.tenderId,billId:input.billId,provider:input.providerCode,
   eventId:input.providerEventId,reference:input.providerReference,amount:input.amountMinor,
   currency:input.currencyCode.toUpperCase(),hash:input.payloadHash},type:QueryTypes.SELECT,transaction});
 const existing=inserted[0]??(await sequelize.query<any>(`SELECT id FROM billing.payment_capture_recovery_obligations
  WHERE tenant_id=:tenantId AND reconciliation_case_id=:caseId FOR UPDATE`,
  {replacements:{tenantId,caseId:cases[0].id},type:QueryTypes.SELECT,transaction}))[0];
 if(!existing)throw Object.assign(new Error("LATE_CAPTURE_OBLIGATION_NOT_PERSISTED"),{statusCode:500});
 // Recognize the payable at the moment the authenticated late capture is
 // converted into a refund obligation, whenever finance is initialized.
 const finance=await sequelize.query<any>(`SELECT functional_currency_code FROM finance.tenant_settings WHERE tenant_id=:tenantId`,
  {replacements:{tenantId},type:QueryTypes.SELECT,transaction});
 if(finance.length){
  const journal=await sequelize.query<any>(`SELECT id FROM finance.journal_entries WHERE tenant_id=:tenantId
   AND source_type='late_capture_refund_liability' AND source_id=:sourceId`,
   {replacements:{tenantId,sourceId:existing.id},type:QueryTypes.SELECT,transaction});
  if(!journal.length)await createJournalInTransaction(transaction,tenantId,null,{entryDate:new Date().toISOString().slice(0,10),
   description:"Recognize late-capture customer refund liability",reference:input.providerReference,
   sourceType:"late_capture_refund_liability",sourceId:existing.id,currencyCode:input.currencyCode.toUpperCase(),post:true,
   lines:[{accountCode:"1020",description:"Captured funds held in processor clearing",debitMinor:input.amountMinor,creditMinor:"0"},
    {accountCode:"2300",description:"Customer refund payable",debitMinor:"0",creditMinor:input.amountMinor}]});
 }
 return existing.id;
}

export async function confirmPaymentFromAdapter(tenantId:string,input:{
 tenderId:string;providerCode:string;providerEventId:string;providerReference:string;amountMinor:string;currencyCode:string;payloadHash:string;
}){
 return withTenantTransaction(tenantId,async transaction=>{
  const owner=await sequelize.query<any>(
   `SELECT bill_id FROM billing.tenders WHERE tenant_id=:tenantId AND id=:tenderId`,
   {replacements:{tenantId,tenderId:input.tenderId},type:QueryTypes.SELECT,transaction});
  if(!owner.length)throw Object.assign(new Error("TENDER_NOT_FOUND"),{statusCode:404});
  const billRows=await sequelize.query<any>(
   `SELECT id,bill_number,status AS bill_status,total_minor,paid_minor,balance_minor,store_id,warehouse_id,stock_location_id,customer_reference
    FROM billing.bills WHERE tenant_id=:tenantId AND id=:billId FOR UPDATE`,
   {replacements:{tenantId,billId:owner[0].bill_id},type:QueryTypes.SELECT,transaction});
  if(!billRows.length)throw Object.assign(new Error("BILL_NOT_FOUND"),{statusCode:404});
  const tenderRows=await sequelize.query<any>(
   `SELECT id,bill_id,status,provider_code,amount_minor,currency_code FROM billing.tenders
    WHERE tenant_id=:tenantId AND id=:tenderId FOR UPDATE`,
   {replacements:{tenantId,tenderId:input.tenderId},type:QueryTypes.SELECT,transaction});
  const rows=[{...billRows[0],...tenderRows[0]}];
  const t=rows[0];
  if(t.provider_code!==input.providerCode)throw Object.assign(new Error("TENDER_NOT_CONFIRMABLE"),{statusCode:409});
  // P89 status polling is evidence only. Reconcile it with the authenticated
  // callback before allowing the existing financial settlement transaction.
  const statusEvidence=await sequelize.query<any>(`SELECT status,provider_reference,provider_event_id
   FROM billing.payment_provider_status_checks WHERE tenant_id=:tenantId AND tender_id=:tenderId FOR UPDATE`,
   {replacements:{tenantId,tenderId:input.tenderId},type:QueryTypes.SELECT,transaction});
  const evidence=statusEvidence[0];
  const evidenceDisposition=evaluatePaymentStatusEvidence(evidence?{
   status:evidence.status,providerReference:evidence.provider_reference??null,providerEventId:evidence.provider_event_id??null
  }:null,{providerReference:input.providerReference,providerEventId:input.providerEventId});
  if(evidenceDisposition==="reconciliation_required"){
   const priorCase=await sequelize.query<any>(`SELECT payload_hash,amount_minor::text,currency_code,provider_reference
    FROM billing.payment_reconciliation_cases WHERE tenant_id=:tenantId AND provider_code=:provider
     AND provider_event_id=:eventId FOR UPDATE`,
    {replacements:{tenantId,provider:input.providerCode,eventId:input.providerEventId},type:QueryTypes.SELECT,transaction});
   if(priorCase.length&&(priorCase[0].payload_hash!==input.payloadHash||
      String(priorCase[0].amount_minor)!==String(input.amountMinor)||String(priorCase[0].currency_code).trim()!==input.currencyCode.toUpperCase()||
      priorCase[0].provider_reference!==input.providerReference))
    throw Object.assign(new Error("PAYMENT_EVENT_ID_REUSED_WITH_DIFFERENT_PAYLOAD"),{statusCode:409});
   await sequelize.query(`INSERT INTO billing.payment_reconciliation_cases
    (tenant_id,tender_id,bill_id,provider_code,provider_event_id,provider_reference,amount_minor,currency_code,payload_hash,reason)
    VALUES(:tenantId,:tenderId,:billId,:provider,:eventId,:reference,:amount,:currency,:hash,'PROVIDER_STATUS_CALLBACK_CONFLICT')
    ON CONFLICT(tenant_id,provider_code,provider_event_id) DO NOTHING`,
    {replacements:{tenantId,tenderId:input.tenderId,billId:t.bill_id,provider:input.providerCode,eventId:input.providerEventId,
     reference:input.providerReference,amount:input.amountMinor,currency:input.currencyCode.toUpperCase(),hash:input.payloadHash},transaction});
   return {replayed:false,reconciliationRequired:true,billStatus:t.bill_status,reason:"PROVIDER_STATUS_CALLBACK_CONFLICT"};
  }
  const priorEvent=await sequelize.query<any>(`SELECT tender_id,provider_reference,payload_hash,event_type
   FROM billing.payment_events WHERE tenant_id=:tenantId AND provider_code=:provider AND provider_event_id=:eventId FOR UPDATE`,
   {replacements:{tenantId,provider:input.providerCode,eventId:input.providerEventId},type:QueryTypes.SELECT,transaction});
  const event=priorEvent[0];
  const disposition=resolveProviderEventDisposition(priorEvent.length?{ownerId:event.tender_id,providerReference:event.provider_reference,
   payloadHash:event.payload_hash,eventType:event.event_type}:null,
   {ownerId:input.tenderId,providerReference:input.providerReference,payloadHash:input.payloadHash,eventType:"payment_confirmed"},t.status==="confirmed");
  if(disposition==="replay")return {replayed:true,billStatus:t.bill_status};
  if(disposition==="reconciliation_required"){
   const queued=await sequelize.query<any>(`SELECT owner_type,owner_id,provider_reference,event_type,payload_hash
    FROM billing.provider_callback_reconciliation_cases WHERE tenant_id=:tenantId AND provider_code=:provider
     AND provider_event_id=:eventId FOR UPDATE`,{replacements:{tenantId,provider:input.providerCode,eventId:input.providerEventId},type:QueryTypes.SELECT,transaction});
   if(queued.length&&(queued[0].owner_type!=="payment"||queued[0].owner_id!==input.tenderId||
      queued[0].provider_reference!==input.providerReference||queued[0].event_type!=="payment_confirmed"||queued[0].payload_hash!==input.payloadHash))
    throw Object.assign(new Error("PROVIDER_EVENT_ID_REUSED_WITH_DIFFERENT_PAYLOAD"),{statusCode:409});
   await sequelize.query(`INSERT INTO billing.provider_callback_reconciliation_cases
    (tenant_id,owner_type,owner_id,provider_code,provider_event_id,provider_reference,event_type,payload_hash,reason)
    VALUES(:tenantId,'payment',:ownerId,:provider,:eventId,:reference,'payment_confirmed',:hash,'PAYMENT_ALREADY_CONFIRMED_WITH_NEW_EVENT')
    ON CONFLICT(tenant_id,provider_code,provider_event_id) DO NOTHING`,
    {replacements:{tenantId,ownerId:input.tenderId,provider:input.providerCode,eventId:input.providerEventId,
     reference:input.providerReference,hash:input.payloadHash},transaction});
   return {replayed:false,reconciliationRequired:true,billStatus:t.bill_status,reason:"PAYMENT_ALREADY_CONFIRMED_WITH_NEW_EVENT"};
  }
  if(bi(t.amount_minor)!==bi(input.amountMinor)||String(t.currency_code).trim()!==input.currencyCode.toUpperCase())
   throw Object.assign(new Error("PAYMENT_AMOUNT_OR_CURRENCY_MISMATCH"),{statusCode:409});
  if(t.status!=="pending"||t.bill_status!=="pending_payment"){
   const priorCase=await sequelize.query<any>(`SELECT payload_hash,amount_minor::text,currency_code,provider_reference
    FROM billing.payment_reconciliation_cases WHERE tenant_id=:tenantId AND provider_code=:provider
     AND provider_event_id=:eventId FOR UPDATE`,
    {replacements:{tenantId,provider:input.providerCode,eventId:input.providerEventId},type:QueryTypes.SELECT,transaction});
   if(priorCase.length&&(priorCase[0].payload_hash!==input.payloadHash||
      String(priorCase[0].amount_minor)!==input.amountMinor||String(priorCase[0].currency_code).trim()!==input.currencyCode.toUpperCase()||
      priorCase[0].provider_reference!==input.providerReference))
    throw Object.assign(new Error("PAYMENT_EVENT_ID_REUSED_WITH_DIFFERENT_PAYLOAD"),{statusCode:409});
   await sequelize.query(`INSERT INTO billing.payment_reconciliation_cases
    (tenant_id,tender_id,bill_id,provider_code,provider_event_id,provider_reference,amount_minor,currency_code,payload_hash,reason)
    VALUES(:tenantId,:tenderId,:billId,:provider,:eventId,:reference,:amount,:currency,:hash,:reason)
    ON CONFLICT(tenant_id,provider_code,provider_event_id) DO NOTHING`,
    {replacements:{tenantId,tenderId:input.tenderId,billId:t.bill_id,provider:input.providerCode,eventId:input.providerEventId,
     reference:input.providerReference,amount:input.amountMinor,currency:input.currencyCode.toUpperCase(),hash:input.payloadHash,
     reason:t.bill_status!=="pending_payment"?"PAYMENT_CAPTURE_AFTER_BILL_CLOSED":"TENDER_NOT_PENDING"},transaction});
   const lateCaptureReservations=t.bill_status==="pending_payment"?await sequelize.query<any>(`SELECT count(*)::int AS valid_count
    FROM inventory.stock_reservations WHERE tenant_id=:tenantId AND reference_type='bill' AND reference_id=:billId
     AND status='active' AND (expires_at IS NULL OR expires_at>now())`,
    {replacements:{tenantId,billId:t.bill_id},type:QueryTypes.SELECT,transaction}):[{valid_count:0}];
   const lateCaptureEligible=shouldCreateLateCaptureRecovery({authenticatedCallback:true,tenderStatus:t.status,billStatus:t.bill_status,
    providerStatusConflict:false,amountMinor:input.amountMinor,tenderAmountMinor:String(t.amount_minor),currencyCode:input.currencyCode,
    tenderCurrencyCode:String(t.currency_code),reservationValidCount:Number(lateCaptureReservations[0].valid_count)});
   if(lateCaptureEligible)await recordLateCaptureRecoveryObligation(transaction,tenantId,{
    tenderId:input.tenderId,billId:t.bill_id,providerCode:input.providerCode,providerEventId:input.providerEventId,
    providerReference:input.providerReference,amountMinor:input.amountMinor,currencyCode:input.currencyCode,payloadHash:input.payloadHash});
   return {replayed:false,reconciliationRequired:true,billStatus:t.bill_status,reason:"PAYMENT_CAPTURE_AFTER_BILL_CLOSED",
    recoveryObligationCreated:lateCaptureEligible};
  }
  const reservationState=await sequelize.query<any>(`SELECT
    count(*) FILTER(WHERE status='active')::int AS active_count,
    count(*) FILTER(WHERE status='active' AND (expires_at IS NULL OR expires_at>now()))::int AS valid_count
   FROM inventory.stock_reservations WHERE tenant_id=:tenantId AND reference_type='bill' AND reference_id=:billId`,
   {replacements:{tenantId,billId:t.bill_id},type:QueryTypes.SELECT,transaction});
  if(Number(reservationState[0].valid_count)===0){
   const priorCase=await sequelize.query<any>(`SELECT payload_hash,amount_minor::text,currency_code,provider_reference
    FROM billing.payment_reconciliation_cases WHERE tenant_id=:tenantId AND provider_code=:provider
     AND provider_event_id=:eventId FOR UPDATE`,
    {replacements:{tenantId,provider:input.providerCode,eventId:input.providerEventId},type:QueryTypes.SELECT,transaction});
   if(priorCase.length&&(priorCase[0].payload_hash!==input.payloadHash||
      String(priorCase[0].amount_minor)!==input.amountMinor||String(priorCase[0].currency_code).trim()!==input.currencyCode.toUpperCase()||
      priorCase[0].provider_reference!==input.providerReference))
    throw Object.assign(new Error("PAYMENT_EVENT_ID_REUSED_WITH_DIFFERENT_PAYLOAD"),{statusCode:409});
   await sequelize.query(`INSERT INTO billing.payment_reconciliation_cases
    (tenant_id,tender_id,bill_id,provider_code,provider_event_id,provider_reference,amount_minor,currency_code,payload_hash,reason)
    VALUES(:tenantId,:tenderId,:billId,:provider,:eventId,:reference,:amount,:currency,:hash,'PAYMENT_CAPTURE_AFTER_RESERVATION_EXPIRY')
    ON CONFLICT(tenant_id,provider_code,provider_event_id) DO NOTHING`,
    {replacements:{tenantId,tenderId:input.tenderId,billId:t.bill_id,provider:input.providerCode,eventId:input.providerEventId,
     reference:input.providerReference,amount:input.amountMinor,currency:input.currencyCode.toUpperCase(),hash:input.payloadHash},transaction});
   const lateCaptureEligible=shouldCreateLateCaptureRecovery({authenticatedCallback:true,tenderStatus:t.status,billStatus:t.bill_status,
    providerStatusConflict:false,amountMinor:input.amountMinor,tenderAmountMinor:String(t.amount_minor),currencyCode:input.currencyCode,
    tenderCurrencyCode:String(t.currency_code),reservationValidCount:Number(reservationState[0].valid_count)});
   if(lateCaptureEligible)await recordLateCaptureRecoveryObligation(transaction,tenantId,{
    tenderId:input.tenderId,billId:t.bill_id,providerCode:input.providerCode,providerEventId:input.providerEventId,
    providerReference:input.providerReference,amountMinor:input.amountMinor,currencyCode:input.currencyCode,payloadHash:input.payloadHash});
   return {replayed:false,reconciliationRequired:true,billStatus:t.bill_status,reason:"PAYMENT_CAPTURE_AFTER_RESERVATION_EXPIRY",
    recoveryObligationCreated:lateCaptureEligible};
  }
  const event=await sequelize.query<any>(
   `INSERT INTO billing.payment_events(tenant_id,tender_id,provider_code,provider_event_id,provider_reference,event_type,payload_hash)
    VALUES(:tenantId,:tenderId,:provider,:eventId,:reference,'payment_confirmed',:hash)
    ON CONFLICT(tenant_id,provider_code,provider_event_id) DO NOTHING RETURNING id`,
   {replacements:{tenantId,tenderId:input.tenderId,provider:input.providerCode,eventId:input.providerEventId,
    reference:input.providerReference,hash:input.payloadHash},type:QueryTypes.SELECT,transaction});
  if(!event.length)throw Object.assign(new Error("PAYMENT_EVENT_ALREADY_PROCESSED"),{statusCode:409});
  await sequelize.query(`UPDATE billing.tenders SET status='confirmed',provider_reference=:reference,confirmed_at=now(),updated_at=now()
   WHERE tenant_id=:tenantId AND id=:tenderId`,
   {replacements:{tenantId,tenderId:input.tenderId,reference:input.providerReference},transaction});
  const totals=await sequelize.query<any>(
   `SELECT COALESCE(sum(amount_minor) FILTER(WHERE status='confirmed'),0)::text AS paid,
    count(*) FILTER(WHERE status='pending')::int AS pending
    FROM billing.tenders WHERE tenant_id=:tenantId AND bill_id=:billId`,
   {replacements:{tenantId,billId:t.bill_id},type:QueryTypes.SELECT,transaction});
  const creditRows=await sequelize.query<any>(`SELECT COALESCE(sum(amount_minor),0)::text amount FROM billing.exchange_bill_credits
   WHERE tenant_id=:tenantId AND bill_id=:billId`,{replacements:{tenantId,billId:t.bill_id},type:QueryTypes.SELECT,transaction});
  const paid=bi(totals[0].paid)+bi(creditRows[0].amount);
  if(Number(totals[0].pending)===0&&paid===bi(t.total_minor)){
   const lines=await sequelize.query<any>(
    `SELECT line_number,variant_id,quantity::text FROM billing.bill_lines
     WHERE tenant_id=:tenantId AND bill_id=:billId ORDER BY line_number`,
    {replacements:{tenantId,billId:t.bill_id},type:QueryTypes.SELECT,transaction});
   await applyStockIssue(tenantId,transaction,{...t,id:t.bill_id},lines,null,true);
   const posted=await sequelize.query<any>(`UPDATE billing.bills SET status='posted',paid_minor=:paid,balance_minor=0,posted_at=now(),updated_at=now()
    WHERE tenant_id=:tenantId AND id=:billId AND status='pending_payment' RETURNING id`,
    {replacements:{tenantId,billId:t.bill_id,paid:paid.toString()},type:QueryTypes.SELECT,transaction});
   if(!posted.length)throw Object.assign(new Error("POS_BILL_POSTING_STATE_CHANGED"),{statusCode:409});
   await accrueLoyaltyForPostedPosBillInTransaction(transaction,tenantId,t.store_id,t.bill_id,t.customer_reference);
   // When finance is initialized, create the balanced POS sales journal in
   // the same transaction as final tender confirmation and stock issue.
   // If finance is not initialized, the normal source-posting endpoint can
   // post this exact bill later; no duplicate journal can be created.
   const financeJournal=await postPosBillSalesJournalInTransaction(transaction,tenantId,null,t.bill_id);
   return {replayed:false,billStatus:"posted",paidMinor:paid.toString(),financeJournal};
  }
  await sequelize.query(`UPDATE billing.bills SET paid_minor=:paid,balance_minor=total_minor-:paid,updated_at=now()
   WHERE tenant_id=:tenantId AND id=:billId AND status='pending_payment'`,
   {replacements:{tenantId,billId:t.bill_id,paid:paid.toString()},transaction});
  return {replayed:false,billStatus:"pending_payment",paidMinor:paid.toString()};
 });
}
export async function getReceipt(tenantId:string,billId:string){
 return withTenantTransaction(tenantId,async transaction=>{
  const bills=await sequelize.query<any>(
   `SELECT b.id,b.bill_number,b.status,b.currency_code,b.subtotal_minor,b.discount_minor,b.taxable_minor,b.tax_minor,
    b.total_minor,b.paid_minor,b.balance_minor,b.customer_reference,b.created_at,s.name AS store_name,s.gstin,
    a.line1,a.line2,a.city,a.state_code,a.postal_code
    FROM billing.bills b JOIN store.stores s ON s.id=b.store_id AND s.tenant_id=b.tenant_id
    LEFT JOIN store.store_addresses a ON a.store_id=s.id AND a.tenant_id=s.tenant_id AND a.address_type='registered'
    WHERE b.tenant_id=:tenantId AND b.id=:billId`,
   {replacements:{tenantId,billId},type:QueryTypes.SELECT,transaction});
  if(!bills.length)throw Object.assign(new Error("BILL_NOT_FOUND"),{statusCode:404});
  const lines=await sequelize.query<any>(
   `SELECT line_number,sku,product_name,quantity,mrp_minor,unit_price_minor,is_tax_inclusive,discount_minor,
    taxable_minor,cgst_bps,sgst_bps,igst_bps,cess_bps,cgst_minor,sgst_minor,igst_minor,cess_minor,tax_minor,total_minor
    FROM billing.bill_lines WHERE tenant_id=:tenantId AND bill_id=:billId ORDER BY line_number`,
   {replacements:{tenantId,billId},type:QueryTypes.SELECT,transaction});
  const tenders=await sequelize.query<any>(
   `SELECT method,status,amount_minor,currency_code,provider_code,provider_reference,confirmed_at
    FROM billing.tenders WHERE tenant_id=:tenantId AND bill_id=:billId ORDER BY tender_number`,
   {replacements:{tenantId,billId},type:QueryTypes.SELECT,transaction});
  return {bill:bills[0],lines,tenders,receiptState:bills[0].status==="posted"?"final":"payment_pending"};
 });
}

export async function createPromotion(tenantId:string,input:{
 code:string;name:string;discountType:"percent"|"fixed";discountValue:string;maxDiscountMinor?:string|null;
 minSubtotalMinor:string;channel:"pos"|"ecommerce"|"marketplace"|"all";validFrom:string;validTo?:string|null;
 usageLimit?:number|null;productIds?:string[];couponCode?:string|null;maxPerCustomer?:number|null;stackingMode?:"exclusive"|"stackable";requiresApproval?:boolean;
}){
 return withTenantTransaction(tenantId,async transaction=>{
  const rows=await sequelize.query<any>(
   `INSERT INTO pricing.promotions(tenant_id,code,name,discount_type,discount_value,max_discount_minor,
    min_subtotal_minor,channel,coupon_code,valid_from,valid_to,usage_limit,max_per_customer,stacking_mode,requires_approval,status)
    VALUES(:tenantId,:code,:name,:type,:value,:maxDiscount,:minimum,:channel,:coupon,:validFrom,:validTo,:usageLimit,:maxPerCustomer,:stacking,:requiresApproval,'draft')
    RETURNING id,code,name,status`,
   {replacements:{tenantId,code:input.code,name:input.name,type:input.discountType,value:input.discountValue,
    maxDiscount:input.maxDiscountMinor??null,minimum:input.minSubtotalMinor,channel:input.channel,
    coupon:input.couponCode?.trim().toUpperCase()??null,validFrom:input.validFrom,validTo:input.validTo??null,usageLimit:input.usageLimit??null,maxPerCustomer:input.maxPerCustomer??null,stacking:input.stackingMode??"exclusive",requiresApproval:input.requiresApproval??false},
    type:QueryTypes.SELECT,transaction});
  const promotion=rows[0];
  if(input.productIds?.length){
   const products=await sequelize.query<any>(
    `SELECT id FROM catalogue.products WHERE tenant_id=:tenantId AND id IN (:ids)`,
    {replacements:{tenantId,ids:input.productIds},type:QueryTypes.SELECT,transaction});
   if(products.length!==new Set(input.productIds).size)throw Object.assign(new Error("PROMOTION_PRODUCT_NOT_FOUND"),{statusCode:404});
   for(const product of products)await sequelize.query(
    `INSERT INTO pricing.promotion_products(tenant_id,promotion_id,product_id)
     VALUES(:tenantId,:promotionId,:productId)`,
    {replacements:{tenantId,promotionId:promotion.id,productId:product.id},transaction});
  }
  return promotion;
 });
}
export async function activatePromotion(tenantId:string,promotionId:string){
 return withTenantTransaction(tenantId,async transaction=>{
  const rows=await sequelize.query<any>(
   `UPDATE pricing.promotions SET status='active',updated_at=now()
    WHERE tenant_id=:tenantId AND id=:promotionId AND status='draft'
     AND (valid_to IS NULL OR valid_to>valid_from) AND (requires_approval=false OR approved_at IS NOT NULL)
    RETURNING id,code,status,valid_from,valid_to`,
   {replacements:{tenantId,promotionId},type:QueryTypes.SELECT,transaction});
  if(!rows.length)throw Object.assign(new Error("PROMOTION_NOT_ACTIVATABLE"),{statusCode:409});
  return rows[0];
 });
}

export async function cancelPendingBill(tenantId:string,storeId:string,billId:string,actorUserId:string){
 return withTenantTransaction(tenantId,async transaction=>{
  const bills=await sequelize.query<any>(
   `SELECT id,store_id,warehouse_id,stock_location_id,status FROM billing.bills
    WHERE tenant_id=:tenantId AND id=:billId FOR UPDATE`,
   {replacements:{tenantId,billId},type:QueryTypes.SELECT,transaction});
  let bill=bills[0];
  if(!bill||bill.store_id!==storeId)throw Object.assign(new Error("BILL_NOT_FOUND"),{statusCode:404});
  if(bill.status!=="pending_payment")throw Object.assign(new Error("BILL_NOT_PENDING_PAYMENT"),{statusCode:409});
  const tenders=await sequelize.query<any>(
   `SELECT id,status FROM billing.tenders WHERE tenant_id=:tenantId AND bill_id=:billId FOR UPDATE`,
   {replacements:{tenantId,billId},type:QueryTypes.SELECT,transaction});
  if(tenders.some((t:any)=>t.status==="confirmed"))
   throw Object.assign(new Error("BILL_HAS_CONFIRMED_TENDER_REFUND_REQUIRED"),{statusCode:409});
  const reservations=await sequelize.query<any>(
   `SELECT id,warehouse_id,location_id,variant_id,batch_id,quantity::text FROM inventory.stock_reservations
    WHERE tenant_id=:tenantId AND reference_type='bill' AND reference_id=:billId AND status='active'
    FOR UPDATE`,
   {replacements:{tenantId,billId},type:QueryTypes.SELECT,transaction});
  for(const reservation of reservations){
   const balances=await sequelize.query<any>(
    `UPDATE inventory.stock_balances SET reserved=reserved-:quantity::numeric,version=version+1,updated_at=now()
     WHERE tenant_id=:tenantId AND warehouse_id=:warehouseId AND location_id=:locationId AND variant_id=:variantId
      AND reserved>=:quantity::numeric RETURNING on_hand::text,reserved::text`,
    {replacements:{tenantId,warehouseId:reservation.warehouse_id,locationId:reservation.location_id,
     variantId:reservation.variant_id,quantity:reservation.quantity},type:QueryTypes.SELECT,transaction});
   if(!balances.length)throw Object.assign(new Error("BILL_RESERVATION_BALANCE_MISMATCH"),{statusCode:409});
   if(reservation.batch_id){
    const batch=await sequelize.query<any>(`UPDATE inventory.batch_stock_balances SET reserved=reserved-:quantity::numeric,updated_at=now()
     WHERE tenant_id=:tenantId AND batch_id=:batchId AND location_id=:locationId AND reserved>=:quantity::numeric RETURNING id`,
     {replacements:{tenantId,batchId:reservation.batch_id,locationId:reservation.location_id,quantity:reservation.quantity},type:QueryTypes.SELECT,transaction});
    if(!batch.length)throw Object.assign(new Error("BILL_BATCH_RESERVATION_MISMATCH"),{statusCode:409});
   }
   await releaseSerialUnitsInTransaction(tenantId,transaction,{variantId:reservation.variant_id,referenceType:"bill",referenceId:billId,
    idempotencyKey:`bill:${billId}:cancel:${reservation.id}:serial`,batchId:reservation.batch_id??null,quantity:reservation.quantity,actorUserId});
   await sequelize.query(`UPDATE inventory.stock_reservations SET status='released',updated_at=now()
    WHERE tenant_id=:tenantId AND id=:id`,{replacements:{tenantId,id:reservation.id},transaction});
   await sequelize.query(
    `INSERT INTO inventory.stock_movements(tenant_id,warehouse_id,location_id,variant_id,batch_id,movement_type,
     quantity_delta,on_hand_after,reserved_after,reference_type,reference_id,idempotency_key,notes,actor_user_id,request_fingerprint)
     VALUES(:tenantId,:warehouseId,:locationId,:variantId,:batchId,'release',0,:onHand,:reserved,'bill',:billId,
      :key,'Pending checkout cancelled',:actor,:fingerprint)`,
    {replacements:{tenantId,warehouseId:reservation.warehouse_id,locationId:reservation.location_id,
     variantId:reservation.variant_id,batchId:reservation.batch_id??null,onHand:balances[0].on_hand,reserved:balances[0].reserved,billId,
     key:`bill:${billId}:cancel:${reservation.id}`,actor:actorUserId,
     fingerprint:sha256(JSON.stringify({operation:"pos_bill_cancel_release",billId,reservationId:reservation.id,
       batchId:reservation.batch_id??null,quantity:reservation.quantity}))},transaction});
  }
  await sequelize.query(`UPDATE billing.tenders SET status='failed',updated_at=now()
   WHERE tenant_id=:tenantId AND bill_id=:billId AND status='pending'`,
   {replacements:{tenantId,billId},transaction});
  const result=await sequelize.query<any>(
   `UPDATE billing.bills SET status='cancelled',updated_at=now()
    WHERE tenant_id=:tenantId AND id=:billId AND status='pending_payment'
    RETURNING id,bill_number,status,total_minor`,
   {replacements:{tenantId,billId},type:QueryTypes.SELECT,transaction});
  return result[0];
 });
}


export async function listLateCaptureRecoveryObligations(tenantId:string,input:{limit?:number}={}){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT o.id,o.reconciliation_case_id AS "reconciliationCaseId",
  o.bill_id AS "billId",b.bill_number AS "billNumber",b.status AS "billStatus",o.tender_id AS "tenderId",
  t.status AS "tenderStatus",o.provider_code AS "providerCode",o.provider_event_id AS "providerEventId",
  o.provider_reference AS "providerReference",o.amount_minor::text AS "amountMinor",o.currency_code AS "currencyCode",
  o.status,o.created_at AS "createdAt",d.status AS "refundDispatchStatus",
  d.provider_reference AS "refundProviderReference",d.dispatch_attempts AS "refundDispatchAttempts",
  d.last_error_code AS "refundDispatchErrorCode",d.dispatched_at AS "refundDispatchedAt",d.confirmed_at AS "refundConfirmedAt"
  FROM billing.payment_capture_recovery_obligations o
  JOIN billing.bills b ON b.id=o.bill_id AND b.tenant_id=o.tenant_id
  JOIN billing.tenders t ON t.id=o.tender_id AND t.tenant_id=o.tenant_id
  LEFT JOIN billing.late_capture_refund_dispatches d ON d.obligation_id=o.id AND d.tenant_id=o.tenant_id
  WHERE o.tenant_id=:tenantId ORDER BY o.created_at DESC LIMIT :limit`,
  {replacements:{tenantId,limit:Math.max(1,Math.min(input.limit??100,200))},type:QueryTypes.SELECT,transaction:tx}));
}

export async function listPaymentReconciliationCases(tenantId:string,input:{status?:"open"|"resolved"|"rejected";limit?:number}={}){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT c.id,c.bill_id AS "billId",b.bill_number AS "billNumber",
  b.status AS "billStatus",b.store_id AS "storeId",c.tender_id AS "tenderId",t.status AS "tenderStatus",
  c.provider_code AS "providerCode",c.provider_event_id AS "providerEventId",c.provider_reference AS "providerReference",
  c.amount_minor::text AS "amountMinor",c.currency_code AS "currencyCode",c.reason,c.status,c.resolution_note AS "resolutionNote",
  c.resolution_reference AS "resolutionReference",c.created_at AS "createdAt",c.resolved_at AS "resolvedAt",
  ps.status AS "providerSnapshotStatus",ps.provider_reference AS "snapshotProviderReference",
  ps.provider_event_id AS "snapshotProviderEventId",ps.checked_at AS "providerCheckedAt",ps.attempt_count AS "providerAttemptCount",
  ps.last_error_code AS "providerLastErrorCode"
  FROM billing.payment_reconciliation_cases c
  JOIN billing.bills b ON b.id=c.bill_id AND b.tenant_id=c.tenant_id
  JOIN billing.tenders t ON t.id=c.tender_id AND t.tenant_id=c.tenant_id
  LEFT JOIN billing.payment_provider_status_checks ps ON ps.tenant_id=c.tenant_id AND ps.tender_id=c.tender_id
  WHERE c.tenant_id=:tenantId AND (:status::varchar IS NULL OR c.status=:status::varchar)
  ORDER BY c.created_at DESC LIMIT :limit`,
  {replacements:{tenantId,status:input.status??null,limit:Math.max(1,Math.min(input.limit??50,200))},type:QueryTypes.SELECT,transaction:tx}));
}
export async function resolvePaymentReconciliationCase(tenantId:string,actorId:string,caseId:string,input:{
 outcome:"resolved"|"rejected";note:string;reference?:string|null;
}){
 if(input.note.trim().length<5)throw Object.assign(new Error("RECONCILIATION_RESOLUTION_NOTE_REQUIRED"),{statusCode:400});
 return withTenantTransaction(tenantId,async tx=>{
  const cases=await sequelize.query<any>(`SELECT c.id,c.status AS "caseStatus",c.provider_code AS "caseProviderCode",
   c.provider_reference AS "caseProviderReference",c.provider_event_id AS "caseProviderEventId",c.amount_minor::text AS "caseAmountMinor",
   c.currency_code AS "caseCurrencyCode",t.status AS "tenderStatus",t.provider_code AS "tenderProviderCode",
   t.amount_minor::text AS "tenderAmountMinor",t.currency_code AS "tenderCurrencyCode",b.status AS "billStatus"
   FROM billing.payment_reconciliation_cases c
   JOIN billing.tenders t ON t.id=c.tender_id AND t.tenant_id=c.tenant_id
   JOIN billing.bills b ON b.id=c.bill_id AND b.tenant_id=c.tenant_id
   WHERE c.tenant_id=:tenantId AND c.id=:id FOR UPDATE OF c,t,b`,
   {replacements:{tenantId,id:caseId},type:QueryTypes.SELECT,transaction:tx});
  if(!cases.length)throw Object.assign(new Error("OPEN_PAYMENT_RECONCILIATION_CASE_NOT_FOUND"),{statusCode:404});
  const c=cases[0];
  const snapshots=await sequelize.query<any>(`SELECT provider_code AS "snapshotProviderCode",status AS "snapshotStatus",
   provider_reference AS "snapshotProviderReference",provider_event_id AS "snapshotProviderEventId",checked_at AS "snapshotCheckedAt",
   attempt_count AS "snapshotAttemptCount",last_error_code AS "snapshotLastErrorCode"
   FROM billing.payment_provider_status_checks WHERE tenant_id=:tenantId AND tender_id=(SELECT tender_id FROM billing.payment_reconciliation_cases WHERE tenant_id=:tenantId AND id=:id)
   FOR UPDATE`,{replacements:{tenantId,id:caseId},type:QueryTypes.SELECT,transaction:tx});
  const snapshot=snapshots[0]??{};
  const decision=evaluateProviderCaptureResolution({...c,...snapshot});
  if(!decision.allowed)throw Object.assign(new Error(`PAYMENT_RECONCILIATION_EVIDENCE_BLOCKED:${decision.reason}`),{statusCode:409});
  const rows=await sequelize.query<any>(`UPDATE billing.payment_reconciliation_cases SET status=:outcome,
   resolution_note=:note,resolution_reference=:reference,resolved_by=:actorId,resolved_at=now()
   WHERE tenant_id=:tenantId AND id=:id AND status='open'
   RETURNING id,status,resolution_note AS "resolutionNote",resolution_reference AS "resolutionReference",resolved_at AS "resolvedAt"`,
   {replacements:{tenantId,id:caseId,outcome:input.outcome,note:input.note.trim(),reference:input.reference??null,actorId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw Object.assign(new Error("OPEN_PAYMENT_RECONCILIATION_CASE_NOT_FOUND"),{statusCode:404});
  const evidence={billStatus:c.billStatus,tenderStatus:c.tenderStatus,providerCode:c.caseProviderCode,amountMinor:c.caseAmountMinor,currencyCode:c.caseCurrencyCode,
   providerSnapshotStatus:snapshot.snapshotStatus,providerReferenceMatched:snapshot.snapshotProviderReference===null||snapshot.snapshotProviderReference===c.caseProviderReference,
   providerEventMatched:snapshot.snapshotProviderEventId===null||snapshot.snapshotProviderEventId===c.caseProviderEventId,
   providerCheckedAt:snapshot.snapshotCheckedAt??null,providerAttemptCount:snapshot.snapshotAttemptCount??null};
  await sequelize.query(`INSERT INTO billing.payment_reconciliation_case_events
   (tenant_id,case_type,case_id,action,outcome,note,reference,actor_user_id,evidence_snapshot)
   VALUES(:tenantId,'provider_capture',:caseId,'operator_resolution',:outcome,:note,:reference,:actorId,:evidence::jsonb)`,
   {replacements:{tenantId,caseId,outcome:input.outcome,note:input.note.trim(),reference:input.reference??null,actorId,evidence:JSON.stringify(evidence)},transaction:tx});
  return rows[0];
 });
}


export async function listPendingPaymentRecoveryCases(tenantId:string,input:{status?:"open"|"resolved"|"rejected";limit?:number}={}){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT c.id,c.bill_id AS "billId",b.bill_number AS "billNumber",
  b.status AS "billStatus",b.store_id AS "storeId",b.currency_code AS "currencyCode",b.total_minor::text AS "totalMinor",
  c.paid_minor::text AS "paidMinor",c.balance_minor::text AS "balanceMinor",c.reason,c.status,
  c.resolution_note AS "resolutionNote",c.created_at AS "createdAt",c.resolved_at AS "resolvedAt"
  FROM billing.pending_payment_recovery_cases c JOIN billing.bills b ON b.id=c.bill_id AND b.tenant_id=c.tenant_id
  WHERE c.tenant_id=:tenantId AND (:status::varchar IS NULL OR c.status=:status::varchar)
  ORDER BY c.created_at DESC LIMIT :limit`,
  {replacements:{tenantId,status:input.status??null,limit:Math.max(1,Math.min(input.limit??50,200))},type:QueryTypes.SELECT,transaction:tx}));
}
export async function resolvePendingPaymentRecoveryCase(tenantId:string,actorId:string,caseId:string,input:{
 outcome:"resolved"|"rejected";note:string;
}){
 if(input.note.trim().length<5)throw Object.assign(new Error("RECOVERY_RESOLUTION_NOTE_REQUIRED"),{statusCode:400});
 return withTenantTransaction(tenantId,async tx=>{
  const cases=await sequelize.query<any>(`SELECT c.id,c.status AS "caseStatus",c.bill_id AS "billId",b.status AS "billStatus"
   FROM billing.pending_payment_recovery_cases c JOIN billing.bills b ON b.id=c.bill_id AND b.tenant_id=c.tenant_id
   WHERE c.tenant_id=:tenantId AND c.id=:id FOR UPDATE OF c,b`,
   {replacements:{tenantId,id:caseId},type:QueryTypes.SELECT,transaction:tx});
  if(!cases.length)throw Object.assign(new Error("OPEN_PENDING_PAYMENT_RECOVERY_CASE_NOT_FOUND"),{statusCode:404});
  const c=cases[0];
  const pendingTenders=await sequelize.query<any>(`SELECT id FROM billing.tenders
   WHERE tenant_id=:tenantId AND bill_id=:billId AND status='pending' FOR UPDATE`,
   {replacements:{tenantId,billId:c.billId},type:QueryTypes.SELECT,transaction:tx});
  const activeReservations=await sequelize.query<any>(`SELECT id FROM inventory.stock_reservations
   WHERE tenant_id=:tenantId AND reference_type='bill' AND reference_id=:billId AND status='active' FOR UPDATE`,
   {replacements:{tenantId,billId:c.billId},type:QueryTypes.SELECT,transaction:tx});
  const counts=[{pendingTenderCount:pendingTenders.length,activeReservationCount:activeReservations.length}];
  const decision=evaluatePartialRecoveryClosure({caseStatus:c.caseStatus,billStatus:c.billStatus,
   pendingTenderCount:counts[0].pendingTenderCount,activeReservationCount:counts[0].activeReservationCount});
  if(!decision.allowed)throw Object.assign(new Error(`PENDING_PAYMENT_RECOVERY_CLOSURE_BLOCKED:${decision.reason}`),{statusCode:409});
  const rows=await sequelize.query<any>(`UPDATE billing.pending_payment_recovery_cases SET status=:outcome,
   resolution_note=:note,resolved_by=:actorId,resolved_at=now()
   WHERE tenant_id=:tenantId AND id=:id AND status='open'
   RETURNING id,status,resolution_note AS "resolutionNote",resolved_at AS "resolvedAt"`,
   {replacements:{tenantId,id:caseId,outcome:input.outcome,note:input.note.trim(),actorId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw Object.assign(new Error("OPEN_PENDING_PAYMENT_RECOVERY_CASE_NOT_FOUND"),{statusCode:404});
  const evidence={billStatus:c.billStatus,pendingTenderCount:counts[0].pendingTenderCount,activeReservationCount:counts[0].activeReservationCount};
  await sequelize.query(`INSERT INTO billing.payment_reconciliation_case_events
   (tenant_id,case_type,case_id,action,outcome,note,actor_user_id,evidence_snapshot)
   VALUES(:tenantId,'partial_payment_recovery',:caseId,'operator_resolution',:outcome,:note,:actorId,:evidence::jsonb)`,
   {replacements:{tenantId,caseId,outcome:input.outcome,note:input.note.trim(),actorId,evidence:JSON.stringify(evidence)},transaction:tx});
  return rows[0];
 });
}

export async function listPaymentReconciliationCaseEvents(tenantId:string,input:{caseType?:"provider_capture"|"partial_payment_recovery";caseId?:string;limit?:number}={}){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT e.id,e.case_type AS "caseType",e.case_id AS "caseId",
  e.action,e.outcome,e.note,e.reference,e.evidence_snapshot AS "evidenceSnapshot",e.actor_user_id AS "actorUserId",e.created_at AS "createdAt"
  FROM billing.payment_reconciliation_case_events e WHERE e.tenant_id=:tenantId
   AND (:caseType::varchar IS NULL OR e.case_type=:caseType::varchar)
   AND (:caseId::uuid IS NULL OR e.case_id=:caseId::uuid)
  ORDER BY e.created_at DESC,e.id DESC LIMIT :limit`,
  {replacements:{tenantId,caseType:input.caseType??null,caseId:input.caseId??null,limit:Math.max(1,Math.min(input.limit??100,250))},type:QueryTypes.SELECT,transaction:tx}));
}


/**
 * Resume a partially paid POS bill after its stock reservation expired.
 * The action releases the entire expired reservation set and creates a fresh
 * reservation for every bill line in the same tenant transaction. The bill
 * remains pending_payment so remaining tenders can still be confirmed.
 */
export async function resumePendingPaymentRecoveryCase(tenantId:string,actorId:string,caseId:string,input:{
 note:string;
}){
 if(input.note.trim().length<5)throw Object.assign(new Error("RECOVERY_RESOLUTION_NOTE_REQUIRED"),{statusCode:400});
 return withTenantTransaction(tenantId,async tx=>{
  const cases=await sequelize.query<any>(`SELECT c.id,c.bill_id,c.status AS case_status,
    b.status AS bill_status,b.store_id,b.warehouse_id,b.stock_location_id,b.total_minor::text,
    b.paid_minor::text,b.balance_minor::text,b.currency_code
   FROM billing.pending_payment_recovery_cases c
   JOIN billing.bills b ON b.id=c.bill_id AND b.tenant_id=c.tenant_id
   WHERE c.tenant_id=:tenantId AND c.id=:caseId FOR UPDATE OF c,b`,
   {replacements:{tenantId,caseId},type:QueryTypes.SELECT,transaction:tx});
  const recovery=cases[0];
  if(!recovery)throw Object.assign(new Error("OPEN_PENDING_PAYMENT_RECOVERY_CASE_NOT_FOUND"),{statusCode:404});
  if(recovery.case_status!=="open")throw Object.assign(new Error("PENDING_PAYMENT_RECOVERY_CASE_NOT_OPEN"),{statusCode:409});

  const tenders=await sequelize.query<any>(`SELECT id,status,amount_minor::text
   FROM billing.tenders WHERE tenant_id=:tenantId AND bill_id=:billId FOR UPDATE`,
   {replacements:{tenantId,billId:recovery.bill_id},type:QueryTypes.SELECT,transaction:tx});
  const confirmed= tenders.filter((t:any)=>t.status==="confirmed").reduce((sum:bigint,t:any)=>sum+bi(t.amount_minor),0n);
  const exchangeCredits=await sequelize.query<any>(`SELECT COALESCE(sum(amount_minor),0)::text amount
   FROM billing.exchange_bill_credits WHERE tenant_id=:tenantId AND bill_id=:billId`,
   {replacements:{tenantId,billId:recovery.bill_id},type:QueryTypes.SELECT,transaction:tx});
  const openPaymentCases=await sequelize.query<any>(`SELECT id FROM billing.payment_reconciliation_cases
   WHERE tenant_id=:tenantId AND bill_id=:billId AND status='open' LIMIT 1`,
   {replacements:{tenantId,billId:recovery.bill_id},type:QueryTypes.SELECT,transaction:tx});

  const reservations=await sequelize.query<any>(`SELECT id,warehouse_id,location_id,variant_id,batch_id,quantity::text,expires_at,
    (expires_at IS NOT NULL AND expires_at<=now()) AS expired
   FROM inventory.stock_reservations WHERE tenant_id=:tenantId AND reference_type='bill'
    AND reference_id=:billId AND status='active' ORDER BY id FOR UPDATE`,
   {replacements:{tenantId,billId:recovery.bill_id},type:QueryTypes.SELECT,transaction:tx});
  try {
   assertPartialPaymentResumeEligibility({
    billStatus:recovery.bill_status,paidMinor:recovery.paid_minor,balanceMinor:recovery.balance_minor,
    confirmedTenderAndCreditMinor:(confirmed+bi(exchangeCredits[0].amount)).toString(),
    openPaymentReconciliation:openPaymentCases.length>0,activeReservationCount:reservations.length,
    allActiveReservationsExpired:reservations.length>0&&reservations.every((r:any)=>r.expired===true)
   });
  } catch(error) {
   throw Object.assign(error instanceof Error?error:new Error("PARTIAL_PAYMENT_RECOVERY_NOT_ELIGIBLE"),{statusCode:409});
  }

  for(const reservation of reservations){
   const balances=await sequelize.query<any>(`UPDATE inventory.stock_balances
    SET reserved=reserved-:quantity::numeric,version=version+1,updated_at=now()
    WHERE tenant_id=:tenantId AND warehouse_id=:warehouseId AND location_id=:locationId
     AND variant_id=:variantId AND reserved>=:quantity::numeric
    RETURNING on_hand::text,reserved::text`,
    {replacements:{tenantId,warehouseId:reservation.warehouse_id,locationId:reservation.location_id,
     variantId:reservation.variant_id,quantity:reservation.quantity},type:QueryTypes.SELECT,transaction:tx});
   if(!balances.length)throw Object.assign(new Error("BILL_RESERVATION_BALANCE_MISMATCH"),{statusCode:409});
   if(reservation.batch_id){
    const batch=await sequelize.query<any>(`UPDATE inventory.batch_stock_balances
     SET reserved=reserved-:quantity::numeric,updated_at=now()
     WHERE tenant_id=:tenantId AND batch_id=:batchId AND location_id=:locationId
      AND reserved>=:quantity::numeric RETURNING id`,
     {replacements:{tenantId,batchId:reservation.batch_id,locationId:reservation.location_id,
      quantity:reservation.quantity},type:QueryTypes.SELECT,transaction:tx});
    if(!batch.length)throw Object.assign(new Error("BILL_BATCH_RESERVATION_MISMATCH"),{statusCode:409});
   }
   await releaseSerialUnitsInTransaction(tenantId,tx,{variantId:reservation.variant_id,referenceType:"bill",
    referenceId:recovery.bill_id,idempotencyKey:`bill:${recovery.bill_id}:recovery:${caseId}:release:${reservation.id}:serial`,
    batchId:reservation.batch_id??null,quantity:reservation.quantity,actorUserId:actorId});
   await sequelize.query(`UPDATE inventory.stock_reservations SET status='released',updated_at=now()
    WHERE tenant_id=:tenantId AND id=:id AND status='active'`,
    {replacements:{tenantId,id:reservation.id},transaction:tx});
   await sequelize.query(`INSERT INTO inventory.stock_movements(tenant_id,warehouse_id,location_id,variant_id,batch_id,
    movement_type,quantity_delta,on_hand_after,reserved_after,reference_type,reference_id,idempotency_key,notes,
    actor_user_id,request_fingerprint)
    VALUES(:tenantId,:warehouseId,:locationId,:variantId,:batchId,'release',0,:onHand,:reserved,'bill',:billId,
     :key,'Expired partial-payment reservation released for recovery',:actor,:fingerprint)`,
    {replacements:{tenantId,warehouseId:reservation.warehouse_id,locationId:reservation.location_id,
     variantId:reservation.variant_id,batchId:reservation.batch_id??null,onHand:balances[0].on_hand,
     reserved:balances[0].reserved,billId:recovery.bill_id,key:`bill:${recovery.bill_id}:recovery:${caseId}:release:${reservation.id}`,
     actor:actorId,fingerprint:sha256(JSON.stringify({operation:"pos_partial_payment_recovery_release",
      billId:recovery.bill_id,caseId,reservationId:reservation.id,quantity:reservation.quantity}))},transaction:tx});
  }

  const lines=await sequelize.query<any>(`SELECT line_number,variant_id,quantity::text
   FROM billing.bill_lines WHERE tenant_id=:tenantId AND bill_id=:billId ORDER BY line_number`,
   {replacements:{tenantId,billId:recovery.bill_id},type:QueryTypes.SELECT,transaction:tx});
  if(!lines.length)throw Object.assign(new Error("BILL_LINES_NOT_FOUND"),{statusCode:409});
  await reserveBillStock(tenantId,tx,{id:recovery.bill_id,store_id:recovery.store_id,
   warehouse_id:recovery.warehouse_id,stock_location_id:recovery.stock_location_id},lines,actorId,
   `bill:${recovery.bill_id}:recovery:${caseId}`);

  const updated=await sequelize.query<any>(`UPDATE billing.pending_payment_recovery_cases
   SET status='resolved',resolution_note=:note,resolved_by=:actorId,resolved_at=now()
   WHERE tenant_id=:tenantId AND id=:caseId AND status='open'
   RETURNING id,bill_id AS "billId",status,resolution_note AS "resolutionNote",resolved_at AS "resolvedAt"`,
   {replacements:{tenantId,caseId,note:input.note.trim(),actorId},type:QueryTypes.SELECT,transaction:tx});
  if(!updated.length)throw Object.assign(new Error("PENDING_PAYMENT_RECOVERY_CASE_NOT_OPEN"),{statusCode:409});
  await sequelize.query(`INSERT INTO billing.payment_reconciliation_case_events
   (tenant_id,case_type,case_id,action,outcome,note,actor_user_id)
   VALUES(:tenantId,'partial_payment_recovery',:caseId,'resume_reservations','resolved',:note,:actorId)`,
   {replacements:{tenantId,caseId,note:input.note.trim(),actorId},transaction:tx});
  return {...updated[0],billStatus:"pending_payment",paidMinor:recovery.paid_minor,
   balanceMinor:recovery.balance_minor,reservationsRenewed:true};
 });
}
