import {randomUUID} from "node:crypto";
import {QueryTypes} from "sequelize";
import {sequelize} from "../db/index.js";
import {withTenantTransaction} from "../tenancy/context.js";
import {getCart,checkoutCart,cancelOrder,getCustomerOrder} from "../commerce/service.js";

const fail=(message:string,statusCode=409)=>Object.assign(new Error(message),{statusCode});
type Address={recipientName:string;phone:string;line1:string;line2?:string|null;locality?:string|null;city:string;district?:string|null;stateCode:string;postalCode:string;countryCode?:string;latitude?:number|null;longitude?:number|null};
type CartInput={tenantSlug:string;cartId:string;customerNote?:string|null;deliverySlotId?:string|null};
type Profile={displayName:string;email?:string|null;phone?:string|null};

async function withUserTransaction<T>(userId:string,work:(tx:any)=>Promise<T>):Promise<T>{
 return sequelize.transaction(async tx=>{
  await sequelize.query("SELECT set_config('app.user_id', :userId, true)",{replacements:{userId},transaction:tx});
  return work(tx);
 });
}
async function resolveMarketplaceCart(userId:string,input:CartInput){
 const tenants=await sequelize.query<any>(`SELECT id,slug FROM tenant.tenants
  WHERE slug=:slug AND status='active'`,
  {replacements:{slug:input.tenantSlug},type:QueryTypes.SELECT});
 if(!tenants.length)throw fail("MARKETPLACE_TENANT_NOT_FOUND",404);
 const tenantId=tenants[0].id;
 const memberships=await withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT status
  FROM tenant.tenant_memberships WHERE tenant_id=:tenantId AND user_id=:userId AND status='active'`,
  {replacements:{tenantId,userId},type:QueryTypes.SELECT,transaction:tx}));
 if(!memberships.length)throw fail("MARKETPLACE_TENANT_ACCESS_DENIED",403);
 const cart=await getCart(tenantId,userId,input.cartId);
 if(cart.status!=="active"||!cart.lines?.length)throw fail("MARKETPLACE_CART_NOT_ACTIVE_OR_EMPTY");
 const stores=await withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT s.id,s.name,s.code,s.currency_code,
  sf.status AS storefront_status,COALESCE(dp.show_in_marketplace,true) AS show_in_marketplace,
  COALESCE(dp.accepting_orders,true) AS accepting_orders
  FROM store.stores s JOIN commerce.storefronts sf ON sf.store_id=s.id AND sf.tenant_id=s.tenant_id
  LEFT JOIN commerce.store_discovery_profiles dp ON dp.store_id=s.id AND dp.tenant_id=s.tenant_id
  WHERE s.tenant_id=:tenantId AND s.id=:storeId AND s.status='active'`,
  {replacements:{tenantId,storeId:cart.storeId},type:QueryTypes.SELECT,transaction:tx}));
 if(!stores.length||stores[0].storefront_status!=="published"||!stores[0].show_in_marketplace)throw fail("MARKETPLACE_STORE_NOT_AVAILABLE",404);
 if(!stores[0].accepting_orders)throw fail("STORE_NOT_ACCEPTING_ORDERS");
 return {tenantId,tenantSlug:tenants[0].slug,cart,store:stores[0],customerNote:input.customerNote??null};
}

