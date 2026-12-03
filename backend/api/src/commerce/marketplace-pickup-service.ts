import {createHash} from "node:crypto";
import {QueryTypes} from "sequelize";
import {sequelize} from "../db/index.js";
import {withTenantTransaction} from "../tenancy/context.js";
import {confirmOrderPayment} from "./service.js";
const fail=(message:string,statusCode=409)=>Object.assign(new Error(message),{statusCode});
function withUserTransaction<T>(userId:string,work:(tx:any)=>Promise<T>){return sequelize.transaction(async tx=>{await sequelize.query("SELECT set_config('app.user_id',:userId,true)",{replacements:{userId},transaction:tx});return work(tx);});}
async function syncParent(leg:any){
 return withUserTransaction(leg.parentUserId,async tx=>{
  const parentRun=await sequelize.query<any>("SELECT status FROM marketplace.parent_order_pickup_runs WHERE id=:runId AND user_id=:userId FOR UPDATE",{replacements:{runId:leg.parentRunId,userId:leg.parentUserId},type:QueryTypes.SELECT,transaction:tx});
  if(!parentRun.length||parentRun[0].status==="cancelled")throw fail("MARKETPLACE_PICKUP_PLAN_CANCELLED",409);
  const before=await sequelize.query<any>("SELECT status,cod_status,cod_collected_minor::text AS cod_collected_minor,cod_reference FROM marketplace.parent_order_pickup_legs WHERE id=:parentLegId AND run_id=:parentRunId AND parent_order_id=:parentOrderId AND user_id=:parentUserId AND tenant_id=:tenantId AND store_id=:storeId FOR UPDATE",
   {replacements:{parentLegId:leg.parentLegId,parentRunId:leg.parentRunId,parentOrderId:leg.parentOrderId,parentUserId:leg.parentUserId,tenantId:leg.tenantId,storeId:leg.storeId},type:QueryTypes.SELECT,transaction:tx});
  if(!before.length)throw fail("MARKETPLACE_PICKUP_PARENT_LEG_NOT_FOUND",404);
  const changed=before[0].status!==leg.status||before[0].cod_status!==leg.codStatus||String(before[0].cod_collected_minor)!==String(leg.codCollectedMinor)||before[0].cod_reference!==leg.codReference;
  await sequelize.query("UPDATE marketplace.parent_order_pickup_legs SET status=:status,cod_status=:codStatus,cod_collected_minor=:codCollected,cod_reference=:codReference,ready_at=COALESCE(ready_at,:readyAt),collected_at=COALESCE(collected_at,:collectedAt),updated_at=now() WHERE id=:parentLegId AND run_id=:parentRunId AND parent_order_id=:parentOrderId AND user_id=:parentUserId AND tenant_id=:tenantId AND store_id=:storeId",
   {replacements:{status:leg.status,codStatus:leg.codStatus,codCollected:leg.codCollectedMinor,codReference:leg.codReference,readyAt:leg.readyAt,collectedAt:leg.collectedAt,parentLegId:leg.parentLegId,parentRunId:leg.parentRunId,parentOrderId:leg.parentOrderId,parentUserId:leg.parentUserId,tenantId:leg.tenantId,storeId:leg.storeId},transaction:tx});
  const counts=await sequelize.query<any>("SELECT COUNT(*)::int AS total,COUNT(*) FILTER(WHERE status='ready_for_pickup')::int AS ready,COUNT(*) FILTER(WHERE status='collected')::int AS collected,COUNT(*) FILTER(WHERE status='attention_required')::int AS attention FROM marketplace.parent_order_pickup_legs WHERE run_id=:runId AND user_id=:userId",
   {replacements:{runId:leg.parentRunId,userId:leg.parentUserId},type:QueryTypes.SELECT,transaction:tx});
  const c=counts[0],status=c.attention?"attention_required":c.collected===c.total?"completed":c.collected?"partially_collected":c.ready===c.total?"ready":c.ready?"partially_ready":"scheduled";
  await sequelize.query("UPDATE marketplace.parent_order_pickup_runs SET status=:status,updated_at=now() WHERE id=:runId AND user_id=:userId",
   {replacements:{status,runId:leg.parentRunId,userId:leg.parentUserId},transaction:tx});
  if(changed)await sequelize.query("INSERT INTO marketplace.parent_order_pickup_run_events(run_id,parent_order_id,user_id,event_type,metadata) VALUES(:runId,:parentOrderId,:userId,:eventType,CAST(:metadata AS jsonb))",
   {replacements:{runId:leg.parentRunId,parentOrderId:leg.parentOrderId,userId:leg.parentUserId,eventType:leg.status==="collected"?"pickup_leg_collected":"pickup_leg_ready",metadata:JSON.stringify({parentLegId:leg.parentLegId,tenantId:leg.tenantId,storeId:leg.storeId,codStatus:leg.codStatus,codCollectedMinor:leg.codCollectedMinor,codReference:leg.codReference})},transaction:tx});
  return {status};
 });
}
export async function listStoreMarketplacePickups(tenantId:string,storeId:string){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>("SELECT l.id,l.parent_order_id AS \"parentOrderId\",l.parent_run_id AS \"parentRunId\",l.parent_leg_id AS \"parentLegId\",l.child_order_id AS \"childOrderId\",o.order_number AS \"orderNumber\",l.store_name AS \"storeName\",l.slot_starts_at AS \"slotStartsAt\",l.slot_ends_at AS \"slotEndsAt\",l.status,l.cod_amount_minor::text AS \"codAmountMinor\",l.currency_code AS \"currencyCode\",l.cod_status AS \"codStatus\",l.cod_collected_minor::text AS \"codCollectedMinor\",l.cod_reference AS \"codReference\",l.ready_at AS \"readyAt\",l.collected_at AS \"collectedAt\" FROM commerce.marketplace_pickup_legs l JOIN commerce.orders o ON o.id=l.child_order_id AND o.tenant_id=l.tenant_id WHERE l.tenant_id=:tenantId AND l.store_id=:storeId AND l.slot_starts_at>=now()-interval '30 days' ORDER BY l.slot_starts_at,l.created_at",
  {replacements:{tenantId,storeId},type:QueryTypes.SELECT,transaction:tx}));
}
export async function markStoreMarketplacePickupReady(tenantId:string,storeId:string,legId:string,userId:string){
 const leg=await withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>("SELECT * FROM commerce.marketplace_pickup_legs WHERE tenant_id=:tenantId AND store_id=:storeId AND id=:legId FOR UPDATE",
   {replacements:{tenantId,storeId,legId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("MARKETPLACE_PICKUP_LEG_NOT_FOUND",404);const row=rows[0];
  if(row.status==="collected")return row;if(row.status==="scheduled"){
   await sequelize.query("UPDATE commerce.marketplace_pickup_legs SET status='ready_for_pickup',ready_at=now(),updated_at=now() WHERE tenant_id=:tenantId AND id=:legId",
    {replacements:{tenantId,legId},transaction:tx});
   await sequelize.query("INSERT INTO commerce.marketplace_pickup_leg_events(tenant_id,pickup_leg_id,event_type,actor_user_id,metadata) VALUES(:tenantId,:legId,'ready_for_pickup',:userId,'{}'::jsonb)",
    {replacements:{tenantId,legId,userId},transaction:tx});
   row.status="ready_for_pickup";row.ready_at=new Date();
  }else if(row.status!=="ready_for_pickup")throw fail("MARKETPLACE_PICKUP_LEG_INVALID_TRANSITION");
  return row;
 });
 await syncParent({...leg,parentUserId:leg.parent_user_id,parentRunId:leg.parent_run_id,parentLegId:leg.parent_leg_id,parentOrderId:leg.parent_order_id,tenantId,storeId,codStatus:leg.cod_status,codCollectedMinor:String(leg.cod_collected_minor),codReference:leg.cod_reference,readyAt:leg.ready_at,collectedAt:leg.collected_at});
 return {id:leg.id,status:leg.status,replayed:leg.status==="collected"};
}
export async function collectStoreMarketplacePickup(tenantId:string,storeId:string,legId:string,userId:string,input:{pickupCode:string;codCollectedMinor?:string;codReference?:string}){
 const rows=await withTenantTransaction(tenantId,tx=>sequelize.query<any>("SELECT * FROM commerce.marketplace_pickup_legs WHERE tenant_id=:tenantId AND store_id=:storeId AND id=:legId",
  {replacements:{tenantId,storeId,legId},type:QueryTypes.SELECT,transaction:tx}));
 if(!rows.length)throw fail("MARKETPLACE_PICKUP_LEG_NOT_FOUND",404);const current=rows[0];
 if(createHash("sha256").update(input.pickupCode.trim().toUpperCase()).digest("hex")!==current.pickup_code_hash)throw fail("MARKETPLACE_PICKUP_CODE_INVALID",403);
 if(current.status==="collected"){await syncParent({...current,parentUserId:current.parent_user_id,parentRunId:current.parent_run_id,parentLegId:current.parent_leg_id,parentOrderId:current.parent_order_id,tenantId,storeId,codStatus:current.cod_status,codCollectedMinor:String(current.cod_collected_minor),codReference:current.cod_reference,readyAt:current.ready_at,collectedAt:current.collected_at});return {id:legId,status:"collected",replayed:true};}
 if(current.status!=="ready_for_pickup")throw fail("MARKETPLACE_PICKUP_NOT_READY",409);
 const codAmount=BigInt(current.cod_amount_minor??0);let codReference:string|null=null;
 if(codAmount>0n){
  if(String(input.codCollectedMinor??"")!==codAmount.toString()||!input.codReference?.trim())throw fail("MARKETPLACE_PICKUP_COD_AMOUNT_OR_REFERENCE_REQUIRED",400);
  const payments=await withTenantTransaction(tenantId,tx=>sequelize.query<any>("SELECT id,provider_code AS \"providerCode\",amount_minor::text AS \"amountMinor\",currency_code AS \"currencyCode\",status,provider_reference AS \"providerReference\" FROM commerce.order_payments WHERE tenant_id=:tenantId AND order_id=:orderId ORDER BY created_at DESC LIMIT 1",
   {replacements:{tenantId,orderId:current.child_order_id},type:QueryTypes.SELECT,transaction:tx}));
  if(!payments.length||String(payments[0].amountMinor)!==codAmount.toString())throw fail("MARKETPLACE_PICKUP_COD_PAYMENT_NOT_FOUND_OR_AMOUNT_MISMATCH",409);
  const payloadHash=createHash("sha256").update(JSON.stringify({legId,parentRunId:current.parent_run_id,amount:codAmount.toString(),reference:input.codReference.trim()})).digest("hex");
  if(payments[0].status==="confirmed"&&payments[0].providerReference!==input.codReference.trim())throw fail("MARKETPLACE_PICKUP_COD_ALREADY_SETTLED",409);
  if(!["pending","confirmed"].includes(payments[0].status))throw fail("MARKETPLACE_PICKUP_COD_PAYMENT_NOT_PENDING",409);
  if(payments[0].status==="pending")await confirmOrderPayment(tenantId,{paymentId:payments[0].id,providerCode:payments[0].providerCode,providerEventId:"marketplace-pickup-cod:"+current.parent_leg_id,providerReference:input.codReference.trim(),amountMinor:codAmount.toString(),currencyCode:current.currency_code,payloadHash,success:true});
  codReference=input.codReference.trim();
 }
 const updated=await withTenantTransaction(tenantId,async tx=>{
  const result=await sequelize.query<any>("UPDATE commerce.marketplace_pickup_legs SET status='collected',cod_status=CASE WHEN cod_amount_minor>0 THEN 'collected' ELSE 'not_required' END,cod_collected_minor=CASE WHEN cod_amount_minor>0 THEN cod_amount_minor ELSE 0 END,cod_reference=:codReference,collected_at=now(),updated_at=now() WHERE tenant_id=:tenantId AND store_id=:storeId AND id=:legId AND status='ready_for_pickup' RETURNING *",
   {replacements:{tenantId,storeId,legId,codReference},type:QueryTypes.SELECT,transaction:tx});
  if(!result.length){
   const replay=await sequelize.query<any>("SELECT * FROM commerce.marketplace_pickup_legs WHERE tenant_id=:tenantId AND store_id=:storeId AND id=:legId AND status='collected'",
    {replacements:{tenantId,storeId,legId},type:QueryTypes.SELECT,transaction:tx});
   if(replay.length)return {...replay[0],replayed:true};
   throw fail("MARKETPLACE_PICKUP_LEG_STATE_CHANGED",409);
  }
  await sequelize.query("INSERT INTO commerce.marketplace_pickup_leg_events(tenant_id,pickup_leg_id,event_type,actor_user_id,metadata) VALUES(:tenantId,:legId,'collected',:userId,CAST(:metadata AS jsonb))",
   {replacements:{tenantId,legId,userId,metadata:JSON.stringify({codAmountMinor:codAmount.toString(),codReference})},transaction:tx});
  return {...result[0],replayed:false};
 });
 await syncParent({...updated,parentUserId:updated.parent_user_id,parentRunId:updated.parent_run_id,parentLegId:updated.parent_leg_id,parentOrderId:updated.parent_order_id,tenantId,storeId,codStatus:updated.cod_status,codCollectedMinor:String(updated.cod_collected_minor),codReference:updated.cod_reference,readyAt:updated.ready_at,collectedAt:updated.collected_at});
 return {id:legId,status:"collected",codStatus:updated.cod_status,codCollectedMinor:String(updated.cod_collected_minor),replayed:Boolean(updated.replayed)};
}
