import {QueryTypes} from "sequelize";
import {createHash} from "node:crypto";
import {sequelize} from "../db/index.js";
import {withTenantTransaction} from "../tenancy/context.js";
const fail=(code:string,statusCode=409)=>Object.assign(new Error(code),{statusCode});
async function withUserTransaction<T>(userId:string,work:(tx:any)=>Promise<T>):Promise<T>{
 return sequelize.transaction(async tx=>{await sequelize.query("SELECT set_config('app.user_id',:userId,true)",{replacements:{userId},transaction:tx});return work(tx);});
}
function convertMinor(amount:string,rate:string){
 const [whole,fraction=""]=rate.split("."),numerator=BigInt(whole)*100000000n+BigInt((fraction+"00000000").slice(0,8));
 if(numerator<=0n)throw fail("MARKETPLACE_DISPUTE_FX_RATE_INVALID");
 return ((BigInt(amount)*numerator+50000000n)/100000000n).toString();
}
export async function syncMarketplaceParentDispute(userId:string,tenantId:string,orderId:string,disputeId:string,providerEventId:string,payloadHash:string){
 const disputes=await withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT id,order_id AS "orderId",store_id AS "storeId",provider_code AS "providerCode",
  provider_dispute_id AS "providerDisputeId",amount_minor::text AS "amountMinor",currency_code AS "currencyCode",status,evidence_due_at AS "evidenceDueAt"
  FROM commerce.order_disputes WHERE tenant_id=:tenantId AND id=:disputeId AND order_id=:orderId`,
  {replacements:{tenantId,disputeId,orderId},type:QueryTypes.SELECT,transaction:tx}));
 if(!disputes.length)throw fail("MARKETPLACE_CHILD_DISPUTE_NOT_FOUND",404);
 const d=disputes[0];
 const mapped=await withUserTransaction(userId,tx=>sequelize.query<any>(`SELECT c.id AS "parentChildId",c.parent_order_id AS "parentOrderId",
  c.tenant_id AS "tenantId",c.store_id AS "storeId",c.order_id AS "orderId",c.store_name AS "storeName",
  c.currency_code AS "localCurrencyCode",c.fx_rate::text AS "fxRate",p.currency_code AS "settlementCurrencyCode"
  FROM marketplace.parent_order_children c JOIN marketplace.parent_orders p ON p.id=c.parent_order_id AND p.user_id=c.user_id
  WHERE c.user_id=:userId AND c.tenant_id=:tenantId AND c.order_id=:orderId LIMIT 1`,
  {replacements:{userId,tenantId,orderId},type:QueryTypes.SELECT,transaction:tx}));
 if(!mapped.length)return {linked:false,replayed:false};
 const child=mapped[0],settlementAmount=convertMinor(d.amountMinor,String(child.fxRate));
 return withUserTransaction(userId,async tx=>{
  const priorEvent=await sequelize.query<any>(`SELECT dispute_id,payload_hash FROM marketplace.parent_order_dispute_events
   WHERE tenant_id=:tenantId AND provider_code=:providerCode AND provider_event_id=:eventId`,
   {replacements:{tenantId,providerCode:d.providerCode,eventId:providerEventId},type:QueryTypes.SELECT,transaction:tx});
  if(priorEvent.length){if(priorEvent[0].dispute_id===disputeId&&priorEvent[0].payload_hash===payloadHash)return {linked:true,parentOrderId:child.parentOrderId,replayed:true};throw fail("MARKETPLACE_PARENT_DISPUTE_EVENT_CONFLICT");}
  const existing=await sequelize.query<any>(`SELECT id,parent_order_id AS "parentOrderId",parent_child_id AS "parentChildId",
   amount_minor::text AS "amountMinor",currency_code AS "currencyCode",fx_rate::text AS "fxRate"
   FROM marketplace.parent_order_disputes WHERE tenant_id=:tenantId AND dispute_id=:disputeId FOR UPDATE`,
   {replacements:{tenantId,disputeId},type:QueryTypes.SELECT,transaction:tx});
  if(existing.length&&(existing[0].parentOrderId!==child.parentOrderId||existing[0].parentChildId!==child.parentChildId||
   String(existing[0].amountMinor)!==String(d.amountMinor)||String(existing[0].currencyCode).trim()!==String(d.currencyCode).trim()||
   String(existing[0].fxRate)!==String(child.fxRate)))throw fail("MARKETPLACE_PARENT_DISPUTE_IDENTITY_CONFLICT");
  let rowId:string;
  if(existing.length){rowId=existing[0].id;await sequelize.query(`UPDATE marketplace.parent_order_disputes SET status=:status,evidence_due_at=:due,
   settlement_amount_minor=:settlement,last_provider_event_id=:eventId,payload_hash=:payloadHash,updated_at=now() WHERE tenant_id=:tenantId AND id=:id`,
   {replacements:{tenantId,id:rowId,status:d.status,due:d.evidenceDueAt,settlement:settlementAmount,eventId:providerEventId,payloadHash},transaction:tx});}
  else{const inserted=await sequelize.query<any>(`INSERT INTO marketplace.parent_order_disputes
   (parent_order_id,parent_child_id,user_id,tenant_id,store_id,order_id,dispute_id,provider_code,provider_dispute_id,amount_minor,currency_code,
    settlement_amount_minor,settlement_currency_code,fx_rate,status,evidence_due_at,last_provider_event_id,payload_hash)
   VALUES(:parentId,:childId,:userId,:tenantId,:storeId,:orderId,:disputeId,:providerCode,:providerDisputeId,:amount,:currency,
    :settlement,:settlementCurrency,:rate,:status,:due,:eventId,:payloadHash) RETURNING id`,
   {replacements:{parentId:child.parentOrderId,childId:child.parentChildId,userId,tenantId,storeId:child.storeId,orderId,disputeId,
    providerCode:d.providerCode,providerDisputeId:d.providerDisputeId,amount:d.amountMinor,currency:d.currencyCode,settlement:settlementAmount,
    settlementCurrency:child.settlementCurrencyCode,rate:child.fxRate,status:d.status,due:d.evidenceDueAt,eventId:providerEventId,payloadHash},type:QueryTypes.SELECT,transaction:tx});rowId=inserted[0].id;}
  await sequelize.query(`INSERT INTO marketplace.parent_order_dispute_events
   (parent_dispute_id,parent_order_id,parent_child_id,user_id,tenant_id,dispute_id,provider_code,provider_event_id,status,payload_hash,metadata)
   VALUES(:parentDisputeId,:parentId,:childId,:userId,:tenantId,:disputeId,:providerCode,:eventId,:status,:payloadHash,CAST(:metadata AS jsonb))`,
   {replacements:{parentDisputeId:rowId,parentId:child.parentOrderId,childId:child.parentChildId,userId,tenantId,disputeId,providerCode:d.providerCode,
    eventId:providerEventId,status:d.status,payloadHash,metadata:JSON.stringify({amountMinor:d.amountMinor,currencyCode:d.currencyCode,
     settlementAmountMinor:settlementAmount,settlementCurrencyCode:child.settlementCurrencyCode,fxRate:child.fxRate,evidenceDueAt:d.evidenceDueAt})},transaction:tx});
  return {linked:true,parentOrderId:child.parentOrderId,parentDisputeId:rowId,replayed:false};
 });
}
export async function getMarketplaceParentDisputes(userId:string,parentOrderId:string){
 return withUserTransaction(userId,tx=>sequelize.query<any>(`SELECT d.id,d.parent_child_id AS "parentChildId",d.tenant_id AS "tenantId",d.store_id AS "storeId",
  d.order_id AS "orderId",d.provider_code AS "providerCode",d.provider_dispute_id AS "providerDisputeId",d.amount_minor::text AS "amountMinor",
  d.currency_code AS "currencyCode",d.settlement_amount_minor::text AS "settlementAmountMinor",d.settlement_currency_code AS "settlementCurrencyCode",
  d.fx_rate::text AS "fxRate",d.status,d.evidence_due_at AS "evidenceDueAt",c.store_name AS "storeName",d.created_at AS "createdAt",d.updated_at AS "updatedAt"
  FROM marketplace.parent_order_disputes d JOIN marketplace.parent_order_children c
   ON c.id=d.parent_child_id AND c.parent_order_id=d.parent_order_id AND c.user_id=d.user_id
  WHERE d.user_id=:userId AND d.parent_order_id=:parentOrderId ORDER BY d.created_at,d.id`,
  {replacements:{userId,parentOrderId},type:QueryTypes.SELECT,transaction:tx}));
}
