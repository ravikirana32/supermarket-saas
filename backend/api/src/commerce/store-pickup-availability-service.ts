import {QueryTypes} from "sequelize";
import {sequelize} from "../db/index.js";
import {withTenantTransaction} from "../tenancy/context.js";
const fail=(message:string,statusCode=409)=>Object.assign(new Error(message),{statusCode});
function withUserTransaction<T>(userId:string,work:(tx:any)=>Promise<T>){return sequelize.transaction(async tx=>{await sequelize.query("SELECT set_config('app.user_id',:userId,true)",{replacements:{userId},transaction:tx});return work(tx);});}
function validateWindow(startsAt:string,endsAt:string,capacity:number){
 const start=new Date(startsAt).getTime(),end=new Date(endsAt).getTime();
 if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start||end-start<15*60000||end-start>120*60000)throw fail("STORE_PICKUP_WINDOW_DURATION_INVALID",400);
 if(start<Date.now()+15*60000||start>Date.now()+14*86400000)throw fail("STORE_PICKUP_WINDOW_OUTSIDE_PUBLISHING_HORIZON",400);
 if(!Number.isInteger(capacity)||capacity<1||capacity>50)throw fail("STORE_PICKUP_WINDOW_CAPACITY_INVALID",400);
}
export async function listStorePickupWindows(tenantId:string,storeId:string){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>("SELECT id,starts_at AS \"startsAt\",ends_at AS \"endsAt\",capacity,reserved_count AS \"reservedCount\",status,created_at AS \"createdAt\" FROM store.pickup_slot_windows WHERE tenant_id=:tenantId AND store_id=:storeId AND starts_at>=now()-interval '1 day' ORDER BY starts_at LIMIT 200",
  {replacements:{tenantId,storeId},type:QueryTypes.SELECT,transaction:tx}));
}
export async function createStorePickupWindow(tenantId:string,storeId:string,userId:string,input:{startsAt:string;endsAt:string;capacity:number}){
 validateWindow(input.startsAt,input.endsAt,input.capacity);
 return withTenantTransaction(tenantId,async tx=>{
  const overlap=await sequelize.query<any>("SELECT id FROM store.pickup_slot_windows WHERE tenant_id=:tenantId AND store_id=:storeId AND status='active' AND starts_at<:endsAt AND ends_at>:startsAt LIMIT 1",
   {replacements:{tenantId,storeId,startsAt:input.startsAt,endsAt:input.endsAt},type:QueryTypes.SELECT,transaction:tx});
  if(overlap.length)throw fail("STORE_PICKUP_WINDOW_OVERLAPS_EXISTING_WINDOW",409);
  const rows=await sequelize.query<any>("INSERT INTO store.pickup_slot_windows(tenant_id,store_id,starts_at,ends_at,capacity,created_by) VALUES(:tenantId,:storeId,:startsAt,:endsAt,:capacity,:userId) RETURNING id,starts_at AS \"startsAt\",ends_at AS \"endsAt\",capacity,reserved_count AS \"reservedCount\",status",
   {replacements:{tenantId,storeId,startsAt:input.startsAt,endsAt:input.endsAt,capacity:input.capacity,userId},type:QueryTypes.SELECT,transaction:tx});
  return rows[0];
 });
}
export async function cancelStorePickupWindow(tenantId:string,storeId:string,windowId:string){
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>("UPDATE store.pickup_slot_windows SET status='cancelled',updated_at=now() WHERE tenant_id=:tenantId AND store_id=:storeId AND id=:windowId AND status='active' AND reserved_count=0 RETURNING id,status",
   {replacements:{tenantId,storeId,windowId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("STORE_PICKUP_WINDOW_NOT_CANCELLABLE",409);return rows[0];
 });
}
export async function assertPickupSlotWindowAvailable(tenantId:string,storeId:string,startsAt:string,endsAt:string){
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>("SELECT id FROM store.pickup_slot_windows WHERE tenant_id=:tenantId AND store_id=:storeId AND starts_at=:startsAt AND ends_at=:endsAt AND status='active' AND starts_at>now() AND reserved_count<capacity FOR SHARE",
   {replacements:{tenantId,storeId,startsAt,endsAt},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("MARKETPLACE_PICKUP_SLOT_NOT_AVAILABLE",409);return rows[0].id;
 });
}
export async function getMarketplacePickupAvailability(userId:string,parentOrderId:string){
 const children=await withUserTransaction(userId,tx=>sequelize.query<any>("SELECT c.tenant_id AS \"tenantId\",c.store_id AS \"storeId\",c.order_id AS \"childOrderId\",c.store_name AS \"storeName\",c.sequence_number AS \"sequenceNumber\" FROM marketplace.parent_order_children c JOIN marketplace.parent_orders p ON p.id=c.parent_order_id AND p.user_id=c.user_id WHERE c.parent_order_id=:parentOrderId AND c.user_id=:userId AND p.fulfilment_method='pickup' ORDER BY c.sequence_number",
  {replacements:{parentOrderId,userId},type:QueryTypes.SELECT,transaction:tx}));
 if(children.length<2)throw fail("MARKETPLACE_PICKUP_REQUIRES_MULTIPLE_STORES",409);
 const stores=[];
 for(const child of children){
  const windows=await listStorePickupWindows(child.tenantId,child.storeId);
  stores.push({childOrderId:child.childOrderId,storeName:child.storeName,sequenceNumber:child.sequenceNumber,availableSlots:windows.filter((w:any)=>w.status==="active"&&new Date(w.startsAt).getTime()>Date.now()&&Number(w.reservedCount)<Number(w.capacity)).map((w:any)=>({windowId:w.id,slotStartsAt:w.startsAt,slotEndsAt:w.endsAt,capacity:w.capacity,remainingCapacity:Number(w.capacity)-Number(w.reservedCount)}))});
 }
 return {parentOrderId,stores};
}