async function parentChildren(userId:string,parentOrderId:string){
 return withUserTransaction(userId,tx=>sequelize.query<any>(`SELECT id,tenant_id,order_id,store_id,tenant_slug,store_name,
  amount_minor,currency_code,sequence_number
  FROM marketplace.parent_order_children WHERE parent_order_id=:parentOrderId AND user_id=:userId
  ORDER BY sequence_number`,
  {replacements:{parentOrderId,userId},type:QueryTypes.SELECT,transaction:tx}));
}
async function hydrateChildren(userId:string,children:any[],withDetails=false){
 const result=[];
 for(const child of children){
  const rows=await withTenantTransaction(child.tenant_id,tx=>sequelize.query<any>(`SELECT id,order_number,status,
   payment_status,payment_method,fulfilment_method,total_minor,currency_code,placed_at
   FROM commerce.orders WHERE tenant_id=:tenantId AND id=:orderId
    AND customer_id=(SELECT id FROM commerce.customers WHERE tenant_id=:tenantId AND user_id=:userId)`,
   {replacements:{tenantId:child.tenant_id,orderId:child.order_id,userId},type:QueryTypes.SELECT,transaction:tx}));
  if(!rows.length)continue;
  const item={parentChildId:child.id,tenantSlug:child.tenant_slug,storeId:child.store_id,storeName:child.store_name,
   amountMinor:child.amount_minor,currencyCode:child.currency_code,sequenceNumber:child.sequence_number,order:rows[0]};
  if(withDetails){
   (item as any).details=await getCustomerOrder(child.tenant_id,userId,child.order_id);
   (item as any).delivery=(item as any).details.delivery??null;
  }
  result.push(item);
 }
 return result;
}

