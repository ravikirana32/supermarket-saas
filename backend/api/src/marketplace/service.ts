import {randomUUID} from "node:crypto";
import {QueryTypes} from "sequelize";
import {sequelize} from "../db/index.js";
import {withTenantTransaction} from "../tenancy/context.js";
import {getCart,getOrCreateCart,addCartLine,updateCartLine,checkoutCart,cancelOrder,getCustomerOrder} from "../commerce/service.js";
import {createOrderCancellationRequest} from "../commerce/cancellation-service.js";
import {quoteCartDelivery} from "../commerce/service.js";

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
async function recordMarketplaceFxProviderObservation(userId:string,baseCurrencyCode:string,quoteCurrencyCode:string,status:"success"|"failure",latencyMs:number,quoteAsOf:string|null,failureCode:string|null){
 try{
  await withUserTransaction(userId,tx=>sequelize.query(`INSERT INTO marketplace.fx_provider_observations
   (user_id,base_currency_code,quote_currency_code,provider_source,status,latency_ms,quote_as_of,failure_code)
   VALUES(:userId,:base,:quote,'frankfurter-compatible-provider',:status,:latency,:quoteAsOf,:failureCode)`,
   {replacements:{userId,base:baseCurrencyCode,quote:quoteCurrencyCode,status,latency:Math.max(0,Math.min(2147483647,Math.trunc(latencyMs))),quoteAsOf,failureCode},transaction:tx}));
 }catch{/* Observability must never make a valid checkout fail. */}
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
 return {tenantId,tenantSlug:tenants[0].slug,cart,store:stores[0],customerNote:input.customerNote??null,deliverySlotId:input.deliverySlotId??null};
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
 // Validate every child store's delivery profile, service zone, tax setup and requested slot
 // before the parent saga creates any store order. Checkout repeats the quote and reserves capacity.
 const deliveryQuoteSnapshots:any[]=[];
 if(fulfilmentMethod==="delivery"){
  const quotes=[];
  for(const item of resolved){
   const quote=await quoteCartDelivery(item.tenantId,userId,{cartId:item.cart.id,address:input.address!,
    paymentMethod,deliverySlotId:item.deliverySlotId,channel:"marketplace"});
   deliveryQuoteSnapshots.push({tenantSlug:item.tenantSlug,storeId:item.store.id,storeName:item.store.name,localCurrencyCode:quote.currencyCode,deliveryFeeMinor:quote.deliveryFeeMinor??"0",deliveryTaxableMinor:quote.deliveryTaxableMinor??"0",deliveryTaxMinor:quote.deliveryTaxMinor??"0",deliveryCgstMinor:quote.deliveryCgstMinor??"0",deliverySgstMinor:quote.deliverySgstMinor??"0",deliveryIgstMinor:quote.deliveryIgstMinor??"0",deliveryCessMinor:quote.deliveryCessMinor??"0",distanceKm:quote.distanceKm??null,zoneId:quote.zoneId??null,slotId:quote.slotId??null,slotStartsAt:quote.slotStartsAt??null,slotEndsAt:quote.slotEndsAt??null});
   quotes.push({storeId:item.store.id,storeName:item.store.name,slotId:quote.slotId,
    startsAt:quote.slotStartsAt?new Date(quote.slotStartsAt).getTime():null,
    endsAt:quote.slotEndsAt?new Date(quote.slotEndsAt).getTime():null});
  }
  const scheduled=quotes.filter(x=>x.slotId);
  if(scheduled.length>0&&scheduled.length!==quotes.length)throw fail("MARKETPLACE_DELIVERY_SLOTS_MUST_BE_SELECTED_FOR_ALL_STORES",409);
  if(scheduled.length>1){
   const overlapStart=Math.max(...scheduled.map(x=>Number(x.startsAt)));
   const overlapEnd=Math.min(...scheduled.map(x=>Number(x.endsAt)));
   if(!Number.isFinite(overlapStart)||!Number.isFinite(overlapEnd)||overlapStart>=overlapEnd)
    throw fail("MARKETPLACE_DELIVERY_SLOTS_NOT_COORDINATED",409);
  }
 }
 const currency=(input.settlementCurrencyCode??[...currencies][0]).toUpperCase();
 if(!/^[A-Z]{3}$/.test(currency)||[...currencies].some(code=>!/^[A-Z]{3}$/.test(String(code).trim().toUpperCase())))throw fail("MARKETPLACE_CURRENCY_CODE_INVALID",400);
 let configuredRates:any={};try{configuredRates=JSON.parse(process.env.MARKETPLACE_FX_RATES_JSON??"{}");}catch{throw fail("MARKETPLACE_FX_CONFIGURATION_INVALID",503);}
 const fxSnapshot:Record<string,{base:string;quote:string;rate:number;source:string;asOf:string}>={};
 const routingBase=(process.env.MARKETPLACE_FX_PROVIDER_URL??"").trim();
 for(const sourceValue of currencies){
  const source=String(sourceValue).trim().toUpperCase();if(source===currency){fxSnapshot[source]={base:source,quote:currency,rate:1,source:"identity",asOf:new Date().toISOString()};continue;}
  if(routingBase){
   const observedAt=Date.now();let base:URL;
   try{base=new URL(routingBase);}catch{await recordMarketplaceFxProviderObservation(userId,source,currency,"failure",Date.now()-observedAt,null,"URL_INVALID");throw fail("MARKETPLACE_FX_PROVIDER_URL_INVALID",503);}
   if(base.protocol!=="https:"&&!([ "localhost","127.0.0.1" ].includes(base.hostname)&&["http:","https:"].includes(base.protocol))){await recordMarketplaceFxProviderObservation(userId,source,currency,"failure",Date.now()-observedAt,null,"HTTPS_REQUIRED");throw fail("MARKETPLACE_FX_PROVIDER_HTTPS_REQUIRED",503);}
   const endpoint=new URL("latest",base.toString().endsWith("/")?base.toString():base.toString()+"/");endpoint.searchParams.set("from",source);endpoint.searchParams.set("to",currency);
   let response:Response;try{response=await fetch(endpoint,{headers:{accept:"application/json"},signal:AbortSignal.timeout(10000)});}
   catch{await recordMarketplaceFxProviderObservation(userId,source,currency,"failure",Date.now()-observedAt,null,"NETWORK_ERROR");throw fail("MARKETPLACE_FX_PROVIDER_UNAVAILABLE",502);}
   if(!response.ok){await recordMarketplaceFxProviderObservation(userId,source,currency,"failure",Date.now()-observedAt,null,"HTTP_ERROR");throw fail("MARKETPLACE_FX_PROVIDER_FAILED",502);}
   let body:any;try{body=await response.json();}catch{await recordMarketplaceFxProviderObservation(userId,source,currency,"failure",Date.now()-observedAt,null,"INVALID_JSON");throw fail("MARKETPLACE_FX_PROVIDER_RESPONSE_INVALID",502);}
   const asOf=String(body?.date??"");const date=Date.parse(asOf+"T00:00:00Z"),age=Date.now()-date,rate=Number(body?.rates?.[currency]);
   if(body?.base!==source||!Number.isFinite(date)||age< -5*60*1000||age>48*60*60*1000||!Number.isFinite(rate)||rate<=0){await recordMarketplaceFxProviderObservation(userId,source,currency,"failure",Date.now()-observedAt,Number.isFinite(date)?new Date(date).toISOString():null,"INVALID_OR_STALE_QUOTE");throw fail("MARKETPLACE_FX_QUOTE_INVALID_OR_STALE",502);}
   await recordMarketplaceFxProviderObservation(userId,source,currency,"success",Date.now()-observedAt,new Date(date).toISOString(),null);
   fxSnapshot[source]={base:source,quote:currency,rate,source:"frankfurter-compatible-provider",asOf:new Date(date).toISOString()};
  }else{
   const rate=Number(configuredRates[source+":"+currency]);if(!Number.isFinite(rate)||rate<=0)throw fail("MARKETPLACE_FX_RATE_NOT_CONFIGURED",409);
   fxSnapshot[source]={base:source,quote:currency,rate,source:"MARKETPLACE_FX_RATES_JSON",asOf:new Date().toISOString()};
  }
 }
 const fx=(source:string)=>{const quote=fxSnapshot[source.toUpperCase()];if(!quote)throw fail("MARKETPLACE_FX_RATE_NOT_CONFIGURED",409);return quote.rate;};
 const fxSource=(source:string)=>fxSnapshot[source.toUpperCase()]?.source??"identity";
 const convert=(minor:string,rate:number)=>((BigInt(minor)*BigInt(Math.round(rate*100000000))+50000000n)/100000000n).toString();
 const deliveryFeeStores=deliveryQuoteSnapshots.map((q:any)=>{
  const local=String(q.localCurrencyCode).trim().toUpperCase(),rate=fx(local),fee=BigInt(q.deliveryFeeMinor),tax=BigInt(q.deliveryTaxMinor);
  return {...q,settlementCurrencyCode:currency,settlementDeliveryFeeMinor:convert(fee.toString(),rate),settlementDeliveryTaxMinor:convert(tax.toString(),rate),settlementDeliveryChargeMinor:convert((fee+tax).toString(),rate),settlementDeliveryCgstMinor:convert(String(q.deliveryCgstMinor),rate),settlementDeliverySgstMinor:convert(String(q.deliverySgstMinor),rate),settlementDeliveryIgstMinor:convert(String(q.deliveryIgstMinor),rate),settlementDeliveryCessMinor:convert(String(q.deliveryCessMinor),rate)};
 });
 const deliveryFeeTotals=deliveryFeeStores.reduce((total:any,q:any)=>({
  deliveryFeeMinor:(BigInt(total.deliveryFeeMinor)+BigInt(q.settlementDeliveryFeeMinor)).toString(),
  deliveryTaxMinor:(BigInt(total.deliveryTaxMinor)+BigInt(q.settlementDeliveryTaxMinor)).toString(),
  totalMinor:(BigInt(total.totalMinor)+BigInt(q.settlementDeliveryChargeMinor)).toString(),
  deliveryCgstMinor:(BigInt(total.deliveryCgstMinor)+BigInt(q.settlementDeliveryCgstMinor)).toString(),
  deliverySgstMinor:(BigInt(total.deliverySgstMinor)+BigInt(q.settlementDeliverySgstMinor)).toString(),
  deliveryIgstMinor:(BigInt(total.deliveryIgstMinor)+BigInt(q.settlementDeliveryIgstMinor)).toString(),
  deliveryCessMinor:(BigInt(total.deliveryCessMinor)+BigInt(q.settlementDeliveryCessMinor)).toString()
 }),{deliveryFeeMinor:"0",deliveryTaxMinor:"0",totalMinor:"0",deliveryCgstMinor:"0",deliverySgstMinor:"0",deliveryIgstMinor:"0",deliveryCessMinor:"0"});
 const deliveryFeeSummary={quoteSource:deliveryFeeStores.length?"per_store_preflight":"not_applicable",currencyCode:currency,storeCount:deliveryFeeStores.length,stores:deliveryFeeStores,totals:deliveryFeeTotals};
 const parent=await withUserTransaction(userId,async tx=>{
  await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:key,0))",
   {replacements:{key:`marketplace:${userId}:${input.idempotencyKey}`},transaction:tx});
  const existing=await sequelize.query<any>(`SELECT p.id,p.order_number,p.status,p.total_minor,p.currency_code,p.child_count,c.delivery_fee_summary AS "deliveryFeeSummary"
   FROM marketplace.parent_orders p LEFT JOIN marketplace.parent_order_saga_context c ON c.parent_order_id=p.id AND c.user_id=p.user_id
   WHERE p.user_id=:userId AND p.idempotency_key=:key FOR UPDATE OF p`,
   {replacements:{userId,key:input.idempotencyKey},type:QueryTypes.SELECT,transaction:tx});
  if(existing.length)return {existing:true,...existing[0]};
  const number=`MKT-${new Date().toISOString().replace(/\D/g,"").slice(0,14)}-${randomUUID().slice(0,8).toUpperCase()}`;
  const rows=await sequelize.query<any>(`INSERT INTO marketplace.parent_orders
   (user_id,order_number,status,payment_method,fulfilment_method,currency_code,idempotency_key)
   VALUES(:userId,:number,'preparing',:paymentMethod,:fulfilmentMethod,:currency,:key)
   RETURNING id,order_number,status,total_minor,currency_code,child_count`,
   {replacements:{userId,number,currency,paymentMethod,fulfilmentMethod,key:input.idempotencyKey},type:QueryTypes.SELECT,transaction:tx});
  await sequelize.query(\`INSERT INTO marketplace.parent_order_events(parent_order_id,user_id,event_type,metadata)
   VALUES(:id,:userId,'marketplace_order_preparing',CAST(:metadata AS jsonb))\`,
   {replacements:{id:rows[0].id,userId,metadata:JSON.stringify({storeCount:resolved.length})},transaction:tx});
  await sequelize.query(\`INSERT INTO marketplace.parent_order_saga_context(parent_order_id,user_id,payment_method,fulfilment_method,currency_code,address,profile,provider_code,fx_snapshot,delivery_fee_summary)
   VALUES(:parentId,:userId,:paymentMethod,:fulfilmentMethod,:currency,CAST(:address AS jsonb),CAST(:profile AS jsonb),:providerCode,CAST(:fxSnapshot AS jsonb),CAST(:deliveryFeeSummary AS jsonb))\`,
   {replacements:{parentId:rows[0].id,userId,paymentMethod,fulfilmentMethod,currency,address:input.address?JSON.stringify(input.address):null,profile:JSON.stringify(input.profile),providerCode:input.providerCode??null,fxSnapshot:JSON.stringify(fxSnapshot),deliveryFeeSummary:JSON.stringify(deliveryFeeSummary)},transaction:tx});
  for(let index=0;index<resolved.length;index++){
   const item=resolved[index],localCurrency=String(item.store.currency_code).trim().toUpperCase();
   await sequelize.query(\`INSERT INTO marketplace.parent_order_saga_steps
    (parent_order_id,user_id,tenant_id,store_id,sequence_number,tenant_slug,store_name,cart_id,customer_note,delivery_slot_id,
     local_currency_code,settlement_currency_code,fx_rate,fx_source)
    VALUES(:parentId,:userId,:tenantId,:storeId,:sequence,:tenantSlug,:storeName,:cartId,:customerNote,:deliverySlotId,
     :localCurrency,:settlementCurrency,:fxRate,:fxSource)\`,
    {replacements:{parentId:rows[0].id,userId,tenantId:item.tenantId,storeId:item.store.id,sequence:index+1,
     tenantSlug:item.tenantSlug,storeName:item.store.name,cartId:item.cart.id,customerNote:item.customerNote,
     deliverySlotId:item.deliverySlotId??null,localCurrency,settlementCurrency:currency,fxRate:fx(localCurrency).toFixed(8),
     fxSource:fxSource(localCurrency)},transaction:tx});
  }
  return {existing:false,...rows[0]};
 });
 if(parent.existing){
  if(parent.status==="preparing"){
   await runMarketplaceSagaRecovery(25);
   const refreshed=await getMarketplaceOrder(userId,parent.id);
   if(refreshed.status==="preparing")throw fail("MARKETPLACE_ORDER_IN_PROGRESS",409);
   if(refreshed.status==="failed")throw fail("MARKETPLACE_ORDER_PREVIOUS_ATTEMPT_FAILED",409);
   return {replayed:true,parentOrder:refreshed,children:refreshed.children};
  }
  if(parent.status==="failed")throw fail("MARKETPLACE_ORDER_PREVIOUS_ATTEMPT_FAILED",409);
  const children=await parentChildren(userId,parent.id);
  return {replayed:true,parentOrder:parent,children:await hydrateChildren(userId,children)};
 }
 const created:Array<{tenantId:string;orderId:string;sequenceNumber:number}>=[];
 let compensationFailed=false;
 try{
  for(let index=0;index<resolved.length;index++){
   const item=resolved[index];
   const claim=await withUserTransaction(userId,async tx=>{
    const rows=await sequelize.query<any>(\`UPDATE marketplace.parent_order_saga_steps
     SET status='creating',attempts=attempts+1,lease_expires_at=now()+interval '15 minutes',next_attempt_at=now()+interval '15 minutes',last_error=NULL,updated_at=now()
     WHERE parent_order_id=:parentId AND user_id=:userId AND sequence_number=:sequence
      AND next_attempt_at<=now() AND (status='pending' OR (status='creating' AND lease_expires_at<=now()))
     RETURNING id\`,{replacements:{parentId:parent.id,userId,sequence:index+1},type:QueryTypes.SELECT,transaction:tx});
    if(rows.length)await sequelize.query("UPDATE marketplace.parent_orders SET updated_at=now() WHERE id=:parentId AND user_id=:userId",{replacements:{parentId:parent.id,userId},transaction:tx});
    return rows;
   });
   if(!claim.length)throw fail("MARKETPLACE_SAGA_STEP_ALREADY_CLAIMED",409);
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
   created.push({tenantId:item.tenantId,orderId:order.id,sequenceNumber:index+1});
   await withUserTransaction(userId,async tx=>{
    await sequelize.query(\`INSERT INTO marketplace.parent_order_children
     (parent_order_id,user_id,tenant_id,store_id,order_id,tenant_slug,store_name,amount_minor,currency_code,sequence_number,settlement_amount_minor,fx_rate,fx_source)
     VALUES(:parentId,:userId,:tenantId,:storeId,:orderId,:tenantSlug,:storeName,:amount,:localCurrency,:sequence,:settlementAmount,:fxRate,:fxSource)
     ON CONFLICT(parent_order_id,sequence_number) DO NOTHING\`,
     {replacements:{parentId:parent.id,userId,tenantId:item.tenantId,storeId:item.store.id,orderId:order.id,
      tenantSlug:item.tenantSlug,storeName:item.store.name,amount:order.total_minor,localCurrency:String(item.store.currency_code).trim(),sequence:index+1,
      settlementAmount:convert(String(order.total_minor),fx(String(item.store.currency_code).trim())),fxRate:fx(String(item.store.currency_code).trim()).toFixed(8),
      fxSource:fxSource(String(item.store.currency_code).trim())},transaction:tx});
    await sequelize.query(\`UPDATE marketplace.parent_order_saga_steps SET status='created',order_id=:orderId,amount_minor=:amount,
     settlement_amount_minor=:settlementAmount,lease_expires_at=NULL,last_error=NULL,updated_at=now()
     WHERE parent_order_id=:parentId AND user_id=:userId AND sequence_number=:sequence\`,
     {replacements:{parentId:parent.id,userId,sequence:index+1,orderId:order.id,amount:order.total_minor,
      settlementAmount:convert(String(order.total_minor),fx(String(item.store.currency_code).trim()))},transaction:tx});
   });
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
  return {replayed:false,parentOrder:{...parent,status:paymentMethod==="online"?"payment_pending":"placed",total_minor:total.total,currency_code:currency,child_count:total.count,deliveryFeeSummary},children:await hydrateChildren(userId,children)};
 }catch(error:any){
  for(const child of created.reverse()){
   try{
    await cancelOrder(child.tenantId,userId,child.orderId);
    await withUserTransaction(userId,tx=>sequelize.query(\`UPDATE marketplace.parent_order_saga_steps SET status='compensated',lease_expires_at=NULL,updated_at=now()
     WHERE parent_order_id=:parentId AND user_id=:userId AND sequence_number=:sequence\`,
     {replacements:{parentId:parent.id,userId,sequence:child.sequenceNumber},transaction:tx}));
   }catch{
    compensationFailed=true;
    await withUserTransaction(userId,tx=>sequelize.query(\`UPDATE marketplace.parent_order_saga_steps SET status='compensation_pending',last_error='COMPENSATION_RETRY_REQUIRED',lease_expires_at=NULL,updated_at=now()
     WHERE parent_order_id=:parentId AND user_id=:userId AND sequence_number=:sequence\`,
     {replacements:{parentId:parent.id,userId,sequence:child.sequenceNumber},transaction:tx}));
   }
  }
  await withUserTransaction(userId,tx=>sequelize.query(\`UPDATE marketplace.parent_order_saga_steps SET status='failed',last_error='PARENT_ORDER_SAGA_FAILED',lease_expires_at=NULL,updated_at=now()
   WHERE parent_order_id=:parentId AND user_id=:userId AND status IN ('pending','creating')\`,
   {replacements:{parentId:parent.id,userId},transaction:tx}));
  const failure=String(error?.message??"MARKETPLACE_CHILD_ORDER_FAILED").slice(0,80).replace(/[^A-Za-z0-9_.:-]/g,"_");
  await withUserTransaction(userId,async tx=>{
   await sequelize.query(`UPDATE marketplace.parent_orders SET status='failed',failure_code=:failure,compensation_required=true,updated_at=now()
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
 const parents=await withUserTransaction(userId,tx=>sequelize.query<any>(`SELECT p.id,p.order_number AS "orderNumber",p.status,p.payment_method AS "paymentMethod",
  p.total_minor AS "totalMinor",p.currency_code AS "currencyCode",p.child_count AS "childCount",p.placed_at AS "placedAt",
  p.created_at AS "createdAt",p.compensation_required AS "compensationRequired",c.delivery_fee_summary AS "deliveryFeeSummary"
  FROM marketplace.parent_orders p LEFT JOIN marketplace.parent_order_saga_context c ON c.parent_order_id=p.id AND c.user_id=p.user_id WHERE p.user_id=:userId
  ORDER BY created_at DESC LIMIT 100`,{replacements:{userId},type:QueryTypes.SELECT,transaction:tx}));
 const result=[];
 for(const parent of parents){
  const children=await parentChildren(userId,parent.id);
  const hydrated=await hydrateChildren(userId,children);
  result.push({...parent,fulfilmentStatus:summarizeChildren(hydrated),children:hydrated});
 }
 return result;
}
function summarizeMarketplaceDeliveryLegs(children:any[]){
 const legs=children.map((child:any)=>({
  parentChildId:child.parentChildId,tenantSlug:child.tenantSlug,storeId:child.storeId,storeName:child.storeName,
  orderId:child.order?.id??null,orderNumber:child.order?.order_number??null,
  deliveryId:child.delivery?.id??null,status:child.delivery?.status??"not_configured",
  trackingCode:child.delivery?.trackingCode??null,createdAt:child.delivery?.createdAt??null,
  deliveredAt:child.delivery?.deliveredAt??null
 }));
 const configured=legs.filter((leg:any)=>leg.status!=="not_configured");
 const count=(predicate:(status:string)=>boolean)=>configured.filter((leg:any)=>predicate(String(leg.status))).length;
 const delivered=count(status=>status==="delivered");
 const attention=count(status=>["failed","returned","cancelled"].includes(status));
 const active=count(status=>["assigned","accepted","picked_up","in_transit"].includes(status));
 const queued=count(status=>status==="queued");
 const status=!configured.length?"not_configured":delivered===configured.length?"delivered":attention?"attention_required":active?"in_transit":queued?"preparing":"mixed";
 return {status,totalStoreOrders:legs.length,configuredDeliveryLegs:configured.length,notConfiguredLegs:legs.length-configured.length,
  deliveredLegs:delivered,activeLegs:active,queuedLegs:queued,attentionRequiredLegs:attention,
  consolidationStatus:"not_consolidated",sharedCourier:false,sharedRouteAvailable:false,sharedEtaAvailable:false,
  legs};
}

