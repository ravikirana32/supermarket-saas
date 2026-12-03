import {randomUUID} from "node:crypto";
import {QueryTypes} from "sequelize";
import {sequelize} from "../db/index.js";
import {withTenantTransaction} from "../tenancy/context.js";
import {getCart,getOrCreateCart,addCartLine,updateCartLine,checkoutCart,cancelOrder,getCustomerOrder} from "../commerce/service.js";
import {createOrderCancellationRequest} from "../commerce/cancellation-service.js";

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

export async function createMarketplaceCart(userId:string,tenantSlug:string,storeId:string,profile:Profile){
 const tenants=await sequelize.query<any>("SELECT id FROM tenant.tenants WHERE slug=:slug AND status=:status LIMIT 1",{replacements:{slug:tenantSlug,status:"active"},type:QueryTypes.SELECT});
 if(!tenants.length)throw fail("MARKETPLACE_TENANT_NOT_FOUND",404);
 const cart=await getOrCreateCart(tenants[0].id,userId,{storeId,profile});
 return {tenantSlug,storeId,cartId:cart.id,status:cart.status,currencyCode:cart.currencyCode};
}
export async function addMarketplaceCartLine(userId:string,tenantSlug:string,cartId:string,variantId:string,quantity:string){
 const tenants=await sequelize.query<any>("SELECT id FROM tenant.tenants WHERE slug=:slug AND status=:status LIMIT 1",{replacements:{slug:tenantSlug,status:"active"},type:QueryTypes.SELECT});
 if(!tenants.length)throw fail("MARKETPLACE_TENANT_NOT_FOUND",404);
 return addCartLine(tenants[0].id,userId,{cartId,variantId,quantity});
}
export async function removeMarketplaceCartLine(userId:string,tenantSlug:string,cartId:string,lineId:string){
 const tenants=await sequelize.query<any>("SELECT id FROM tenant.tenants WHERE slug=:slug AND status=:status LIMIT 1",{replacements:{slug:tenantSlug,status:"active"},type:QueryTypes.SELECT});
 if(!tenants.length)throw fail("MARKETPLACE_TENANT_NOT_FOUND",404);
 return updateCartLine(tenants[0].id,userId,{cartId,lineId,quantity:null});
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
 carts:CartInput[];idempotencyKey:string;address?:Address|null;profile:Profile;paymentMethod?:"cash_on_delivery"|"online";providerCode?:string|null;fulfilmentMethod?:"delivery"|"pickup";settlementCurrencyCode?:string;
}){
 if(!/^[A-Za-z0-9._:-]{12,120}$/.test(input.idempotencyKey))throw fail("INVALID_IDEMPOTENCY_KEY",400);
 if(input.carts.length<2||input.carts.length>10)throw fail("MARKETPLACE_REQUIRES_TWO_TO_TEN_STORE_CARTS",400);
 const resolved=[];
 for(const cartInput of input.carts)resolved.push(await resolveMarketplaceCart(userId,cartInput));
 const uniqueStores=new Set(resolved.map(x=>`${x.tenantId}:${x.store.id}`));
 if(uniqueStores.size!==resolved.length)throw fail("DUPLICATE_STORE_CART",400);
 const currencies=new Set(resolved.map(x=>String(x.store.currency_code).trim()));
 for(const item of resolved){
  if(!item.store.accepting_orders)throw fail("STORE_NOT_ACCEPTING_ORDERS");
 }
 const paymentMethod=input.paymentMethod??"cash_on_delivery",fulfilmentMethod=input.fulfilmentMethod??"delivery";
 if(paymentMethod==="cash_on_delivery"&&fulfilmentMethod==="pickup")throw fail("CASH_ON_DELIVERY_REQUIRES_DELIVERY",400);
 if(paymentMethod==="online"&&input.providerCode?.trim()&&input.providerCode.trim().toLowerCase()!=="razorpay")throw fail("MARKETPLACE_PAYMENT_PROVIDER_MUST_BE_RAZORPAY",400);
 if(fulfilmentMethod==="delivery"&&!input.address)throw fail("MARKETPLACE_DELIVERY_ADDRESS_REQUIRED",400);
 const currency=(input.settlementCurrencyCode??[...currencies][0]).toUpperCase();
 let fxRates:any={};try{fxRates=JSON.parse(process.env.MARKETPLACE_FX_RATES_JSON??"{}");}catch{throw fail("MARKETPLACE_FX_CONFIGURATION_INVALID",503);}
 const fx=(source:string)=>{if(source===currency)return 1;const rate=Number(fxRates[source+":"+currency]);if(!Number.isFinite(rate)||rate<=0)throw fail("MARKETPLACE_FX_RATE_NOT_CONFIGURED",409);return rate;};
 const convert=(minor:string,rate:number)=>((BigInt(minor)*BigInt(Math.round(rate*100000000))+50000000n)/100000000n).toString();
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
   VALUES(:userId,:number,'preparing',:paymentMethod,:fulfilmentMethod,:currency,:key)
   RETURNING id,order_number,status,total_minor,currency_code,child_count`,
   {replacements:{userId,number,currency,paymentMethod,fulfilmentMethod,key:input.idempotencyKey},type:QueryTypes.SELECT,transaction:tx});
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
    // Marketplace online orders are collected once at the parent. Create the child
    // fulfilment order without opening a second provider checkout session.
    paymentMethod,providerCode:null,marketplaceParentPayment:paymentMethod==="online",
    fulfilmentMethod,address:input.address??null,
    customerNote:item.customerNote,channel:"marketplace",deliverySlotId:item.deliverySlotId??null,profile:input.profile
   });
   const order=result.order;
   if(!order?.id)throw fail("MARKETPLACE_CHILD_ORDER_NOT_CREATED",500);
   created.push({tenantId:item.tenantId,orderId:order.id});
   await withUserTransaction(userId,tx=>sequelize.query(`INSERT INTO marketplace.parent_order_children
    (parent_order_id,user_id,tenant_id,store_id,order_id,tenant_slug,store_name,amount_minor,currency_code,sequence_number,settlement_amount_minor,fx_rate,fx_source)
    VALUES(:parentId,:userId,:tenantId,:storeId,:orderId,:tenantSlug,:storeName,:amount,:localCurrency,:sequence,:settlementAmount,:fxRate,:fxSource)`,
    {replacements:{parentId:parent.id,userId,tenantId:item.tenantId,storeId:item.store.id,orderId:order.id,
     tenantSlug:item.tenantSlug,storeName:item.store.name,amount:order.total_minor,localCurrency:String(item.store.currency_code).trim(),sequence:index+1,settlementAmount:convert(String(order.total_minor),fx(String(item.store.currency_code).trim())),fxRate:fx(String(item.store.currency_code).trim()).toFixed(8),fxSource:"MARKETPLACE_FX_RATES_JSON"},transaction:tx}));
  }
  const total=created.length?await withUserTransaction(userId,async tx=>{
   const rows=await sequelize.query<any>(`SELECT COALESCE(sum(settlement_amount_minor),0)::text AS total,count(*)::int AS count
    FROM marketplace.parent_order_children WHERE parent_order_id=:parentId AND user_id=:userId`,
    {replacements:{parentId:parent.id,userId},type:QueryTypes.SELECT,transaction:tx});
   await sequelize.query(`UPDATE marketplace.parent_orders SET status=:parentStatus,total_minor=:total,child_count=:count,
    placed_at=now(),updated_at=now() WHERE id=:parentId AND user_id=:userId`,
    {replacements:{parentId:parent.id,userId,total:rows[0].total,count:rows[0].count,parentStatus:paymentMethod==="online"?"payment_pending":"placed"},transaction:tx});
   await sequelize.query(`INSERT INTO marketplace.parent_order_events(parent_order_id,user_id,event_type,metadata)
    VALUES(:parentId,:userId,:eventType,CAST(:metadata AS jsonb))`,
    {replacements:{parentId:parent.id,userId,eventType:paymentMethod==="online"?"marketplace_payment_pending":"marketplace_order_placed",metadata:JSON.stringify({childCount:rows[0].count,totalMinor:rows[0].total,currencyCode:currency})},transaction:tx});
   return rows[0];
  }):{total:"0",count:0};
  const children=await parentChildren(userId,parent.id);
  return {replayed:false,parentOrder:{...parent,status:paymentMethod==="online"?"payment_pending":"placed",total_minor:total.total,currency_code:currency,child_count:total.count},children:await hydrateChildren(userId,children)};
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
 const parents=await withUserTransaction(userId,tx=>sequelize.query<any>(`SELECT id,order_number AS "orderNumber",status,payment_method AS "paymentMethod",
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
 const parents=await withUserTransaction(userId,tx=>sequelize.query<any>(`SELECT id,order_number AS "orderNumber",status,payment_method AS "paymentMethod",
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
 const refundCases=await withUserTransaction(userId,tx=>sequelize.query<any>('SELECT id,status,reason,created_at AS "createdAt",updated_at AS "updatedAt" FROM marketplace.parent_order_refund_cases WHERE parent_order_id=:parentOrderId AND user_id=:userId ORDER BY created_at DESC',{replacements:{parentOrderId,userId},type:QueryTypes.SELECT,transaction:tx}));
 const refundRequests=await withUserTransaction(userId,tx=>sequelize.query<any>('SELECT r.id,r.refund_case_id AS "refundCaseId",r.parent_child_id AS "parentChildId",r.status,r.order_id AS "orderId",r.cancellation_request_id AS "cancellationRequestId",c.store_name AS "storeName" FROM marketplace.parent_order_refund_children r JOIN marketplace.parent_order_children c ON c.id=r.parent_child_id AND c.parent_order_id=r.parent_order_id AND c.user_id=r.user_id WHERE r.parent_order_id=:parentOrderId AND r.user_id=:userId ORDER BY r.created_at,r.id',{replacements:{parentOrderId,userId},type:QueryTypes.SELECT,transaction:tx}));
 const refunds=await withUserTransaction(userId,tx=>sequelize.query<any>('SELECT id,refund_case_id AS "refundCaseId",status,amount_minor::text AS "amountMinor",created_at AS "createdAt" FROM marketplace.parent_payment_refunds WHERE parent_order_id=:parentOrderId AND user_id=:userId ORDER BY created_at DESC',{replacements:{parentOrderId,userId},type:QueryTypes.SELECT,transaction:tx}));
 const deliveryStates=hydrated.map((x:any)=>x.delivery?.status).filter(Boolean);
 const deliveryStatus=!deliveryStates.length?"not_configured":
  deliveryStates.every((x:string)=>x==="delivered")?"delivered":
  deliveryStates.some((x:string)=>["in_transit","picked_up"].includes(x))?"in_transit":
  deliveryStates.some((x:string)=>["failed","returned","cancelled"].includes(x))?"attention_required":"preparing";
 const pay=hydrated.map((x:any)=>String(x.order?.payment_status??"unpaid"));const paymentStatus=pay.length&&pay.every((x:string)=>x==="paid")?"paid":pay.some((x:string)=>x==="paid")?"partially_paid":pay.some((x:string)=>x==="pending")?"pending":"unpaid";if(parents[0].paymentMethod==="online"){const parentStatus=paymentStatus==="paid"?"paid":paymentStatus==="partially_paid"?"partially_paid":parents[0].status;await withUserTransaction(userId,tx=>sequelize.query("UPDATE marketplace.parent_orders SET status=:status,updated_at=now() WHERE id=:id AND user_id=:u",{replacements:{status:parentStatus,id:parentOrderId,u:userId},transaction:tx}));}return {...parents[0],paymentStatus,fulfilmentStatus:summarizeChildren(hydrated),deliveryStatus,children:hydrated,events,refundCases,refundRequests,refunds};
}

export async function requestMarketplaceCancellation(userId:string,parentOrderId:string,input:{idempotencyKey:string;reason:string}){
 if(!/^[A-Za-z0-9._:-]{12,120}$/.test(input.idempotencyKey))throw fail("INVALID_MARKETPLACE_CANCELLATION_KEY",400);
 const parents=await withUserTransaction(userId,tx=>sequelize.query<any>("SELECT id,status,payment_method FROM marketplace.parent_orders WHERE id=:id AND user_id=:u",{replacements:{id:parentOrderId,u:userId},type:QueryTypes.SELECT,transaction:tx}));
 if(!parents.length)throw fail("MARKETPLACE_ORDER_NOT_FOUND",404);
 if(parents[0].payment_method==="online"&&!["paid","partially_refunded"].includes(parents[0].status))throw fail("MARKETPLACE_CANCELLATION_REQUIRES_CAPTURED_PARENT_PAYMENT",409);
 const children=await parentChildren(userId,parentOrderId);if(!children.length)throw fail("MARKETPLACE_ORDER_CHILDREN_NOT_FOUND",404);
 const requests=[];
 for(const child of children){
  try{const request=await createOrderCancellationRequest(child.tenant_id,userId,child.order_id,{idempotencyKey:input.idempotencyKey.slice(0,100)+"-"+child.id.slice(0,8),reason:input.reason});requests.push({storeId:child.store_id,tenantSlug:child.tenant_slug,orderId:child.order_id,...request});}
  catch(error:any){requests.push({storeId:child.store_id,tenantSlug:child.tenant_slug,orderId:child.order_id,error:String(error?.message??"CANCELLATION_REQUEST_FAILED")});}
 }
 await withUserTransaction(userId,tx=>sequelize.query("INSERT INTO marketplace.parent_order_events(parent_order_id,user_id,event_type,metadata) VALUES(:id,:u,'marketplace_cancellation_requested',CAST(:metadata AS jsonb))",{replacements:{id:parentOrderId,u:userId,metadata:JSON.stringify({requests:requests.map(x=>({storeId:x.storeId,status:(x as any).status??"failed"}))})},transaction:tx}));
 const refundCase=await withUserTransaction(userId,async tx=>{
  const rows=await sequelize.query<any>("INSERT INTO marketplace.parent_order_refund_cases(parent_order_id,user_id,idempotency_key,reason,status) VALUES(:parentId,:userId,:key,:reason,'requested') ON CONFLICT(parent_order_id,idempotency_key) DO UPDATE SET updated_at=now() RETURNING id,status",{replacements:{parentId:parentOrderId,userId,key:input.idempotencyKey,reason:input.reason},type:QueryTypes.SELECT,transaction:tx});
  for(const request of requests){if(request.id)await sequelize.query("INSERT INTO marketplace.parent_order_refund_children(refund_case_id,parent_order_id,user_id,parent_child_id,tenant_id,order_id,cancellation_request_id,status) SELECT :caseId,:parentId,:userId,c.id,c.tenant_id,c.order_id,:requestId,'requested' FROM marketplace.parent_order_children c WHERE c.parent_order_id=:parentId AND c.user_id=:userId AND c.order_id=:orderId ON CONFLICT(refund_case_id,parent_child_id) DO NOTHING",{replacements:{caseId:rows[0].id,parentId:parentOrderId,userId,requestId:request.id,orderId:request.orderId},transaction:tx});}
  return rows[0];
});
return {parentOrderId,refundCaseId:refundCase.id,requests,allRequested:requests.every(x=>"status" in x)};
}

export async function runMarketplaceSagaRecovery(batchSize=25){
 const limit=Math.min(Math.max(Math.trunc(batchSize)||25,1),100);
 const users=await sequelize.query<any>("SELECT id AS user_id FROM identity.users ORDER BY id LIMIT 5000",{type:QueryTypes.SELECT});
 const parents:any[]=[];
 for(const user of users){const remaining=limit-parents.length;if(remaining<=0)break;
  const rows=await withUserTransaction(user.user_id,tx=>sequelize.query<any>(`SELECT id,user_id AS "userId" FROM marketplace.parent_orders
   WHERE user_id=:userId AND compensation_required=true ORDER BY updated_at,id LIMIT :limit`,
   {replacements:{userId:user.user_id,limit:remaining},type:QueryTypes.SELECT,transaction:tx}));
  parents.push(...rows);
 }
 let recovered=0,failed=0;
 for(const parent of parents){
  const attempt=await withUserTransaction(parent.userId,async tx=>{
   await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:key,0))",{replacements:{key:"marketplace-saga:"+parent.id},transaction:tx});
   const p=await sequelize.query<any>("SELECT compensation_required FROM marketplace.parent_orders WHERE id=:id AND user_id=:u FOR UPDATE",{replacements:{id:parent.id,u:parent.userId},type:QueryTypes.SELECT,transaction:tx});
   if(!p.length||!p[0].compensation_required)return null;
   const n=await sequelize.query<any>("SELECT COALESCE(MAX(attempt_number),0)::int+1 AS n FROM marketplace.parent_order_saga_attempts WHERE parent_order_id=:id AND user_id=:u",{replacements:{id:parent.id,u:parent.userId},type:QueryTypes.SELECT,transaction:tx});
   const a=await sequelize.query<any>("INSERT INTO marketplace.parent_order_saga_attempts(parent_order_id,user_id,attempt_number,outcome) VALUES(:id,:u,:n,'started') RETURNING id",{replacements:{id:parent.id,u:parent.userId,n:n[0].n},type:QueryTypes.SELECT,transaction:tx});
   return {id:a[0].id,number:n[0].n};
  });
  if(!attempt)continue;
  const children=await parentChildren(parent.userId,parent.id);let tried=0,errors=0;
  for(const child of children){
   const state=await withTenantTransaction(child.tenant_id,tx=>sequelize.query<any>("SELECT status FROM commerce.orders WHERE tenant_id=:tenantId AND id=:orderId",{replacements:{tenantId:child.tenant_id,orderId:child.order_id},type:QueryTypes.SELECT,transaction:tx}));
   if(state[0]?.status==="cancelled"||state[0]?.status==="payment_failed")continue;
   tried++;try{await cancelOrder(child.tenant_id,parent.userId,child.order_id)}catch{errors++;}
  }
  await withUserTransaction(parent.userId,async tx=>{
   await sequelize.query("UPDATE marketplace.parent_order_saga_attempts SET outcome=:outcome,attempted_children=:tried,failed_children=:errors,completed_at=now(),error_code=:code WHERE id=:id AND parent_order_id=:parentId",{replacements:{outcome:errors?"partial":"completed",tried,errors,code:errors?"COMPENSATION_REQUIRES_MANUAL_REVIEW":null,id:attempt.id,parentId:parent.id},transaction:tx});
   await sequelize.query("UPDATE marketplace.parent_orders SET compensation_required=:required,updated_at=now() WHERE id=:id AND user_id=:u",{replacements:{required:errors>0,id:parent.id,u:parent.userId},transaction:tx});
   await sequelize.query("INSERT INTO marketplace.parent_order_events(parent_order_id,user_id,event_type,metadata) VALUES(:id,:u,'marketplace_saga_recovery_attempt',CAST(:metadata AS jsonb))",{replacements:{id:parent.id,u:parent.userId,metadata:JSON.stringify({attempt:attempt.number,attemptedChildren:tried,failedChildren:errors})},transaction:tx});
  });
  if(errors)failed++;else recovered++;
 }
 return {examined:parents.length,recovered,failed};
}