export async function createMarketplaceOrder(userId:string,input:{
 carts:CartInput[];idempotencyKey:string;address:Address;profile:Profile;
}){
 if(!/^[A-Za-z0-9._:-]{12,120}$/.test(input.idempotencyKey))throw fail("INVALID_IDEMPOTENCY_KEY",400);
 if(input.carts.length<2||input.carts.length>10)throw fail("MARKETPLACE_REQUIRES_TWO_TO_TEN_STORE_CARTS",400);
 const resolved=[];
 for(const cartInput of input.carts)resolved.push(await resolveMarketplaceCart(userId,cartInput));
 const uniqueStores=new Set(resolved.map(x=>`${x.tenantId}:${x.store.id}`));
 if(uniqueStores.size!==resolved.length)throw fail("DUPLICATE_STORE_CART",400);
 const currencies=new Set(resolved.map(x=>String(x.store.currency_code).trim()));
 if(currencies.size!==1)throw fail("MARKETPLACE_MIXED_CURRENCY_NOT_SUPPORTED",409);
 for(const item of resolved){
  if(!item.store.accepting_orders)throw fail("STORE_NOT_ACCEPTING_ORDERS");
 }
 const currency=[...currencies][0];
 const parent=await withUserTransaction(userId,async tx=>{
  await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:key,0))",
   {replacements:{key:`marketplace:${userId}:${input.idempotencyKey}`},transaction:tx});
  const existing=await sequelize.query<any>(`SELECT id,order_number,status,total_minor,currency_code,child_count
   FROM marketplace.parent_orders WHERE user_id=:userId AND idempotency_key=:key FOR UPDATE`,
   {replacements:{userId,key:input.idempotencyKey},type:QueryTypes.SELECT,transaction:tx});
  if(existing.length)return {existing:true,...existing[0]};
  const number=`MKT-${new Date().toISOString().replace(/\D/g,"").slice(0,14)}-${randomUUID().slice(0,8).toUpperCase()}`;
  const rows=await sequelize.query<any>(`INSERT INTO marketplace.parent_orders
   (user_id,order_number,status,payment_method,fulfilment_method,currency_code,idempotency_key)
   VALUES(:userId,:number,'preparing','cash_on_delivery','delivery',:currency,:key)
   RETURNING id,order_number,status,total_minor,currency_code,child_count`,
   {replacements:{userId,number,currency,key:input.idempotencyKey},type:QueryTypes.SELECT,transaction:tx});
  await sequelize.query(`INSERT INTO marketplace.parent_order_events(parent_order_id,user_id,event_type,metadata)
   VALUES(:id,:userId,'marketplace_order_preparing',CAST(:metadata AS jsonb))`,
   {replacements:{id:rows[0].id,userId,metadata:JSON.stringify({storeCount:resolved.length})},transaction:tx});
  return {existing:false,...rows[0]};
 });
 if(parent.existing){
  if(parent.status==="preparing")throw fail("MARKETPLACE_ORDER_IN_PROGRESS",409);
  if(parent.status==="failed")throw fail("MARKETPLACE_ORDER_PREVIOUS_ATTEMPT_FAILED",409);
  const children=await parentChildren(userId,parent.id);
  return {replayed:true,parentOrder:parent,children:await hydrateChildren(userId,children)};
 }
 const created:Array<{tenantId:string;orderId:string}>=[];
 let compensationFailed=false;
 try{
  for(let index=0;index<resolved.length;index++){
   const item=resolved[index];
   const result=await checkoutCart(item.tenantId,userId,{
    cartId:item.cart.id,idempotencyKey:`mkt-${parent.id}-${index+1}`,
    paymentMethod:"cash_on_delivery",fulfilmentMethod:"delivery",address:input.address,
    customerNote:item.customerNote,channel:"marketplace",deliverySlotId:item.deliverySlotId??null,profile:input.profile
   });
   const order=result.order;
   if(!order?.id)throw fail("MARKETPLACE_CHILD_ORDER_NOT_CREATED",500);
   created.push({tenantId:item.tenantId,orderId:order.id});
   await withUserTransaction(userId,tx=>sequelize.query(`INSERT INTO marketplace.parent_order_children
    (parent_order_id,user_id,tenant_id,store_id,order_id,tenant_slug,store_name,amount_minor,currency_code,sequence_number)
    VALUES(:parentId,:userId,:tenantId,:storeId,:orderId,:tenantSlug,:storeName,:amount,:currency,:sequence)`,
    {replacements:{parentId:parent.id,userId,tenantId:item.tenantId,storeId:item.store.id,orderId:order.id,
     tenantSlug:item.tenantSlug,storeName:item.store.name,amount:order.total_minor,currency,sequence:index+1},transaction:tx}));
  }
  const total=created.length?await withUserTransaction(userId,async tx=>{
   const rows=await sequelize.query<any>(`SELECT COALESCE(sum(amount_minor),0)::text AS total,count(*)::int AS count
    FROM marketplace.parent_order_children WHERE parent_order_id=:parentId AND user_id=:userId`,
    {replacements:{parentId:parent.id,userId},type:QueryTypes.SELECT,transaction:tx});
   await sequelize.query(`UPDATE marketplace.parent_orders SET status='placed',total_minor=:total,child_count=:count,
    placed_at=now(),updated_at=now() WHERE id=:parentId AND user_id=:userId`,
    {replacements:{parentId:parent.id,userId,total:rows[0].total,count:rows[0].count},transaction:tx});
   await sequelize.query(`INSERT INTO marketplace.parent_order_events(parent_order_id,user_id,event_type,metadata)
    VALUES(:parentId,:userId,'marketplace_order_placed',CAST(:metadata AS jsonb))`,
    {replacements:{parentId:parent.id,userId,metadata:JSON.stringify({childCount:rows[0].count,totalMinor:rows[0].total})},transaction:tx});
   return rows[0];
  }):{total:"0",count:0};
  const children=await parentChildren(userId,parent.id);
  return {replayed:false,parentOrder:{...parent,status:"placed",total_minor:total.total,child_count:total.count},children:await hydrateChildren(userId,children)};
 }catch(error:any){
  for(const child of created.reverse()){
   try{await cancelOrder(child.tenantId,userId,child.orderId)}catch{compensationFailed=true;}
  }
  const failure=String(error?.message??"MARKETPLACE_CHILD_ORDER_FAILED").slice(0,80).replace(/[^A-Za-z0-9_.:-]/g,"_");
  await withUserTransaction(userId,async tx=>{
   await sequelize.query(`UPDATE marketplace.parent_orders SET status='failed',failure_code=:failure,compensation_required=:compensationFailed,updated_at=now()
    WHERE id=:parentId AND user_id=:userId`,
    {replacements:{failure,compensationFailed,parentId:parent.id,userId},transaction:tx});
   await sequelize.query(`INSERT INTO marketplace.parent_order_events(parent_order_id,user_id,event_type,metadata)
    VALUES(:parentId,:userId,'marketplace_order_failed',CAST(:metadata AS jsonb))`,
    {replacements:{parentId:parent.id,userId,metadata:JSON.stringify({failureCode:failure,compensationAttempted:created.length,compensationFailed})},transaction:tx});
  });
  throw error;
 }
}