export async function getMarketplaceOrder(userId:string,parentOrderId:string){
 const parents=await withUserTransaction(userId,tx=>sequelize.query<any>(`SELECT p.id,p.order_number AS "orderNumber",p.status,p.payment_method AS "paymentMethod",
  p.total_minor AS "totalMinor",p.currency_code AS "currencyCode",p.child_count AS "childCount",p.placed_at AS "placedAt",
  p.created_at AS "createdAt",p.compensation_required AS "compensationRequired",c.delivery_fee_summary AS "deliveryFeeSummary"
  FROM marketplace.parent_orders p LEFT JOIN marketplace.parent_order_saga_context c ON c.parent_order_id=p.id AND c.user_id=p.user_id WHERE p.id=:parentOrderId AND p.user_id=:userId`,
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
 const deliverySummary=summarizeMarketplaceDeliveryLegs(hydrated);
 const deliveryStatus=deliverySummary.status;
 const pay=hydrated.map((x:any)=>String(x.order?.payment_status??"unpaid"));const paymentStatus=pay.length&&pay.every((x:string)=>x==="paid")?"paid":pay.some((x:string)=>x==="paid")?"partially_paid":pay.some((x:string)=>x==="pending")?"pending":"unpaid";if(parents[0].paymentMethod==="online"){const parentStatus=paymentStatus==="paid"?"paid":paymentStatus==="partially_paid"?"partially_paid":parents[0].status;await withUserTransaction(userId,tx=>sequelize.query("UPDATE marketplace.parent_orders SET status=:status,updated_at=now() WHERE id=:id AND user_id=:u",{replacements:{status:parentStatus,id:parentOrderId,u:userId},transaction:tx}));}return {...parents[0],paymentStatus,fulfilmentStatus:summarizeChildren(hydrated),deliveryStatus,deliverySummary,children:hydrated,events,refundCases,refundRequests,refunds};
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
 for(const user of users){
  const remaining=limit-parents.length;if(remaining<=0)break;
  const rows=await withUserTransaction(user.user_id,tx=>sequelize.query<any>(\`SELECT p.id,p.user_id AS user_id,p.status,p.compensation_required
   FROM marketplace.parent_orders p
   WHERE p.user_id=:userId AND (
    (p.compensation_required=true AND (
      EXISTS(SELECT 1 FROM marketplace.parent_order_saga_steps s
       WHERE s.parent_order_id=p.id AND s.user_id=p.user_id
        AND s.status IN ('compensation_pending','failed','creating','pending') AND s.next_attempt_at<=now())
      OR NOT EXISTS(SELECT 1 FROM marketplace.parent_order_saga_steps s
       WHERE s.parent_order_id=p.id AND s.user_id=p.user_id
        AND s.status IN ('compensation_pending','failed','creating','pending','manual_review'))))
    OR (p.status='preparing' AND p.updated_at<now()-interval '2 minutes'
     AND NOT EXISTS(SELECT 1 FROM marketplace.parent_order_saga_steps s
      WHERE s.parent_order_id=p.id AND s.user_id=p.user_id AND s.status='creating' AND s.lease_expires_at>now())))
   ORDER BY p.updated_at,p.id LIMIT :limit\`,
   {replacements:{userId:user.user_id,limit:remaining},type:QueryTypes.SELECT,transaction:tx}));
  parents.push(...rows);
 }
 let recovered=0,failed=0,compensated=0,pending=0;
 for(const parent of parents){
  const attempt=await withUserTransaction(parent.user_id,async tx=>{
   await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:key,0))",{replacements:{key:"marketplace-saga:"+parent.id},transaction:tx});
   const p=await sequelize.query<any>("SELECT status,compensation_required FROM marketplace.parent_orders WHERE id=:id AND user_id=:u FOR UPDATE",{replacements:{id:parent.id,u:parent.user_id},type:QueryTypes.SELECT,transaction:tx});
   if(!p.length||(!p[0].compensation_required&&p[0].status!=="preparing"))return null;
   const n=await sequelize.query<any>("SELECT COALESCE(MAX(attempt_number),0)::int+1 AS n FROM marketplace.parent_order_saga_attempts WHERE parent_order_id=:id AND user_id=:u",{replacements:{id:parent.id,u:parent.user_id},type:QueryTypes.SELECT,transaction:tx});
   const a=await sequelize.query<any>("INSERT INTO marketplace.parent_order_saga_attempts(parent_order_id,user_id,attempt_number,outcome) VALUES(:id,:u,:n,'started') RETURNING id",{replacements:{id:parent.id,u:parent.user_id,n:n[0].n},type:QueryTypes.SELECT,transaction:tx});
   return {id:a[0].id,number:n[0].n,status:p[0].status,compensationRequired:p[0].compensation_required};
  });
  if(!attempt)continue;
  if(attempt.status==="preparing"&&!attempt.compensationRequired){
   const saga=await withUserTransaction(parent.user_id,async tx=>{
    const contexts=await sequelize.query<any>("SELECT payment_method,fulfilment_method,currency_code,address,profile,provider_code FROM marketplace.parent_order_saga_context WHERE parent_order_id=:id AND user_id=:u",{replacements:{id:parent.id,u:parent.user_id},type:QueryTypes.SELECT,transaction:tx});
    const steps=await sequelize.query<any>("SELECT * FROM marketplace.parent_order_saga_steps WHERE parent_order_id=:id AND user_id=:u ORDER BY sequence_number",{replacements:{id:parent.id,u:parent.user_id},type:QueryTypes.SELECT,transaction:tx});
    return {context:contexts[0]??null,steps};
   });
   if(!saga.context||!saga.steps.length){
    await withUserTransaction(parent.user_id,async tx=>{
     await sequelize.query("UPDATE marketplace.parent_orders SET status='failed',failure_code='SAGA_CONTEXT_MISSING',compensation_required=false,updated_at=now() WHERE id=:id AND user_id=:u",{replacements:{id:parent.id,u:parent.user_id},transaction:tx});
     await sequelize.query("INSERT INTO marketplace.parent_order_events(parent_order_id,user_id,event_type,metadata) VALUES(:id,:u,'marketplace_saga_manual_attention',CAST(:meta AS jsonb))",{replacements:{id:parent.id,u:parent.user_id,meta:JSON.stringify({reason:"SAGA_CONTEXT_MISSING",attempt:attempt.number})},transaction:tx});
     await sequelize.query("UPDATE marketplace.parent_order_saga_attempts SET outcome='failed',error_code='SAGA_CONTEXT_MISSING',completed_at=now() WHERE id=:id",{replacements:{id:attempt.id},transaction:tx});
    });
    failed++;continue;
   }
   let stepErrors=0,stepAttempts=0,leaseBlocked=0;
   for(const step of saga.steps){
    if(step.status==="created")continue;
    if(step.status==="failed"||step.status==="compensation_pending"||step.status==="compensated"){stepErrors++;break;}
    if(step.status==="creating"&&step.lease_expires_at&&new Date(step.lease_expires_at).getTime()>Date.now()){leaseBlocked++;continue;}
    const claim=await withUserTransaction(parent.user_id,async tx=>{
     const rows=await sequelize.query<any>(\`UPDATE marketplace.parent_order_saga_steps
      SET status='creating',attempts=attempts+1,lease_expires_at=now()+interval '15 minutes',last_error=NULL,updated_at=now()
      WHERE id=:stepId AND parent_order_id=:parentId AND user_id=:userId
       AND next_attempt_at<=now() AND (status='pending' OR (status='creating' AND (lease_expires_at IS NULL OR lease_expires_at<=now())))
      RETURNING id\`,{replacements:{stepId:step.id,parentId:parent.id,userId:parent.user_id},type:QueryTypes.SELECT,transaction:tx});
     if(rows.length)await sequelize.query("UPDATE marketplace.parent_orders SET updated_at=now() WHERE id=:id AND user_id=:u",{replacements:{id:parent.id,u:parent.user_id},transaction:tx});
     return rows.length>0;
    });
    if(!claim){leaseBlocked++;continue;}
    stepAttempts++;
    try{
     const checkout=await checkoutCart(step.tenant_id,parent.user_id,{
      cartId:step.cart_id,idempotencyKey:"mkt-"+parent.id+"-"+step.sequence_number,
      paymentMethod:saga.context.payment_method,providerCode:null,
      marketplaceParentPayment:saga.context.payment_method==="online",
      fulfilmentMethod:saga.context.fulfilment_method,address:saga.context.address??null,
      customerNote:step.customer_note,channel:"marketplace",deliverySlotId:step.delivery_slot_id??null,
      profile:saga.context.profile
     });
     const order=checkout.order;if(!order?.id)throw fail("MARKETPLACE_CHILD_ORDER_NOT_CREATED",500);
     const rate=BigInt(Math.round(Number(step.fx_rate)*100000000));
     const settlementAmount=((BigInt(String(order.total_minor))*rate+50000000n)/100000000n).toString();
     await withUserTransaction(parent.user_id,async tx=>{
      await sequelize.query(\`INSERT INTO marketplace.parent_order_children
       (parent_order_id,user_id,tenant_id,store_id,order_id,tenant_slug,store_name,amount_minor,currency_code,sequence_number,settlement_amount_minor,fx_rate,fx_source)
       VALUES(:parentId,:userId,:tenantId,:storeId,:orderId,:tenantSlug,:storeName,:amount,:localCurrency,:sequence,:settlementAmount,:fxRate,:fxSource)
       ON CONFLICT(parent_order_id,sequence_number) DO NOTHING\`,
       {replacements:{parentId:parent.id,userId:parent.user_id,tenantId:step.tenant_id,storeId:step.store_id,orderId:order.id,
        tenantSlug:step.tenant_slug,storeName:step.store_name,amount:order.total_minor,localCurrency:step.local_currency_code,
        sequence:step.sequence_number,settlementAmount,fxRate:step.fx_rate,fxSource:step.fx_source},transaction:tx});
      const linked=await sequelize.query<any>("SELECT order_id FROM marketplace.parent_order_children WHERE parent_order_id=:parentId AND user_id=:userId AND sequence_number=:sequence",{replacements:{parentId:parent.id,userId:parent.user_id,sequence:step.sequence_number},type:QueryTypes.SELECT,transaction:tx});
      if(!linked.length||linked[0].order_id!==order.id)throw fail("MARKETPLACE_SAGA_CHILD_IDENTITY_CONFLICT");
      await sequelize.query("UPDATE marketplace.parent_order_saga_steps SET status='created',order_id=:orderId,amount_minor=:amount,settlement_amount_minor=:settlement,lease_expires_at=NULL,last_error=NULL,updated_at=now() WHERE id=:stepId",{replacements:{orderId:order.id,amount:order.total_minor,settlement:settlementAmount,stepId:step.id},transaction:tx});
     });
    }catch(error){
     const code=String((error as any)?.message??"MARKETPLACE_SAGA_STEP_FAILED").replace(/[^A-Za-z0-9_.:-]/g,"_").slice(0,100);
     await withUserTransaction(parent.user_id,async tx=>{
      await sequelize.query("UPDATE marketplace.parent_order_saga_steps SET status='failed',last_error=:code,lease_expires_at=NULL,next_attempt_at=now()+interval '5 minutes',updated_at=now() WHERE id=:stepId",{replacements:{code,stepId:step.id},transaction:tx});
      await sequelize.query("UPDATE marketplace.parent_orders SET status='failed',failure_code=:code,compensation_required=true,updated_at=now() WHERE id=:id AND user_id=:u",{replacements:{code,id:parent.id,u:parent.user_id},transaction:tx});
      await sequelize.query("INSERT INTO marketplace.parent_order_events(parent_order_id,user_id,event_type,metadata) VALUES(:id,:u,'marketplace_saga_step_failed',CAST(:meta AS jsonb))",{replacements:{id:parent.id,u:parent.user_id,meta:JSON.stringify({sequenceNumber:step.sequence_number,errorCode:code,attempt:attempt.number})},transaction:tx});
     });
     stepErrors++;break;
    }
   }
   const counts=await withUserTransaction(parent.user_id,tx=>sequelize.query<any>("SELECT count(*)::int AS total,count(*) FILTER(WHERE status='created')::int AS created FROM marketplace.parent_order_saga_steps WHERE parent_order_id=:id AND user_id=:u",{replacements:{id:parent.id,u:parent.user_id},type:QueryTypes.SELECT,transaction:tx}));
   const complete=counts[0].total>0&&counts[0].created===counts[0].total;
   if(complete&&stepErrors===0){
    await withUserTransaction(parent.user_id,async tx=>{
     const totals=await sequelize.query<any>("SELECT COALESCE(sum(settlement_amount_minor),0)::text AS total,count(*)::int AS count FROM marketplace.parent_order_children WHERE parent_order_id=:id AND user_id=:u",{replacements:{id:parent.id,u:parent.user_id},type:QueryTypes.SELECT,transaction:tx});
     const ctx=saga.context;
     const finalStatus=ctx.payment_method==="online"?"payment_pending":"placed";
     await sequelize.query("UPDATE marketplace.parent_orders SET status=:status,total_minor=:total,child_count=:count,placed_at=COALESCE(placed_at,now()),updated_at=now() WHERE id=:id AND user_id=:u",{replacements:{status:finalStatus,total:totals[0].total,count:totals[0].count,id:parent.id,u:parent.user_id},transaction:tx});
     await sequelize.query("INSERT INTO marketplace.parent_order_events(parent_order_id,user_id,event_type,metadata) VALUES(:id,:u,'marketplace_saga_recovered',CAST(:meta AS jsonb))",{replacements:{id:parent.id,u:parent.user_id,meta:JSON.stringify({attempt:attempt.number,childCount:totals[0].count})},transaction:tx});
     await sequelize.query("UPDATE marketplace.parent_order_saga_attempts SET outcome='completed',attempted_children=:count,failed_children=0,completed_at=now() WHERE id=:attemptId",{replacements:{count:stepAttempts,attemptId:attempt.id},transaction:tx});
    });
    recovered++;
   }else if(stepErrors>0){
    await withUserTransaction(parent.user_id,tx=>sequelize.query("UPDATE marketplace.parent_order_saga_attempts SET outcome='failed',attempted_children=:attempted,failed_children=:failed,error_code='MARKETPLACE_SAGA_STEP_FAILED',completed_at=now() WHERE id=:id",{replacements:{attempted:stepAttempts,failed:stepErrors,id:attempt.id},transaction:tx}));
    failed++;
   }else{
    await withUserTransaction(parent.user_id,tx=>sequelize.query("UPDATE marketplace.parent_order_saga_attempts SET outcome='partial',attempted_children=:attempted,failed_children=0,error_code=:code,completed_at=now() WHERE id=:id",{replacements:{attempted:stepAttempts,code:leaseBlocked?"ACTIVE_STEP_LEASE":"SAGA_STEPS_PENDING",id:attempt.id},transaction:tx}));
    pending++;
   }
   continue;
  }

  let errors=0,tried=0;
  const sagaData=await withUserTransaction(parent.user_id,async tx=>{
   const contexts=await sequelize.query<any>("SELECT payment_method,fulfilment_method,address,profile FROM marketplace.parent_order_saga_context WHERE parent_order_id=:id AND user_id=:u",{replacements:{id:parent.id,u:parent.user_id},type:QueryTypes.SELECT,transaction:tx});
   const steps=await sequelize.query<any>("SELECT * FROM marketplace.parent_order_saga_steps WHERE parent_order_id=:id AND user_id=:u AND order_id IS NULL AND status IN ('failed','creating','pending','compensation_pending') ORDER BY sequence_number",{replacements:{id:parent.id,u:parent.user_id},type:QueryTypes.SELECT,transaction:tx});
   return {context:contexts[0]??null,steps};
  });
  for(const step of sagaData.steps){
   if(!sagaData.context||new Date(step.next_attempt_at).getTime()>Date.now())continue;
   try{
    const checkout=await checkoutCart(step.tenant_id,parent.user_id,{
     cartId:step.cart_id,idempotencyKey:"mkt-"+parent.id+"-"+step.sequence_number,
     paymentMethod:sagaData.context.payment_method,providerCode:null,
     marketplaceParentPayment:sagaData.context.payment_method==="online",
     fulfilmentMethod:sagaData.context.fulfilment_method,address:sagaData.context.address??null,
     customerNote:step.customer_note,channel:"marketplace",deliverySlotId:step.delivery_slot_id??null,
     profile:sagaData.context.profile
    });
    const order=checkout.order;if(!order?.id)throw fail("MARKETPLACE_CHILD_ORDER_NOT_CREATED",500);
    const rate=BigInt(Math.round(Number(step.fx_rate)*100000000));
    const settlementAmount=((BigInt(String(order.total_minor))*rate+50000000n)/100000000n).toString();
    await withUserTransaction(parent.user_id,async tx=>{
     await sequelize.query("INSERT INTO marketplace.parent_order_children(parent_order_id,user_id,tenant_id,store_id,order_id,tenant_slug,store_name,amount_minor,currency_code,sequence_number,settlement_amount_minor,fx_rate,fx_source) VALUES(:parentId,:userId,:tenantId,:storeId,:orderId,:tenantSlug,:storeName,:amount,:currency,:sequence,:settlement,:fxRate,:fxSource) ON CONFLICT(parent_order_id,sequence_number) DO NOTHING",{replacements:{parentId:parent.id,userId:parent.user_id,tenantId:step.tenant_id,storeId:step.store_id,orderId:order.id,tenantSlug:step.tenant_slug,storeName:step.store_name,amount:order.total_minor,currency:step.local_currency_code,sequence:step.sequence_number,settlement:settlementAmount,fxRate:step.fx_rate,fxSource:step.fx_source},transaction:tx});
     const linked=await sequelize.query<any>("SELECT order_id FROM marketplace.parent_order_children WHERE parent_order_id=:parentId AND user_id=:userId AND sequence_number=:sequence",{replacements:{parentId:parent.id,userId:parent.user_id,sequence:step.sequence_number},type:QueryTypes.SELECT,transaction:tx});
     if(!linked.length||linked[0].order_id!==order.id)throw fail("MARKETPLACE_SAGA_CHILD_IDENTITY_CONFLICT");
     await sequelize.query("UPDATE marketplace.parent_order_saga_steps SET status='compensation_pending',order_id=:orderId,amount_minor=:amount,settlement_amount_minor=:settlement,lease_expires_at=NULL,next_attempt_at=now(),last_error='RECOVERED_FOR_COMPENSATION',updated_at=now() WHERE id=:id",{replacements:{id:step.id,orderId:order.id,amount:order.total_minor,settlement:settlementAmount},transaction:tx});
    });
   }catch(error){
    errors++;
    const code=String((error as any)?.message??"SAGA_UNKNOWN_CHILD_OUTCOME").replace(/[^A-Za-z0-9_.:-]/g,"_").slice(0,100);
    await withUserTransaction(parent.user_id,tx=>sequelize.query("UPDATE marketplace.parent_order_saga_steps SET status='manual_review',last_error=:code,lease_expires_at=NULL,updated_at=now() WHERE id=:id",{replacements:{id:step.id,code},transaction:tx}));
   }
  }
  const children=await parentChildren(parent.user_id,parent.id);
  for(const child of children){
   const retry=await withUserTransaction(parent.user_id,tx=>sequelize.query<any>("SELECT status,next_attempt_at FROM marketplace.parent_order_saga_steps WHERE parent_order_id=:parentId AND user_id=:userId AND order_id=:orderId",{replacements:{parentId:parent.id,userId:parent.user_id,orderId:child.order_id},type:QueryTypes.SELECT,transaction:tx}));
   if(retry[0]?.status==="manual_review"||(retry[0]?.next_attempt_at&&new Date(retry[0].next_attempt_at).getTime()>Date.now())){errors++;continue;}
   const state=await withTenantTransaction(child.tenant_id,tx=>sequelize.query<any>("SELECT status FROM commerce.orders WHERE tenant_id=:tenantId AND id=:orderId",{replacements:{tenantId:child.tenant_id,orderId:child.order_id},type:QueryTypes.SELECT,transaction:tx}));
   if(state[0]?.status==="cancelled"||state[0]?.status==="payment_failed"){
    await withUserTransaction(parent.user_id,tx=>sequelize.query("UPDATE marketplace.parent_order_saga_steps SET status='compensated',lease_expires_at=NULL,updated_at=now() WHERE parent_order_id=:parentId AND user_id=:userId AND order_id=:orderId",{replacements:{parentId:parent.id,userId:parent.user_id,orderId:child.order_id},transaction:tx}));
    continue;
   }
   tried++;
   try{
    await cancelOrder(child.tenant_id,parent.user_id,child.order_id);
    await withUserTransaction(parent.user_id,tx=>sequelize.query("UPDATE marketplace.parent_order_saga_steps SET status='compensated',lease_expires_at=NULL,last_error=NULL,updated_at=now() WHERE parent_order_id=:parentId AND user_id=:userId AND order_id=:orderId",{replacements:{parentId:parent.id,userId:parent.user_id,orderId:child.order_id},transaction:tx}));
   }catch{
    errors++;
    await withUserTransaction(parent.user_id,tx=>sequelize.query("UPDATE marketplace.parent_order_saga_steps SET status='compensation_pending',last_error='COMPENSATION_RETRY_REQUIRED',next_attempt_at=now()+interval '5 minutes',updated_at=now() WHERE parent_order_id=:parentId AND user_id=:userId AND order_id=:orderId",{replacements:{parentId:parent.id,userId:parent.user_id,orderId:child.order_id},transaction:tx}));
   }
  }
  const unresolved=await withUserTransaction(parent.user_id,tx=>sequelize.query<any>("SELECT count(*)::int AS count FROM marketplace.parent_order_saga_steps WHERE parent_order_id=:id AND user_id=:u AND status IN ('pending','creating','failed','compensation_pending','manual_review')",{replacements:{id:parent.id,u:parent.user_id},type:QueryTypes.SELECT,transaction:tx}));
  errors=Math.max(errors,Number(unresolved[0]?.count??0));
  await withUserTransaction(parent.user_id,async tx=>{
   await sequelize.query("UPDATE marketplace.parent_order_saga_attempts SET outcome=:outcome,attempted_children=:tried,failed_children=:errors,completed_at=now(),error_code=:code WHERE id=:id",{replacements:{outcome:errors?"partial":"completed",tried,errors,code:errors?"COMPENSATION_REQUIRES_MANUAL_REVIEW":null,id:attempt.id},transaction:tx});
   await sequelize.query("UPDATE marketplace.parent_orders SET compensation_required=:required,updated_at=now() WHERE id=:id AND user_id=:u",{replacements:{required:errors>0,id:parent.id,u:parent.user_id},transaction:tx});
   await sequelize.query("INSERT INTO marketplace.parent_order_events(parent_order_id,user_id,event_type,metadata) VALUES(:id,:u,'marketplace_saga_recovery_attempt',CAST(:metadata AS jsonb))",{replacements:{id:parent.id,u:parent.user_id,metadata:JSON.stringify({attempt:attempt.number,attemptedChildren:tried,failedChildren:errors})},transaction:tx});
  });
  if(errors)failed++;else compensated++;
 }
 return {examined:parents.length,recovered,compensated,failed,pending};
}