function summarizeChildren(children:any[]){
 const statuses=children.map(x=>String(x.order?.status??""));
 if(!statuses.length)return "not_started";
 if(statuses.every(x=>x==="completed"))return "completed";
 if(statuses.every(x=>x==="cancelled"))return "cancelled";
 if(statuses.some(x=>x==="cancelled"))return "partially_cancelled";
 if(statuses.some(x=>["processing","ready_for_pickup","out_for_delivery"].includes(x)))return "in_progress";
 if(statuses.every(x=>x==="confirmed"))return "confirmed";
 return "placed";
}
export async function listMarketplaceOrders(userId:string){
 const parents=await withUserTransaction(userId,tx=>sequelize.query<any>(`SELECT id,order_number AS "orderNumber",status,
  total_minor AS "totalMinor",currency_code AS "currencyCode",child_count AS "childCount",placed_at AS "placedAt",
  created_at AS "createdAt",compensation_required AS "compensationRequired"
  FROM marketplace.parent_orders WHERE user_id=:userId
  ORDER BY created_at DESC LIMIT 100`,{replacements:{userId},type:QueryTypes.SELECT,transaction:tx}));
 const result=[];
 for(const parent of parents){
  const children=await parentChildren(userId,parent.id);
  const hydrated=await hydrateChildren(userId,children);
  result.push({...parent,fulfilmentStatus:summarizeChildren(hydrated),children:hydrated});
 }
 return result;
}
export async function getMarketplaceOrder(userId:string,parentOrderId:string){
 const parents=await withUserTransaction(userId,tx=>sequelize.query<any>(`SELECT id,order_number AS "orderNumber",status,
  total_minor AS "totalMinor",currency_code AS "currencyCode",child_count AS "childCount",placed_at AS "placedAt",
  created_at AS "createdAt",compensation_required AS "compensationRequired"
  FROM marketplace.parent_orders WHERE id=:parentOrderId AND user_id=:userId`,
  {replacements:{parentOrderId,userId},type:QueryTypes.SELECT,transaction:tx}));
 if(!parents.length)throw fail("MARKETPLACE_ORDER_NOT_FOUND",404);
 const children=await parentChildren(userId,parentOrderId);
 const events=await withUserTransaction(userId,tx=>sequelize.query<any>(`SELECT event_type,metadata,occurred_at AS "occurredAt"
  FROM marketplace.parent_order_events WHERE parent_order_id=:parentOrderId AND user_id=:userId ORDER BY occurred_at`,
  {replacements:{parentOrderId,userId},type:QueryTypes.SELECT,transaction:tx}));
 const hydrated=await hydrateChildren(userId,children,true);
 const deliveryStates=hydrated.map((x:any)=>x.delivery?.status).filter(Boolean);
 const deliveryStatus=!deliveryStates.length?"not_configured":
  deliveryStates.every((x:string)=>x==="delivered")?"delivered":
  deliveryStates.some((x:string)=>["in_transit","picked_up"].includes(x))?"in_transit":
  deliveryStates.some((x:string)=>["failed","returned","cancelled"].includes(x))?"attention_required":"preparing";
 return {...parents[0],fulfilmentStatus:summarizeChildren(hydrated),deliveryStatus,children:hydrated,events};
}
