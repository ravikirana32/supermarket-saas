import {createHash,createHmac,randomUUID} from "node:crypto";
import {QueryTypes} from "sequelize";
import {sequelize} from "../db/index.js";
import {withTenantTransaction} from "../tenancy/context.js";
import {reserveSerialUnitsInTransaction,fulfillSerialUnitsInTransaction,releaseSerialUnitsInTransaction} from "../inventory/batch-operations-service.js";
import {quotePrice} from "../pricing/service.js";
import {evaluatePromotion} from "../pricing/gr03-service.js";
import {quoteDelivery,reserveDeliveryInTransaction,cancelDeliveryInTransaction} from "../delivery/service.js";
import {accrueLoyaltyForCompletedOrderInTransaction,consumeLoyaltyPointsForOrderInTransaction,getLoyaltyRedemptionQuote,reverseLoyaltyRedemptionInTransaction} from "../loyalty/service.js";
import {enqueueFinancePostingInTransaction} from "../finance/service.js";
import {createRazorpayPaymentLink,cancelRazorpayPaymentLink} from "./razorpay-payment-service.js";

const hash=(v:string)=>createHash("sha256").update(v).digest("hex");
const fail=(message:string,statusCode=409)=>Object.assign(new Error(message),{statusCode});
type Address={recipientName:string;phone:string;line1:string;line2?:string|null;locality?:string|null;city:string;district?:string|null;stateCode:string;postalCode:string;countryCode?:string;latitude?:number|null;longitude?:number|null};
async function ensureCustomer(tenantId:string,userId:string,profile:{displayName:string;email?:string|null;phone?:string|null}){
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`
   INSERT INTO commerce.customers(tenant_id,user_id,display_name,email,phone)
   VALUES(:tenantId,:userId,:displayName,:email,:phone)
   ON CONFLICT(tenant_id,user_id) DO UPDATE SET display_name=EXCLUDED.display_name,
    email=COALESCE(EXCLUDED.email,commerce.customers.email),phone=COALESCE(EXCLUDED.phone,commerce.customers.phone),
    updated_at=now()
   RETURNING id,display_name AS "displayName",email,phone,status`,
   {replacements:{tenantId,userId,...profile,email:profile.email??null,phone:profile.phone??null},type:QueryTypes.SELECT,transaction:tx});
  return rows[0];
 });
}
export async function getCustomerProfile(tenantId:string,userId:string,profile?:{displayName:string;email?:string|null;phone?:string|null}){
 if(profile)return ensureCustomer(tenantId,userId,profile);
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT id,display_name AS "displayName",email,phone,status
   FROM commerce.customers WHERE tenant_id=:tenantId AND user_id=:userId`,
   {replacements:{tenantId,userId},type:QueryTypes.SELECT,transaction:tx});
  return rows[0]??null;
 });
}
export async function listCustomerAddresses(tenantId:string,userId:string){
 return withTenantTransaction(tenantId,async tx=>{
  const customer=await sequelize.query<any>(`SELECT id FROM commerce.customers
   WHERE tenant_id=:tenantId AND user_id=:userId AND status='active'`,
   {replacements:{tenantId,userId},type:QueryTypes.SELECT,transaction:tx});
  if(!customer.length)return [];
  return sequelize.query<any>(`SELECT id,label,recipient_name AS "recipientName",phone,line1,line2,locality,city,district,
   state_code AS "stateCode",postal_code AS "postalCode",country_code AS "countryCode",is_default AS "isDefault",
   created_at AS "createdAt",updated_at AS "updatedAt"
   FROM commerce.customer_addresses WHERE tenant_id=:tenantId AND customer_id=:customerId
   ORDER BY is_default DESC,updated_at DESC,id`,
   {replacements:{tenantId,customerId:customer[0].id},type:QueryTypes.SELECT,transaction:tx});
 });
}
export async function saveCustomerAddress(tenantId:string,userId:string,input:{
 id?:string|null;label:string;recipientName:string;phone:string;line1:string;line2?:string|null;locality?:string|null;
 city:string;district?:string|null;stateCode:string;postalCode:string;countryCode:string;isDefault?:boolean;
}){
 return withTenantTransaction(tenantId,async tx=>{
  const customers=await sequelize.query<any>(`SELECT id FROM commerce.customers
   WHERE tenant_id=:tenantId AND user_id=:userId AND status='active' FOR UPDATE`,
   {replacements:{tenantId,userId},type:QueryTypes.SELECT,transaction:tx});
  if(!customers.length)throw fail("ACTIVE_CUSTOMER_PROFILE_REQUIRED",404);
  const customerId=customers[0].id;
  const count=await sequelize.query<any>(`SELECT count(*)::int AS count FROM commerce.customer_addresses
   WHERE tenant_id=:tenantId AND customer_id=:customerId`,
   {replacements:{tenantId,customerId},type:QueryTypes.SELECT,transaction:tx});
  if(!input.id&&Number(count[0].count)>=20)throw fail("CUSTOMER_ADDRESS_LIMIT_REACHED",409);
  if(input.id){
   const existing=await sequelize.query<any>(`SELECT id,is_default FROM commerce.customer_addresses
    WHERE tenant_id=:tenantId AND customer_id=:customerId AND id=:id FOR UPDATE`,
    {replacements:{tenantId,customerId,id:input.id},type:QueryTypes.SELECT,transaction:tx});
   if(!existing.length)throw fail("CUSTOMER_ADDRESS_NOT_FOUND",404);
  }
  const shouldBeDefault=Boolean(input.isDefault)||Number(count[0].count)===0||(Boolean(input.id)&&Boolean((await sequelize.query<any>(`SELECT is_default FROM commerce.customer_addresses WHERE tenant_id=:tenantId AND customer_id=:customerId AND id=:id`,{replacements:{tenantId,customerId,id:input.id},type:QueryTypes.SELECT,transaction:tx}))[0]?.is_default);
  if(shouldBeDefault){
   await sequelize.query(`UPDATE commerce.customer_addresses SET is_default=false,updated_at=now()
    WHERE tenant_id=:tenantId AND customer_id=:customerId AND (:id IS NULL OR id<>:id)`,
    {replacements:{tenantId,customerId,id:input.id??null},transaction:tx});
  }
  const values={tenantId,customerId,id:input.id??randomUUID(),label:input.label.trim(),recipientName:input.recipientName.trim(),
   phone:input.phone.trim(),line1:input.line1.trim(),line2:input.line2?.trim()||null,locality:input.locality?.trim()||null,
   city:input.city.trim(),district:input.district?.trim()||null,stateCode:input.stateCode.toUpperCase(),
   postalCode:input.postalCode.trim(),countryCode:input.countryCode.toUpperCase(),isDefault:shouldBeDefault};
  const rows=await sequelize.query<any>(`INSERT INTO commerce.customer_addresses
   (id,tenant_id,customer_id,label,recipient_name,phone,line1,line2,locality,city,district,state_code,postal_code,country_code,is_default)
   VALUES(:id,:tenantId,:customerId,:label,:recipientName,:phone,:line1,:line2,:locality,:city,:district,:stateCode,:postalCode,:countryCode,:isDefault)
   ON CONFLICT(id,tenant_id) DO UPDATE SET label=EXCLUDED.label,recipient_name=EXCLUDED.recipient_name,
    phone=EXCLUDED.phone,line1=EXCLUDED.line1,line2=EXCLUDED.line2,locality=EXCLUDED.locality,city=EXCLUDED.city,
    district=EXCLUDED.district,state_code=EXCLUDED.state_code,postal_code=EXCLUDED.postal_code,
    country_code=EXCLUDED.country_code,is_default=EXCLUDED.is_default,updated_at=now()
   RETURNING id,label,recipient_name AS "recipientName",phone,line1,line2,locality,city,district,
    state_code AS "stateCode",postal_code AS "postalCode",country_code AS "countryCode",is_default AS "isDefault"`,
   {replacements:values,type:QueryTypes.SELECT,transaction:tx});
  return rows[0];
 });
}
export async function setDefaultCustomerAddress(tenantId:string,userId:string,addressId:string){
 return withTenantTransaction(tenantId,async tx=>{
  const customer=await sequelize.query<any>(`SELECT id FROM commerce.customers
   WHERE tenant_id=:tenantId AND user_id=:userId AND status='active' FOR UPDATE`,
   {replacements:{tenantId,userId},type:QueryTypes.SELECT,transaction:tx});
  if(!customer.length)throw fail("ACTIVE_CUSTOMER_PROFILE_REQUIRED",404);
  const address=await sequelize.query<any>(`SELECT id FROM commerce.customer_addresses
   WHERE tenant_id=:tenantId AND customer_id=:customerId AND id=:addressId FOR UPDATE`,
   {replacements:{tenantId,customerId:customer[0].id,addressId},type:QueryTypes.SELECT,transaction:tx});
  if(!address.length)throw fail("CUSTOMER_ADDRESS_NOT_FOUND",404);
  await sequelize.query(`UPDATE commerce.customer_addresses SET is_default=(id=:addressId),updated_at=now()
   WHERE tenant_id=:tenantId AND customer_id=:customerId`,
   {replacements:{tenantId,customerId:customer[0].id,addressId},transaction:tx});
  return {id:addressId,isDefault:true};
 });
}
export async function deleteCustomerAddress(tenantId:string,userId:string,addressId:string){
 return withTenantTransaction(tenantId,async tx=>{
  const customer=await sequelize.query<any>(`SELECT id FROM commerce.customers
   WHERE tenant_id=:tenantId AND user_id=:userId AND status='active' FOR UPDATE`,
   {replacements:{tenantId,userId},type:QueryTypes.SELECT,transaction:tx});
  if(!customer.length)throw fail("ACTIVE_CUSTOMER_PROFILE_REQUIRED",404);
  const rows=await sequelize.query<any>(`DELETE FROM commerce.customer_addresses
   WHERE tenant_id=:tenantId AND customer_id=:customerId AND id=:addressId
   RETURNING id,is_default AS "wasDefault"`,
   {replacements:{tenantId,customerId:customer[0].id,addressId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("CUSTOMER_ADDRESS_NOT_FOUND",404);
  if(rows[0].wasDefault){
   await sequelize.query(`UPDATE commerce.customer_addresses SET is_default=true,updated_at=now()
    WHERE id=(SELECT id FROM commerce.customer_addresses WHERE tenant_id=:tenantId AND customer_id=:customerId
     ORDER BY updated_at DESC,id LIMIT 1)`,
    {replacements:{tenantId,customerId:customer[0].id},transaction:tx});
  }
  return {id:addressId,deleted:true};
 });
}
export async function getCustomerPreferences(tenantId:string,userId:string){
 return withTenantTransaction(tenantId,async tx=>{
  const customer=await sequelize.query<any>(`SELECT id FROM commerce.customers
   WHERE tenant_id=:tenantId AND user_id=:userId AND status='active'`,
   {replacements:{tenantId,userId},type:QueryTypes.SELECT,transaction:tx});
  if(!customer.length)throw fail("CUSTOMER_PROFILE_NOT_FOUND",404);
  const rows=await sequelize.query<any>(`SELECT order_updates AS "orderUpdates",promotions,preferred_locale AS "preferredLocale"
   FROM commerce.customer_preferences WHERE tenant_id=:tenantId AND customer_id=:customerId`,
   {replacements:{tenantId,customerId:customer[0].id},type:QueryTypes.SELECT,transaction:tx});
  return rows[0]??{orderUpdates:true,promotions:false,preferredLocale:null};
 });
}
export async function updateCustomerPreferences(tenantId:string,userId:string,input:{
 orderUpdates:boolean;promotions:boolean;preferredLocale:string|null;
}){
 return withTenantTransaction(tenantId,async tx=>{
  const customer=await sequelize.query<any>(`SELECT id FROM commerce.customers
   WHERE tenant_id=:tenantId AND user_id=:userId AND status='active' FOR UPDATE`,
   {replacements:{tenantId,userId},type:QueryTypes.SELECT,transaction:tx});
  if(!customer.length)throw fail("CUSTOMER_PROFILE_NOT_FOUND",404);
  const customerId=customer[0].id;
  const prior=await sequelize.query<any>(`SELECT promotions FROM commerce.customer_preferences
   WHERE tenant_id=:tenantId AND customer_id=:customerId FOR UPDATE`,
   {replacements:{tenantId,customerId},type:QueryTypes.SELECT,transaction:tx});
  await sequelize.query(`INSERT INTO commerce.customer_preferences(tenant_id,customer_id,order_updates,promotions,preferred_locale)
   VALUES(:tenantId,:customerId,:orderUpdates,:promotions,:locale)
   ON CONFLICT(tenant_id,customer_id) DO UPDATE SET order_updates=EXCLUDED.order_updates,
    promotions=EXCLUDED.promotions,preferred_locale=EXCLUDED.preferred_locale,updated_at=now()`,
   {replacements:{tenantId,customerId,orderUpdates:input.orderUpdates,promotions:input.promotions,locale:input.preferredLocale},transaction:tx});
  if(!prior.length||Boolean(prior[0].promotions)!==input.promotions){
   await sequelize.query(`INSERT INTO commerce.customer_consents(tenant_id,customer_id,consent_type,policy_version,granted,source)
    VALUES(:tenantId,:customerId,'marketing_email','customer-marketing-v1',:granted,'web')`,
    {replacements:{tenantId,customerId,granted:input.promotions},transaction:tx});
  }
  return {orderUpdates:input.orderUpdates,promotions:input.promotions,preferredLocale:input.preferredLocale};
 });
}
export async function queueCustomerOrderNotificationInTransaction(tx:any,tenantId:string,input:{
 userId:string;customerId:string;orderId:string;orderNumber:string;status:string;totalMinor:string;currencyCode:string;eventCode:string;
}){
 const preferences=await sequelize.query<any>(`SELECT COALESCE(p.order_updates,true) AS enabled
  FROM commerce.customers c LEFT JOIN commerce.customer_preferences p
   ON p.tenant_id=c.tenant_id AND p.customer_id=c.id
  WHERE c.tenant_id=:tenantId AND c.id=:customerId AND c.user_id=:userId AND c.status='active'`,
  {replacements:{tenantId,customerId:input.customerId,userId:input.userId},type:QueryTypes.SELECT,transaction:tx});
 if(!preferences[0]?.enabled)return 0;
 const contacts=await sequelize.query<any>(`SELECT channel,destination FROM commerce.customer_verified_notification_contacts
  WHERE tenant_id=:tenantId AND customer_id=:customerId AND revoked_at IS NULL AND verified_at IS NOT NULL
  ORDER BY verified_at DESC,created_at DESC`,
  {replacements:{tenantId,customerId:input.customerId},type:QueryTypes.SELECT,transaction:tx});
 let queued=0;
 for(const contact of contacts){
  if(!["email","sms"].includes(contact.channel))continue;
  const payload={orderNumber:input.orderNumber,status:input.status,totalMinor:input.totalMinor,currencyCode:input.currencyCode,
   eventCode:input.eventCode};
  const rows=await sequelize.query<any>(`INSERT INTO identity.notification_outbox
   (tenant_id,user_id,channel,template_code,destination,payload,idempotency_key)
   VALUES(:tenantId,:userId,:channel,'CUSTOMER_ORDER_UPDATE',:destination,CAST(:payload AS jsonb),:key)
   ON CONFLICT(idempotency_key) WHERE idempotency_key IS NOT NULL DO NOTHING RETURNING id`,
   {replacements:{tenantId,userId:input.userId,channel:contact.channel,destination:contact.destination,
    payload:JSON.stringify(payload),key:`customer-order:${input.orderId}:${input.eventCode}:${contact.channel}`},
    type:QueryTypes.SELECT,transaction:tx});
  queued+=rows.length;
 }
 const pushDevices=await sequelize.query<any>(`SELECT device_id,expo_push_token FROM commerce.customer_push_devices
  WHERE tenant_id=:tenantId AND customer_id=:customerId AND user_id=:userId AND revoked_at IS NULL`,
  {replacements:{tenantId,userId:input.userId,customerId:input.customerId},type:QueryTypes.SELECT,transaction:tx});
 for(const device of pushDevices){
  const payload={title:"Order update",body:`${input.orderNumber}: ${input.status.replaceAll("_"," ")}`,data:{orderId:input.orderId,eventCode:input.eventCode}};
  const rows=await sequelize.query<any>(`INSERT INTO identity.notification_outbox
   (tenant_id,user_id,channel,template_code,destination,payload,idempotency_key)
   VALUES(:tenantId,:userId,'push','CUSTOMER_ORDER_UPDATE',:destination,CAST(:payload AS jsonb),:key)
   ON CONFLICT(idempotency_key) WHERE idempotency_key IS NOT NULL DO NOTHING RETURNING id`,
   {replacements:{tenantId,userId:input.userId,destination:device.expo_push_token,payload:JSON.stringify(payload),key:`customer-order:${input.orderId}:${input.eventCode}:push:${device.device_id}`},
    type:QueryTypes.SELECT,transaction:tx});
  queued+=rows.length;
 }
 return queued;
}
async function getStore(tenantId:string,storeId:string){
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT s.id,s.code,s.currency_code,s.timezone,a.state_code,
   sf.delivery_enabled,sf.pickup_enabled,sf.minimum_order_minor,sf.status AS storefront_status,
   COALESCE(dp.show_in_marketplace,true) AS show_in_marketplace,
   COALESCE(dp.accepting_orders,true) AS accepting_orders
   FROM store.stores s JOIN commerce.storefronts sf ON sf.store_id=s.id AND sf.tenant_id=s.tenant_id
   LEFT JOIN commerce.store_discovery_profiles dp ON dp.store_id=s.id AND dp.tenant_id=s.tenant_id
   LEFT JOIN LATERAL(SELECT state_code FROM store.store_addresses
    WHERE tenant_id=s.tenant_id AND store_id=s.id AND address_type='registered' ORDER BY created_at LIMIT 1)a ON true
   WHERE s.tenant_id=:tenantId AND s.id=:storeId AND s.status='active' AND sf.status='published'
    AND COALESCE(dp.show_in_marketplace,true)=true`,
   {replacements:{tenantId,storeId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("ACTIVE_STORE_NOT_FOUND",404);
  if(!rows[0].accepting_orders)throw fail("STORE_NOT_ACCEPTING_ORDERS",409);
  return rows[0];
 });
}
export async function getOrCreateCart(tenantId:string,userId:string,input:{storeId:string;profile:{displayName:string;email?:string|null;phone?:string|null}}){
 const customer=await ensureCustomer(tenantId,userId,input.profile);
 if(customer.status!=="active")throw fail("CUSTOMER_ACCOUNT_NOT_ACTIVE",403);
 const store=await getStore(tenantId,input.storeId);
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`
   INSERT INTO commerce.carts(tenant_id,customer_id,store_id,currency_code,expires_at)
   VALUES(:tenantId,:customerId,:storeId,:currency,now()+interval '30 days')
   ON CONFLICT(tenant_id,customer_id,store_id) WHERE status='active'
   DO UPDATE SET updated_at=now(),expires_at=now()+interval '30 days'
   RETURNING id,status,currency_code AS "currencyCode",version,expires_at AS "expiresAt"`,
   {replacements:{tenantId,customerId:customer.id,storeId:input.storeId,currency:store.currency_code},type:QueryTypes.SELECT,transaction:tx});
  return {...rows[0],customer};
 });
}
export async function addCartLine(tenantId:string,userId:string,input:{cartId:string;variantId:string;quantity:string}){
 if(!/^\d{1,9}(\.\d{1,3})?$/.test(input.quantity)||Number(input.quantity)<=0)throw fail("INVALID_CART_QUANTITY",400);
 return withTenantTransaction(tenantId,async tx=>{
  const cart=await sequelize.query<any>(`SELECT id,store_id FROM commerce.carts WHERE tenant_id=:tenantId AND id=:cartId
   AND status='active' AND (expires_at IS NULL OR expires_at>now()) AND customer_id=(SELECT id FROM commerce.customers WHERE tenant_id=:tenantId AND user_id=:userId) FOR UPDATE`,
   {replacements:{tenantId,cartId:input.cartId,userId},type:QueryTypes.SELECT,transaction:tx});
  if(!cart.length)throw fail("ACTIVE_CART_NOT_FOUND",404);
  const count=await sequelize.query<any>(`SELECT count(*)::int AS count FROM commerce.cart_lines
   WHERE tenant_id=:tenantId AND cart_id=:cartId AND variant_id<>:variantId`,
   {replacements:{tenantId,cartId:input.cartId,variantId:input.variantId},type:QueryTypes.SELECT,transaction:tx});
  const exists=await sequelize.query<any>(`SELECT id FROM commerce.cart_lines
   WHERE tenant_id=:tenantId AND cart_id=:cartId AND variant_id=:variantId`,
   {replacements:{tenantId,cartId:input.cartId,variantId:input.variantId},type:QueryTypes.SELECT,transaction:tx});
  if(!exists.length&&Number(count[0].count)>=100)throw fail("CART_LINE_LIMIT_REACHED",400);
  const variant=await sequelize.query<any>(`SELECT v.id FROM catalogue.product_variants v
   JOIN catalogue.products p ON p.id=v.product_id AND p.tenant_id=v.tenant_id
   JOIN commerce.carts c ON c.store_id=:storeId AND c.tenant_id=v.tenant_id
   JOIN catalogue.tenant_assortments ta ON ta.tenant_id=p.tenant_id AND ta.product_id=p.id AND ta.is_enabled
   LEFT JOIN catalogue.store_assortments sa ON sa.tenant_id=p.tenant_id AND sa.product_id=p.id AND sa.store_id=c.store_id
   WHERE v.tenant_id=:tenantId AND v.id=:variantId AND v.status='active' AND p.status='active'
    AND c.id=:cartId AND c.status='active' AND COALESCE(sa.is_enabled,true)`,
   {replacements:{tenantId,variantId:input.variantId,storeId:cart[0].store_id,cartId:input.cartId},type:QueryTypes.SELECT,transaction:tx});
  if(!variant.length)throw fail("ACTIVE_VARIANT_NOT_FOUND",404);
  const rows=await sequelize.query<any>(`INSERT INTO commerce.cart_lines(tenant_id,cart_id,variant_id,quantity)
   VALUES(:tenantId,:cartId,:variantId,:quantity)
   ON CONFLICT(cart_id,variant_id) DO UPDATE SET quantity=EXCLUDED.quantity,updated_at=now()
   RETURNING id,variant_id AS "variantId",quantity::text`,
   {replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction:tx});
  await sequelize.query(`UPDATE commerce.carts SET version=version+1,updated_at=now() WHERE tenant_id=:tenantId AND id=:cartId`,
   {replacements:{tenantId,cartId:input.cartId},transaction:tx});
  return rows[0];
 });
}
export async function updateCartLine(tenantId:string,userId:string,input:{cartId:string;lineId:string;quantity:string|null}){
 if(input.quantity!==null&&(!/^\d{1,9}(\.\d{1,3})?$/.test(input.quantity)||Number(input.quantity)<=0))throw fail("INVALID_CART_QUANTITY",400);
 return withTenantTransaction(tenantId,async tx=>{
  const cart=await sequelize.query<any>(`SELECT id FROM commerce.carts WHERE tenant_id=:tenantId AND id=:cartId
   AND status='active' AND (expires_at IS NULL OR expires_at>now()) AND customer_id=(SELECT id FROM commerce.customers WHERE tenant_id=:tenantId AND user_id=:userId) FOR UPDATE`,
   {replacements:{tenantId,cartId:input.cartId,userId},type:QueryTypes.SELECT,transaction:tx});
  if(!cart.length)throw fail("ACTIVE_CART_NOT_FOUND",404);
  if(input.quantity===null)await sequelize.query(`DELETE FROM commerce.cart_lines WHERE tenant_id=:tenantId AND cart_id=:cartId AND id=:lineId`,
   {replacements:{tenantId,...input},transaction:tx});
  else await sequelize.query(`UPDATE commerce.cart_lines SET quantity=:quantity,updated_at=now()
   WHERE tenant_id=:tenantId AND cart_id=:cartId AND id=:lineId`,
   {replacements:{tenantId,...input},transaction:tx});
  await sequelize.query(`UPDATE commerce.carts SET version=version+1,updated_at=now() WHERE tenant_id=:tenantId AND id=:cartId`,
   {replacements:{tenantId,cartId:input.cartId},transaction:tx});
  return {updated:true};
 });
}
export async function getCart(tenantId:string,userId:string,cartId:string){
 return withTenantTransaction(tenantId,async tx=>{
  const carts=await sequelize.query<any>(`SELECT c.id,c.store_id AS "storeId",c.currency_code AS "currencyCode",
   c.version,c.status FROM commerce.carts c JOIN commerce.customers u ON u.id=c.customer_id AND u.tenant_id=c.tenant_id
   WHERE c.tenant_id=:tenantId AND c.id=:cartId AND u.user_id=:userId
    AND (c.expires_at IS NULL OR c.expires_at>now())`,
   {replacements:{tenantId,cartId,userId},type:QueryTypes.SELECT,transaction:tx});
  if(!carts.length)throw fail("CART_NOT_FOUND",404);
  const lines=await sequelize.query<any>(`SELECT l.id AS "lineId",l.variant_id AS "variantId",l.quantity::text,
   v.sku,v.variant_name AS "variantName",p.name AS "productName",p.id AS "productId"
   FROM commerce.cart_lines l JOIN catalogue.product_variants v ON v.id=l.variant_id AND v.tenant_id=l.tenant_id
   JOIN catalogue.products p ON p.id=v.product_id AND p.tenant_id=v.tenant_id
   WHERE l.tenant_id=:tenantId AND l.cart_id=:cartId ORDER BY p.name`,
   {replacements:{tenantId,cartId},type:QueryTypes.SELECT,transaction:tx});
  return {...carts[0],lines};
 });
}
async function findStockLocation(tenantId:string,storeId:string,variantIds:string[],quantities:string[]){
 return withTenantTransaction(tenantId,async tx=>{
  const candidates=await sequelize.query<any>(`SELECT w.id AS warehouse_id,l.id AS location_id
   FROM store.warehouses w JOIN inventory.stock_locations l ON l.warehouse_id=w.id AND l.tenant_id=w.tenant_id
   WHERE w.tenant_id=:tenantId AND w.store_id=:storeId AND w.status='active' AND l.status='active'
    AND l.location_type IN ('storage','dispatch')
   ORDER BY (l.location_type='dispatch') DESC,w.code,l.code`,
   {replacements:{tenantId,storeId},type:QueryTypes.SELECT,transaction:tx});
  for(const candidate of candidates){
   let complete=true;
   for(let i=0;i<variantIds.length;i++){
    const rows=await sequelize.query<any>(`SELECT on_hand-reserved-damaged-quarantined AS available
     FROM inventory.stock_balances WHERE tenant_id=:tenantId AND warehouse_id=:warehouseId
      AND location_id=:locationId AND variant_id=:variantId`,
     {replacements:{tenantId,warehouseId:candidate.warehouse_id,locationId:candidate.location_id,variantId:variantIds[i]},
      type:QueryTypes.SELECT,transaction:tx});
    if(!rows.length||Number(rows[0].available)<Number(quantities[i])){complete=false;break;}
   }
   if(complete)return candidate;
  }
  throw fail("INSUFFICIENT_STOCK_AT_SINGLE_FULFILMENT_LOCATION",409);
 });
}
export async function quoteCartDelivery(tenantId:string,userId:string,input:{
 cartId:string;address:Address;paymentMethod:"online"|"cash_on_delivery";deliverySlotId?:string|null;channel?:"ecommerce"|"marketplace";
}){
 const cart=await getCart(tenantId,userId,input.cartId);
 if(cart.status!=="active"||!cart.lines.length)throw fail("ACTIVE_NONEMPTY_CART_REQUIRED",409);
 const store=await getStore(tenantId,cart.storeId);
 if(!store.delivery_enabled)throw fail("STORE_DELIVERY_NOT_ENABLED",409);
 const destState=input.address.stateCode;
 let total=0n,tax=0n;
 for(const line of cart.lines){
  const quote=await quotePrice(tenantId,{variantId:line.variantId,quantity:line.quantity,channel:input.channel??"ecommerce",
   storeId:cart.storeId,stateCode:destState,supplyInterstate:destState!==store.state_code});
  if(String(quote.currency_code).trim()!==String(store.currency_code).trim())throw fail("STORE_PRICE_CURRENCY_MISMATCH",409);
  total+=BigInt(quote.total_minor);tax+=BigInt(quote.tax_minor);
 }
 const itemsSubtotal=total-tax;
 const delivery=await quoteDelivery(tenantId,cart.storeId,input.address,itemsSubtotal.toString(),
  input.paymentMethod==="cash_on_delivery",input.deliverySlotId??null);
 return {itemsSubtotalMinor:itemsSubtotal.toString(),deliveryFeeMinor:delivery.feeMinor,
  deliveryTaxableMinor:delivery.deliveryTaxableMinor,deliveryTaxMinor:delivery.deliveryTaxMinor,
  deliveryCgstMinor:delivery.deliveryCgstMinor,deliverySgstMinor:delivery.deliverySgstMinor,
  deliveryIgstMinor:delivery.deliveryIgstMinor,deliveryCessMinor:delivery.deliveryCessMinor,
  totalMinor:(total+BigInt(delivery.feeMinor)+BigInt(delivery.deliveryTaxMinor??"0")).toString(),currencyCode:String(store.currency_code).trim(),
  distanceKm:delivery.distanceKm,zoneId:delivery.zoneId,slotId:delivery.slotId,
  slotStartsAt:delivery.slotStartsAt,slotEndsAt:delivery.slotEndsAt,slotBookingRequired:delivery.slotBookingRequired};
}

export async function checkoutCart(tenantId:string,userId:string,input:{
 cartId:string;idempotencyKey:string;paymentMethod:"online"|"cash_on_delivery";providerCode?:string|null;marketplaceParentPayment?:boolean;
 fulfilmentMethod:"pickup"|"delivery";address?:Address|null;customerNote?:string|null;channel?:"ecommerce"|"marketplace";deliverySlotId?:string|null;promotionCode?:string|null;promotionCodes?:string[];loyaltyPointsToRedeem?:string|null;
 profile:{displayName:string;email?:string|null;phone?:string|null};
}){
 if(!/^[A-Za-z0-9._:-]{12,120}$/.test(input.idempotencyKey))throw fail("INVALID_IDEMPOTENCY_KEY",400);
 const existing=await withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT id,order_number,status,payment_status,total_minor
   FROM commerce.orders WHERE tenant_id=:tenantId AND idempotency_key=:key
    AND customer_id=(SELECT id FROM commerce.customers WHERE tenant_id=:tenantId AND user_id=:userId)`,
   {replacements:{tenantId,key:input.idempotencyKey,userId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length){
   const collision=await sequelize.query<any>(`SELECT id FROM commerce.orders WHERE tenant_id=:tenantId AND idempotency_key=:key`,
    {replacements:{tenantId,key:input.idempotencyKey},type:QueryTypes.SELECT,transaction:tx});
   if(collision.length)throw fail("IDEMPOTENCY_KEY_ALREADY_USED",409);
   return null;
  }
  const payments=await sequelize.query<any>(`SELECT id,provider_code AS "providerCode",amount_minor AS "amountMinor",
   currency_code AS "currencyCode",status FROM commerce.order_payments
   WHERE tenant_id=:tenantId AND order_id=:orderId`,
   {replacements:{tenantId,orderId:rows[0].id},type:QueryTypes.SELECT,transaction:tx});
  return {replayed:true,order:rows[0],payment:payments[0]??null};
 });
 if(existing)return existing;
 if(input.paymentMethod==="cash_on_delivery"&&input.fulfilmentMethod==="pickup")throw fail("CASH_ON_DELIVERY_REQUIRES_DELIVERY",400);
 if(input.fulfilmentMethod==="delivery"&&!input.address)throw fail("DELIVERY_ADDRESS_REQUIRED",400);
 const customer=await ensureCustomer(tenantId,userId,input.profile);
 if(customer.status!=="active")throw fail("CUSTOMER_ACCOUNT_NOT_ACTIVE",403);
 const cart=await getCart(tenantId,userId,input.cartId);
 if(cart.status!=="active"||!cart.lines.length)throw fail("ACTIVE_NONEMPTY_CART_REQUIRED",409);
 if(cart.lines.length>100)throw fail("CART_LINE_LIMIT_REACHED",400);
 const store=await getStore(tenantId,cart.storeId);
 if(input.fulfilmentMethod==="delivery"&&!store.delivery_enabled)throw fail("STORE_DELIVERY_NOT_ENABLED",409);
 if(input.fulfilmentMethod==="pickup"&&!store.pickup_enabled)throw fail("STORE_PICKUP_NOT_ENABLED",409);
 if(!store.state_code)throw fail("STORE_REGISTERED_STATE_NOT_CONFIGURED",409);
 if(input.fulfilmentMethod==="delivery"&&input.address!.countryCode&&input.address!.countryCode!=="IN")
  throw fail("UNSUPPORTED_DELIVERY_COUNTRY",400);
 const destState=input.fulfilmentMethod==="delivery"?input.address!.stateCode:store.state_code;
 const variantIds=cart.lines.map((l:any)=>l.variantId);
 const quantities=cart.lines.map((l:any)=>l.quantity);
 const location=await findStockLocation(tenantId,cart.storeId,variantIds,quantities);
 const priced=[];
 for(const line of cart.lines){
  const quote=await quotePrice(tenantId,{variantId:line.variantId,quantity:line.quantity,channel:"ecommerce",
   storeId:cart.storeId,stateCode:destState,supplyInterstate:destState!==store.state_code});
  if(String(quote.currency_code).trim()!==String(store.currency_code).trim())
   throw fail("STORE_PRICE_CURRENCY_MISMATCH",409);
  priced.push({line,quote});
 }
 const currency=String(store.currency_code).trim();
 let total=priced.reduce((sum,x)=>sum+BigInt(x.quote.total_minor),0n);
 let tax=priced.reduce((sum,x)=>sum+BigInt(x.quote.tax_minor),0n);
 let subtotal=total-tax;
 const originalSubtotal=subtotal;
 const promoCodes=[...new Set([...(input.promotionCodes??[]),...(input.promotionCode?[input.promotionCode]:[])].map(x=>x.trim()).filter(Boolean).sort((a,b)=>a.localeCompare(b)))];
 if(promoCodes.length>3)throw fail("MAXIMUM_THREE_PROMOTION_CODES",400);
 const promotionsApplied:Array<{promotion:any;discount:bigint}>=[];
 const lineDiscounts=priced.map(()=>0n);
 const lineTaxableDiscounts=priced.map(()=>0n);
 for(const code of promoCodes){
  const productSubtotals:Record<string,string>={};
  for(let i=0;i<priced.length;i++){const item=priced[i],id=item.line.productId,basis=BigInt(item.quote.is_tax_inclusive?item.quote.total_minor:item.quote.taxable_minor)-lineDiscounts[i];productSubtotals[id]=(BigInt(productSubtotals[id]??"0")+basis).toString();}
  const promotionBasis=Object.values(productSubtotals).reduce((sum,value)=>sum+BigInt(value),0n);
  const promotion=await evaluatePromotion(tenantId,{code,channel:input.channel??"ecommerce",subtotalMinor:promotionBasis.toString(),productIds:cart.lines.map((l:any)=>l.productId),productSubtotals,customerId:customer.id});
  if(promotionsApplied.length&&(promotion.stackingMode!=="stackable"||promotionsApplied.some(x=>x.promotion.stackingMode!=="stackable")))throw fail("PROMOTION_COMBINATION_NOT_ALLOWED",409);
  const eligibleIndexes=priced.map((item,index)=>promotion.eligibleProductIds.includes(item.line.productId)?index:-1).filter(index=>index>=0);
  const bases=eligibleIndexes.map(index=>BigInt(priced[index].quote.is_tax_inclusive?priced[index].quote.total_minor:priced[index].quote.taxable_minor)-lineDiscounts[index]);
  const eligibleBase=bases.reduce((sum,value)=>sum+value,0n);
  if(eligibleBase<=0n)throw fail("PROMOTION_NOT_APPLICABLE_TO_PRODUCTS",409);
  let remaining=BigInt(promotion.discountMinor),allocated=0n;
  eligibleIndexes.forEach((index,position)=>{const share=position===eligibleIndexes.length-1?remaining-allocated:(BigInt(promotion.discountMinor)*bases[position]/eligibleBase);allocated+=share;lineDiscounts[index]+=share;});
  promotionsApplied.push({promotion,discount:BigInt(promotion.discountMinor)});
 }
 let loyaltyRedemption:{points:string;discountMinor:string}|null=null;
 if(input.loyaltyPointsToRedeem){
  const quote=await getLoyaltyRedemptionQuote(tenantId,cart.storeId,customer.id,input.loyaltyPointsToRedeem);
  const requested=BigInt(quote.discountMinor);
  const bases=priced.map((item,index)=>{
   const base=BigInt(item.quote.is_tax_inclusive?item.quote.total_minor:item.quote.taxable_minor)-lineDiscounts[index];
   return base>0n?base:0n;
  });
  const eligibleBase=bases.reduce((sum,value)=>sum+value,0n);
  if(requested<=0n||requested>eligibleBase)throw fail("LOYALTY_REDEMPTION_EXCEEDS_CART_SUBTOTAL",409);
  let allocated=0n;
  const eligible=bases.map((base,index)=>base>0n?index:-1).filter(index=>index>=0);
  eligible.forEach((index,position)=>{
   const share=position===eligible.length-1?requested-allocated:requested*bases[index]/eligibleBase;
   lineDiscounts[index]+=share;allocated+=share;
  });
  loyaltyRedemption={points:quote.points,discountMinor:quote.discountMinor};
 }
 for(let index=0;index<priced.length;index++){
  const item=priced[index],q=item.quote,share=lineDiscounts[index];if(share===0n)continue;
  const base=BigInt(q.is_tax_inclusive?q.total_minor:q.taxable_minor),discountedBase=base-share;
  const rate=(q.igst_bps>0?BigInt(q.igst_bps):BigInt(q.cgst_bps)+BigInt(q.sgst_bps))+BigInt(q.cess_bps);
  const taxable=q.is_tax_inclusive?(discountedBase*10000n/(10000n+rate)):discountedBase;
  const cgst=q.igst_bps>0?0n:(taxable*BigInt(q.cgst_bps)/10000n),sgst=q.igst_bps>0?0n:(taxable*BigInt(q.sgst_bps)/10000n);
  const igst=q.igst_bps>0?(taxable*BigInt(q.igst_bps)/10000n):0n,cess=taxable*BigInt(q.cess_bps)/10000n;
  let newTax=cgst+sgst+igst+cess;if(q.is_tax_inclusive){newTax=discountedBase-taxable;const residual=newTax-(cgst+sgst+igst+cess);if(q.cess_bps>0)q.cess_minor=(cess+residual).toString();else if(q.igst_bps>0)q.igst_minor=(igst+residual).toString();else q.sgst_minor=(sgst+residual).toString();}
  lineTaxableDiscounts[index]=BigInt(q.taxable_minor)-taxable;
  q.taxable_minor=taxable.toString();q.cgst_minor=cgst.toString();q.sgst_minor=q.is_tax_inclusive&&q.cess_bps===0&&q.igst_bps===0?(sgst+(newTax-(cgst+sgst+igst+cess))).toString():sgst.toString();q.igst_minor=q.is_tax_inclusive&&q.igst_bps>0?(igst+(newTax-(cgst+sgst+igst+cess))).toString():igst.toString();q.cess_minor=q.is_tax_inclusive&&q.cess_bps>0?(cess+(newTax-(cgst+sgst+igst+cess))).toString():cess.toString();q.tax_minor=newTax.toString();q.total_minor=(q.is_tax_inclusive?discountedBase:taxable+newTax).toString();
 }
 total=priced.reduce((sum,x)=>sum+BigInt(x.quote.total_minor),0n);tax=priced.reduce((sum,x)=>sum+BigInt(x.quote.tax_minor),0n);subtotal=total-tax;
 const discount=originalSubtotal-subtotal;
 const deliveryQuote=input.fulfilmentMethod==="delivery"
  ? await quoteDelivery(tenantId,cart.storeId,input.address!,subtotal.toString(),input.paymentMethod==="cash_on_delivery",input.deliverySlotId??null)
  : null;
 const deliveryFee=BigInt(deliveryQuote?.feeMinor??"0");
 const deliveryTax=BigInt(deliveryQuote?.deliveryTaxMinor??"0");
 const deliveryTaxable=BigInt(deliveryQuote?.deliveryTaxableMinor??"0");
 const deliveryCgst=BigInt(deliveryQuote?.deliveryCgstMinor??"0");
 const deliverySgst=BigInt(deliveryQuote?.deliverySgstMinor??"0");
 const deliveryIgst=BigInt(deliveryQuote?.deliveryIgstMinor??"0");
 const deliveryCess=BigInt(deliveryQuote?.deliveryCessMinor??"0");
 const orderTotal=total+deliveryFee+deliveryTax;
 if(total<BigInt(store.minimum_order_minor??"0"))throw fail("MINIMUM_ORDER_NOT_MET",400);
 const orderIdempotency=input.idempotencyKey;
 const order=await withTenantTransaction(tenantId,async tx=>{
  await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:lockKey,0))",
   {replacements:{lockKey:`${tenantId}:commerce:${orderIdempotency}`},transaction:tx});
  const prior=await sequelize.query<any>(`SELECT id,order_number,status,payment_status,total_minor
   FROM commerce.orders WHERE tenant_id=:tenantId AND idempotency_key=:key
    AND customer_id=(SELECT id FROM commerce.customers WHERE tenant_id=:tenantId AND user_id=:userId)`,
   {replacements:{tenantId,key:orderIdempotency,userId},type:QueryTypes.SELECT,transaction:tx});
  if(!prior.length){
   const collision=await sequelize.query<any>(`SELECT id FROM commerce.orders WHERE tenant_id=:tenantId AND idempotency_key=:key`,
    {replacements:{tenantId,key:orderIdempotency},type:QueryTypes.SELECT,transaction:tx});
   if(collision.length)throw fail("IDEMPOTENCY_KEY_ALREADY_USED",409);
  }
  if(prior.length){
   const payments=await sequelize.query<any>(`SELECT id,provider_code AS "providerCode",amount_minor AS "amountMinor",
    currency_code AS "currencyCode",status FROM commerce.order_payments
    WHERE tenant_id=:tenantId AND order_id=:orderId`,
    {replacements:{tenantId,orderId:prior[0].id},type:QueryTypes.SELECT,transaction:tx});
   return {replayed:true,order:prior[0],payment:payments[0]??null};
  }
  const lockedCart=await sequelize.query<any>(`SELECT id,version FROM commerce.carts
   WHERE tenant_id=:tenantId AND id=:cartId AND customer_id=:customerId AND status='active'
    AND (expires_at IS NULL OR expires_at>now()) FOR UPDATE`,
   {replacements:{tenantId,cartId:cart.id,customerId:customer.id},type:QueryTypes.SELECT,transaction:tx});
  if(!lockedCart.length)throw fail("CART_ALREADY_CONVERTED_OR_NOT_ACTIVE",409);
  if(Number(lockedCart[0].version)!==Number(cart.version))throw fail("CART_CHANGED_RETRY_CHECKOUT",409);
  for(const applied of promotionsApplied){
   await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:key,0))",{replacements:{key:`${tenantId}:promotion:${applied.promotion.promotionId}`},transaction:tx});
   const guard=await sequelize.query<any>(`SELECT p.usage_limit,p.max_per_customer,((SELECT count(*) FROM pricing.promotion_customer_redemptions r WHERE r.tenant_id=p.tenant_id AND r.promotion_id=p.id AND r.order_id IS NOT NULL)+(SELECT count(*) FROM billing.promotion_redemptions br WHERE br.tenant_id=p.tenant_id AND br.promotion_id=p.id))::int AS used,(SELECT count(*)::int FROM pricing.promotion_customer_redemptions r WHERE r.tenant_id=p.tenant_id AND r.promotion_id=p.id AND r.customer_id=:customerId) AS customer_used FROM pricing.promotions p WHERE p.tenant_id=:tenantId AND p.id=:promotionId AND p.status='active' AND p.valid_from<=now() AND (p.valid_to IS NULL OR p.valid_to>now()) FOR UPDATE`,{replacements:{tenantId,promotionId:applied.promotion.promotionId,customerId:customer.id},type:QueryTypes.SELECT,transaction:tx});
   if(!guard.length||(guard[0].usage_limit!==null&&Number(guard[0].used)>=Number(guard[0].usage_limit))||(guard[0].max_per_customer!==null&&Number(guard[0].customer_used)>=Number(guard[0].max_per_customer)))throw fail("PROMOTION_USAGE_LIMIT_REACHED",409);
  }
  const sequence=await sequelize.query<any>(`INSERT INTO commerce.orders(tenant_id,order_number,customer_id,store_id,
    warehouse_id,stock_location_id,cart_id,channel,fulfilment_method,status,payment_status,payment_method,currency_code,
    subtotal_minor,tax_minor,delivery_fee_minor,delivery_taxable_minor,delivery_tax_minor,delivery_cgst_minor,delivery_sgst_minor,delivery_igst_minor,delivery_cess_minor,
    total_minor,discount_minor,promotion_id,promotion_code,customer_note,address_snapshot,idempotency_key,expires_at)
   SELECT :tenantId,:orderNumber,:customerId,:storeId,:warehouseId,:locationId,:cartId,:channel,:fulfilment,
    :status,:paymentStatus,:paymentMethod,:currency,:subtotal,:tax,:deliveryFee,:deliveryTaxable,:deliveryTax,:deliveryCgst,:deliverySgst,:deliveryIgst,:deliveryCess,:total,:discount,:promotionId,:promotionCode,:note,:address,:key,
    CASE WHEN :paymentMethod='online' THEN now()+interval '20 minutes' ELSE NULL END
   RETURNING id,order_number,status,payment_status,total_minor`,
   {replacements:{tenantId,orderNumber:`${store.code}-${new Date().toISOString().replace(/\D/g,"").slice(0,14)}-${randomUUID().slice(0,6).toUpperCase()}`,
    customerId:customer.id,storeId:cart.storeId,warehouseId:location.warehouse_id,locationId:location.location_id,
    cartId:cart.id,channel:input.channel??"ecommerce",fulfilment:input.fulfilmentMethod,status:input.paymentMethod==="online"?"awaiting_payment":"confirmed",
    paymentStatus:input.paymentMethod==="online"?"pending":"pending_cod",paymentMethod:input.paymentMethod,currency,
    subtotal:(subtotal+discount).toString(),tax:tax.toString(),deliveryFee:deliveryFee.toString(),
    deliveryTaxable:deliveryTaxable.toString(),deliveryTax:deliveryTax.toString(),deliveryCgst:deliveryCgst.toString(),
    deliverySgst:deliverySgst.toString(),deliveryIgst:deliveryIgst.toString(),deliveryCess:deliveryCess.toString(),
    total:orderTotal.toString(),discount:discount.toString(),promotionId:promotionsApplied[0]?.promotion.promotionId??null,promotionCode:promotionsApplied.map(x=>x.promotion.couponCode??x.promotion.code).join(",")||null,
    note:input.customerNote??null,address:input.address?JSON.stringify(input.address):null,key:orderIdempotency},
    type:QueryTypes.SELECT,transaction:tx});
  const created=sequence[0];
  if(loyaltyRedemption)await consumeLoyaltyPointsForOrderInTransaction(tx,tenantId,cart.storeId,customer.id,created.id,loyaltyRedemption.points,loyaltyRedemption.discountMinor);
  for(const applied of promotionsApplied await sequelize.query(`INSERT INTO pricing.promotion_customer_redemptions(tenant_id,promotion_id,customer_id,order_id,discount_minor) VALUES(:tenantId,:promotionId,:customerId,:orderId,:discount)`,{replacements:{tenantId,promotionId:applied.promotion.promotionId,customerId:customer.id,orderId:created.id,discount:applied.discount.toString()},transaction:tx});
  for(let i=0;i<priced.length;i++){
   const {line,quote}=priced[i];
   await sequelize.query(`INSERT INTO commerce.order_lines(tenant_id,order_id,line_number,variant_id,sku,product_name,
    quantity,unit_price_minor,discount_minor,hsn_sac_code,hsn_sac_source,taxable_minor,cgst_bps,sgst_bps,igst_bps,cess_bps,cgst_minor,sgst_minor,igst_minor,cess_minor,tax_minor,total_minor)
    VALUES(:tenantId,:orderId,:number,:variantId,:sku,:name,:quantity,:unit,:discount,:hsnSacCode,:hsnSacSource,:taxable,:cgstBps,:sgstBps,:igstBps,:cessBps,
    :cgst,:sgst,:igst,:cess,:tax,:total)`,
    {replacements:{tenantId,orderId:created.id,number:i+1,variantId:line.variantId,sku:quote.sku,name:quote.product_name,
     quantity:line.quantity,unit:quote.selling_price_minor,discount:lineTaxableDiscounts[i].toString(),hsnSacCode:quote.hsn_sac_code??null,hsnSacSource:quote.hsn_sac_code?"catalogue_snapshot":"unclassified",taxable:quote.taxable_minor,cgstBps:quote.cgst_bps,
     sgstBps:quote.sgst_bps,igstBps:quote.igst_bps,cessBps:quote.cess_bps,cgst:quote.cgst_minor,
     sgst:quote.sgst_minor,igst:quote.igst_minor,cess:quote.cess_minor,tax:quote.tax_minor,total:quote.total_minor},transaction:tx});
   const reserved=await sequelize.query<any>(`UPDATE inventory.stock_balances
    SET reserved=reserved+:quantity::numeric,version=version+1,updated_at=now()
    WHERE tenant_id=:tenantId AND warehouse_id=:warehouseId AND location_id=:locationId AND variant_id=:variantId
     AND on_hand-reserved-damaged-quarantined>=:quantity::numeric
    RETURNING on_hand::text,reserved::text`,
    {replacements:{tenantId,warehouseId:location.warehouse_id,locationId:location.location_id,
     variantId:line.variantId,quantity:line.quantity},type:QueryTypes.SELECT,transaction:tx});
   if(!reserved.length)throw fail("STOCK_CHANGED_DURING_CHECKOUT",409);
   await sequelize.query(`INSERT INTO commerce.order_reservations(tenant_id,order_id,warehouse_id,location_id,variant_id,quantity,expires_at)
    VALUES(:tenantId,:orderId,:warehouseId,:locationId,:variantId,:quantity,
     CASE WHEN :paymentMethod='online' THEN now()+interval '20 minutes' ELSE NULL END)`,
    {replacements:{tenantId,orderId:created.id,warehouseId:location.warehouse_id,locationId:location.location_id,
     variantId:line.variantId,quantity:line.quantity,paymentMethod:input.paymentMethod},transaction:tx});
   const batchPolicy=await sequelize.query<any>(`SELECT batch_tracking,require_expiry FROM inventory.variant_batch_policies
    WHERE tenant_id=:tenantId AND variant_id=:variantId`,{replacements:{tenantId,variantId:line.variantId},type:QueryTypes.SELECT,transaction:tx});
   if(batchPolicy[0]?.batch_tracking){
    const batches=await sequelize.query<any>(`SELECT bs.batch_id,b.batch_code,b.expiry_date,
     GREATEST(0,bs.on_hand-bs.reserved-bs.damaged-bs.quarantined)::text available
     FROM inventory.batch_stock_balances bs JOIN inventory.batches b ON b.id=bs.batch_id AND b.tenant_id=bs.tenant_id
     WHERE bs.tenant_id=:tenantId AND bs.warehouse_id=:warehouseId AND bs.location_id=:locationId AND bs.variant_id=:variantId
      AND b.status='active' AND (b.expiry_date IS NULL OR b.expiry_date>=CURRENT_DATE)
      AND (NOT :requireExpiry OR b.expiry_date IS NOT NULL) AND bs.on_hand>bs.reserved+bs.damaged+bs.quarantined
     ORDER BY b.expiry_date ASC NULLS LAST,b.received_date,b.batch_code FOR UPDATE OF bs`,
     {replacements:{tenantId,warehouseId:location.warehouse_id,locationId:location.location_id,variantId:line.variantId,requireExpiry:Boolean(batchPolicy[0].require_expiry)},type:QueryTypes.SELECT,transaction:tx});
    let remaining=Number(line.quantity),batchIndex=0;
    for(const batch of batches){if(remaining<=0)break;const take=Math.min(remaining,Number(batch.available));if(take<=0)continue;
     await sequelize.query(`UPDATE inventory.batch_stock_balances SET reserved=reserved+:q::numeric,updated_at=now()
      WHERE tenant_id=:tenantId AND batch_id=:batchId AND location_id=:locationId`,
      {replacements:{tenantId,batchId:batch.batch_id,locationId:location.location_id,q:take.toFixed(3)},transaction:tx});
     await sequelize.query(`INSERT INTO inventory.stock_reservations(tenant_id,warehouse_id,location_id,variant_id,batch_id,reference_type,reference_id,quantity,expires_at)
      VALUES(:tenantId,:warehouseId,:locationId,:variantId,:batchId,'ecommerce_order',:orderId,:quantity,
       CASE WHEN :paymentMethod='online' THEN now()+interval '20 minutes' ELSE NULL END)`,
      {replacements:{tenantId,warehouseId:location.warehouse_id,locationId:location.location_id,variantId:line.variantId,batchId:batch.batch_id,
       orderId:created.id,quantity:take.toFixed(3),paymentMethod:input.paymentMethod},transaction:tx});
     await sequelize.query(`INSERT INTO inventory.stock_movements(tenant_id,warehouse_id,location_id,variant_id,batch_id,movement_type,quantity_delta,on_hand_after,reserved_after,
      reference_type,reference_id,idempotency_key,notes,request_fingerprint)
      VALUES(:tenantId,:warehouseId,:locationId,:variantId,:batchId,'reserve',0,:onHand,:reserved,'ecommerce_order',:orderId,:key,'Ecommerce FEFO batch reservation',:fingerprint)`,
      {replacements:{tenantId,warehouseId:location.warehouse_id,locationId:location.location_id,variantId:line.variantId,batchId:batch.batch_id,
       onHand:reserved[0].on_hand,reserved:reserved[0].reserved,orderId:created.id,key:`order:${created.id}:reserve:${i+1}:${batchIndex++}`,
       fingerprint:hash(JSON.stringify({operation:"order_batch_reserve",orderId:created.id,variantId:line.variantId,batchId:batch.batch_id,quantity:take}))},transaction:tx});
     await reserveSerialUnitsInTransaction(tenantId,tx,{variantId:line.variantId,warehouseId:location.warehouse_id,locationId:location.location_id,
      batchId:batch.batch_id,quantity:take.toFixed(3),referenceType:"ecommerce_order",referenceId:created.id,idempotencyKey:`order:${created.id}:reserve:${i+1}:${batchIndex}:serial`,actorUserId:userId});
     remaining-=take;
    }
    if(remaining>0)throw fail("INSUFFICIENT_FEFO_BATCH_STOCK",409);
   }else{
    await sequelize.query(`INSERT INTO inventory.stock_movements(tenant_id,warehouse_id,location_id,variant_id,movement_type,
     quantity_delta,on_hand_after,reserved_after,reference_type,reference_id,idempotency_key,notes,request_fingerprint)
     VALUES(:tenantId,:warehouseId,:locationId,:variantId,'reserve',0,:onHand,:reserved,'ecommerce_order',:orderId,:key,
      'Ecommerce checkout reservation',:fingerprint)`,
     {replacements:{tenantId,warehouseId:location.warehouse_id,locationId:location.location_id,variantId:line.variantId,
      onHand:reserved[0].on_hand,reserved:reserved[0].reserved,orderId:created.id,key:`order:${created.id}:reserve:${i+1}`,
      fingerprint:hash(JSON.stringify({operation:"order_reserve",orderId:created.id,locationId:location.location_id,
        variantId:line.variantId,quantity:line.quantity}))},transaction:tx});
    await reserveSerialUnitsInTransaction(tenantId,tx,{variantId:line.variantId,warehouseId:location.warehouse_id,locationId:location.location_id,
     batchId:null,quantity:line.quantity,referenceType:"ecommerce_order",referenceId:created.id,idempotencyKey:`order:${created.id}:reserve:${i+1}:serial`,actorUserId:userId});
   }
  }
  let payment=null;
  if(input.paymentMethod==="online"&&input.marketplaceParentPayment){
   if(input.channel!=="marketplace")throw fail("MARKETPLACE_PARENT_PAYMENT_FLAG_NOT_ALLOWED",400);
  }else if(input.paymentMethod==="online"){
   const provider=input.providerCode?.trim();
   if(!provider)throw fail("PAYMENT_PROVIDER_REQUIRED",400);
   const pay=await sequelize.query<any>(`INSERT INTO commerce.order_payments(tenant_id,order_id,provider_code,amount_minor,currency_code,idempotency_key)
    VALUES(:tenantId,:orderId,:provider,:amount,:currency,:key)
    RETURNING id,provider_code AS "providerCode",amount_minor AS "amountMinor",currency_code AS "currencyCode",status`,
    {replacements:{tenantId,orderId:created.id,provider,amount:orderTotal.toString(),currency,key:hash(`${orderIdempotency}:payment`)},type:QueryTypes.SELECT,transaction:tx});
   payment=pay[0];
  }
  const delivery=deliveryQuote?await reserveDeliveryInTransaction(tx,tenantId,cart.storeId,created.id,input.address!,deliveryQuote,userId):null;
  await sequelize.query(`UPDATE commerce.carts SET status='converted',version=version+1,updated_at=now()
   WHERE tenant_id=:tenantId AND id=:cartId`,{replacements:{tenantId,cartId:cart.id},transaction:tx});
  await sequelize.query(`INSERT INTO commerce.order_events(tenant_id,order_id,event_type,to_status,actor_user_id,metadata)
   VALUES(:tenantId,:orderId,'order_placed',:status,:userId,:metadata)`,
   {replacements:{tenantId,orderId:created.id,status:created.status,userId,metadata:JSON.stringify({paymentMethod:input.paymentMethod,fulfilmentMethod:input.fulfilmentMethod})},transaction:tx});
  await queueCustomerOrderNotificationInTransaction(tx,tenantId,{userId,customerId:customer.id,orderId:created.id,
   orderNumber:created.order_number,status:created.status,totalMinor:orderTotal.toString(),currencyCode:currency,eventCode:"placed"});
  return {replayed:false,order:created,payment,delivery};
 });
 return order;
}
export async function createCommercePaymentSession(tenantId:string,userId:string,paymentId:string,config:{
 adapterUrl:string;providerCode:string;secret:string;returnUrl:string;callbackUrl:string;allowedCheckoutOrigins:string[];
}){
 const claim=await withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT p.id,p.provider_code,p.amount_minor,p.currency_code,p.status,
   p.provider_session_id,p.checkout_url,p.session_expires_at,p.session_attempt,p.session_request_started_at,
   p.session_retry_after,o.id AS order_id,o.order_number,o.status AS order_status,o.expires_at AS order_expires_at,c.display_name,c.email,c.phone,t.slug AS tenant_slug,s.code AS store_code,sf.slug AS storefront_slug
   FROM commerce.order_payments p JOIN commerce.orders o ON o.id=p.order_id AND o.tenant_id=p.tenant_id
   JOIN commerce.customers c ON c.id=o.customer_id AND c.tenant_id=o.tenant_id
   JOIN tenant.tenants t ON t.id=o.tenant_id
   JOIN store.stores s ON s.id=o.store_id AND s.tenant_id=o.tenant_id
   JOIN commerce.storefronts sf ON sf.store_id=o.store_id AND sf.tenant_id=o.tenant_id
   WHERE p.tenant_id=:tenantId AND p.id=:paymentId AND c.user_id=:userId FOR UPDATE OF p,o`,
   {replacements:{tenantId,paymentId,userId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("ORDER_PAYMENT_NOT_FOUND",404);
  const payment=rows[0];
  if(payment.provider_code!==config.providerCode)throw fail("PAYMENT_PROVIDER_NOT_CONFIGURED_FOR_ORDER",409);
  if(payment.status!=="pending"||payment.order_status!=="awaiting_payment")throw fail("ORDER_PAYMENT_NOT_PENDING",409);
  if(payment.order_expires_at&&new Date(payment.order_expires_at).getTime()<=Date.now())throw fail("ORDER_PAYMENT_DEADLINE_EXCEEDED",409);
  if(payment.provider_session_id&&payment.checkout_url&&payment.session_expires_at&&new Date(payment.session_expires_at).getTime()>Date.now()+15000)
   return {replayed:true,payment,attempt:Number(payment.session_attempt??1)};
  let providerReferenceAttempt=Number(payment.session_attempt??0)+1;
  if(payment.session_request_started_at){
   if(Date.now()-new Date(payment.session_request_started_at).getTime()<30000)
    throw fail("PAYMENT_SESSION_REQUEST_IN_PROGRESS",409);
   providerReferenceAttempt=Number(payment.session_attempt??0);
   await sequelize.query(`UPDATE commerce.order_payment_session_attempts SET status='failed',
    error_code='SESSION_REQUEST_LEASE_EXPIRED',completed_at=now(),updated_at=now()
    WHERE tenant_id=:tenantId AND payment_id=:paymentId AND attempt_number=:attempt AND status='requesting'`,
    {replacements:{tenantId,paymentId,attempt:Number(payment.session_attempt??0)},transaction:tx});
  }
  if(payment.session_retry_after&&new Date(payment.session_retry_after).getTime()>Date.now())
   throw fail("PAYMENT_SESSION_RETRY_COOLDOWN",429);
  if(payment.provider_session_id)await sequelize.query(`UPDATE commerce.order_payment_session_attempts SET status='expired',updated_at=now()
   WHERE tenant_id=:tenantId AND payment_id=:paymentId AND attempt_number=:attempt AND status='ready'`,
   {replacements:{tenantId,paymentId,attempt:Number(payment.session_attempt??1)},transaction:tx});
  const attempt=Number(payment.session_attempt??0)+1;
  const idempotencyKey="commerce-payment-session:"+paymentId+":"+attempt;
  await sequelize.query(`UPDATE commerce.order_payments SET session_attempt=:attempt,provider_session_id=NULL,
   checkout_url=NULL,session_expires_at=NULL,session_request_started_at=now(),session_retry_after=NULL,
   session_last_error_code=NULL,updated_at=now() WHERE tenant_id=:tenantId AND id=:paymentId`,
   {replacements:{tenantId,paymentId,attempt},transaction:tx});
  await sequelize.query(`INSERT INTO commerce.order_payment_session_attempts
   (tenant_id,payment_id,attempt_number,status,idempotency_key,started_at)
   VALUES(:tenantId,:paymentId,:attempt,'requesting',:idempotencyKey,now())`,
   {replacements:{tenantId,paymentId,attempt,idempotencyKey},transaction:tx});
  return {replayed:false,payment,attempt,providerReferenceAttempt};
 });
 if(claim.replayed){const p=claim.payment;return {paymentId,providerCode:p.provider_code,
  providerSessionId:p.provider_session_id,checkoutUrl:p.checkout_url,expiresAt:p.session_expires_at,
  attempt:claim.attempt,replayed:true};}
 const payment=claim.payment,attempt=claim.attempt,providerReferenceAttempt=claim.providerReferenceAttempt??claim.attempt,idempotencyKey="commerce-payment-session:"+paymentId+":"+attempt;
 const failAttempt=async(code:string,statusCode=502):Promise<never>=>{
  await withTenantTransaction(tenantId,async tx=>{
   await sequelize.query(`UPDATE commerce.order_payments SET session_request_started_at=NULL,
    session_retry_after=now()+interval '15 seconds',session_last_error_code=:code,updated_at=now()
    WHERE tenant_id=:tenantId AND id=:paymentId AND session_attempt=:attempt AND status='pending'`,
    {replacements:{tenantId,paymentId,attempt,code},transaction:tx});
   await sequelize.query(`UPDATE commerce.order_payment_session_attempts SET status='failed',error_code=:code,
    completed_at=now(),updated_at=now() WHERE tenant_id=:tenantId AND payment_id=:paymentId
    AND attempt_number=:attempt AND status='requesting'`,
    {replacements:{tenantId,paymentId,attempt,code},transaction:tx});
  });
  throw fail(code,statusCode);
 };
 const returnUrl=new URL(config.returnUrl),isRazorpayDirect=payment.provider_code==="razorpay"&&!config.adapterUrl;
 if(isRazorpayDirect){
  if(!payment.tenant_slug||!payment.storefront_slug||!payment.store_code)throw fail("RAZORPAY_STOREFRONT_RETURN_CONTEXT_MISSING",409);
  returnUrl.pathname="/"+[payment.tenant_slug,payment.storefront_slug,payment.store_code].map((v:string)=>encodeURIComponent(v)).join("/");
  returnUrl.search="";returnUrl.hash="";
 }
 returnUrl.searchParams.set("payment_id",paymentId);returnUrl.searchParams.set("order_id",payment.order_id);
 let result:any;
 if(isRazorpayDirect){
  const referenceId=paymentId.replace(/-/g,"").slice(0,32)+"-"+providerReferenceAttempt;
  const linkInput={keyId:process.env.RAZORPAY_KEY_ID??"",keySecret:config.secret,tenantId,paymentId,referenceId,
   orderId:payment.order_id,orderNumber:payment.order_number,amountMinor:String(payment.amount_minor),
   currencyCode:String(payment.currency_code).trim(),customerName:String(payment.display_name??"Customer"),
   customerEmail:payment.email??null,customerPhone:payment.phone??null,returnUrl:returnUrl.toString(),
   callbackUrl:config.callbackUrl,idempotencyKey};
  try{result=await createRazorpayPaymentLink(linkInput);}
  catch(error:any){
   if(error?.message==="RAZORPAY_PAYMENT_LINK_REFERENCE_EXPIRED"&&providerReferenceAttempt!==attempt){
    const retryReferenceId=paymentId.replace(/-/g,"").slice(0,32)+"-"+attempt;
    try{result=await createRazorpayPaymentLink({...linkInput,referenceId:retryReferenceId});}
    catch(retryError:any){
     if(retryError?.message==="RAZORPAY_PAYMENT_LINK_OUTCOME_UNKNOWN")throw fail("RAZORPAY_PAYMENT_LINK_OUTCOME_UNKNOWN",503);
     return failAttempt(String(retryError?.message??"RAZORPAY_PAYMENT_LINK_CREATE_FAILED"),Number(retryError?.statusCode??502));
    }
   }else{
    if(error?.message==="RAZORPAY_PAYMENT_LINK_OUTCOME_UNKNOWN")throw fail("RAZORPAY_PAYMENT_LINK_OUTCOME_UNKNOWN",503);
    return failAttempt(String(error?.message??"RAZORPAY_PAYMENT_LINK_CREATE_FAILED"),Number(error?.statusCode??502));
   }
  }
 }else{
  const payload={tenantId,paymentId,orderId:payment.order_id,orderNumber:payment.order_number,
   providerCode:payment.provider_code,amountMinor:String(payment.amount_minor),currencyCode:String(payment.currency_code).trim(),
   customer:{email:payment.email??null,phone:payment.phone??null},returnUrl:returnUrl.toString(),callbackUrl:config.callbackUrl};
  const raw=JSON.stringify(payload),signature=createHmac("sha256",config.secret).update(raw).digest("hex");
  let response:Response;
  try{response=await fetch(config.adapterUrl,{method:"POST",headers:{"content-type":"application/json","x-payment-signature":signature,
   "idempotency-key":idempotencyKey},body:raw,signal:AbortSignal.timeout(10000)});}
  catch{return failAttempt("PAYMENT_SESSION_ADAPTER_UNAVAILABLE",502);}
  if(!response.ok)return failAttempt("PAYMENT_SESSION_ADAPTER_REJECTED",502);
  try{result=await response.json();}catch{return failAttempt("PAYMENT_SESSION_ADAPTER_INVALID_RESPONSE",502);}
 }
 const sessionId=typeof result?.sessionId==="string"?result.sessionId.trim():"";
 const checkoutUrl=typeof result?.checkoutUrl==="string"?result.checkoutUrl.trim():"";
 const expiresAt=typeof result?.expiresAt==="string"?result.expiresAt:"";
 let parsedUrl:URL,expiry:number;
 try{parsedUrl=new URL(checkoutUrl);expiry=Date.parse(expiresAt);}catch{return failAttempt("PAYMENT_SESSION_ADAPTER_INVALID_RESPONSE",502);}
 if(!sessionId||sessionId.length>200||parsedUrl.protocol!=="https:"||parsedUrl.username||parsedUrl.password||
  !config.allowedCheckoutOrigins.includes(parsedUrl.origin)||!Number.isFinite(expiry)||expiry<=Date.now()+15000||
  expiry>Date.now()+60*60*1000)return failAttempt("PAYMENT_SESSION_ADAPTER_INVALID_RESPONSE",502);
 const saved=await withTenantTransaction(tenantId,async tx=>{
  const locked=await sequelize.query<any>(`SELECT p.status,o.status AS order_status,o.expires_at AS order_expires_at,p.session_attempt
   FROM commerce.order_payments p JOIN commerce.orders o ON o.id=p.order_id AND o.tenant_id=p.tenant_id
   JOIN commerce.customers c ON c.id=o.customer_id AND c.tenant_id=o.tenant_id
   WHERE p.tenant_id=:tenantId AND p.id=:paymentId AND c.user_id=:userId FOR UPDATE OF p,o`,
   {replacements:{tenantId,paymentId,userId},type:QueryTypes.SELECT,transaction:tx});
  if(!locked.length)throw fail("ORDER_PAYMENT_NOT_FOUND",404);
  if(locked[0].status!=="pending"||locked[0].order_status!=="awaiting_payment")throw fail("ORDER_PAYMENT_NOT_PENDING",409);
  if(locked[0].order_expires_at&&new Date(locked[0].order_expires_at).getTime()<=Date.now())throw fail("ORDER_PAYMENT_DEADLINE_EXCEEDED",409);
  if(Number(locked[0].session_attempt)!==attempt)throw fail("PAYMENT_SESSION_ATTEMPT_SUPERSEDED",409);
  await sequelize.query(`UPDATE commerce.order_payments SET provider_session_id=:sessionId,checkout_url=:checkoutUrl,
   session_expires_at=:expiresAt,session_created_at=now(),session_request_started_at=NULL,session_retry_after=NULL,
   session_last_error_code=NULL,updated_at=now() WHERE tenant_id=:tenantId AND id=:paymentId
    AND session_attempt=:attempt AND status='pending'`,
   {replacements:{tenantId,paymentId,attempt,sessionId,checkoutUrl,expiresAt},transaction:tx});
  await sequelize.query(`UPDATE commerce.order_payment_session_attempts SET status='ready',
   provider_session_id=:sessionId,checkout_url=:checkoutUrl,expires_at=:expiresAt,completed_at=now(),updated_at=now()
   WHERE tenant_id=:tenantId AND payment_id=:paymentId AND attempt_number=:attempt AND status='requesting'`,
   {replacements:{tenantId,paymentId,attempt,sessionId,checkoutUrl,expiresAt},transaction:tx});
  return {providerSessionId:sessionId,checkoutUrl,expiresAt,attempt,replayed:false};
 });
 return {paymentId,providerCode:payment.provider_code,...saved};
}
export async function getCommercePaymentStatus(tenantId:string,userId:string,paymentId:string){
 const rows=await withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT p.id AS "paymentId",p.provider_code AS "providerCode",
  p.status AS "paymentStatus",p.amount_minor AS "amountMinor",p.currency_code AS "currencyCode",
  p.provider_session_id AS "providerSessionId",p.session_expires_at AS "sessionExpiresAt",
  p.session_attempt AS "sessionAttempt",p.session_retry_after AS "sessionRetryAfter",p.session_last_error_code AS "sessionLastErrorCode",
  o.id AS "orderId",o.order_number AS "orderNumber",o.status AS "orderStatus",o.payment_status AS "orderPaymentStatus",
  o.total_minor AS "orderTotalMinor"
  FROM commerce.order_payments p JOIN commerce.orders o ON o.id=p.order_id AND o.tenant_id=p.tenant_id
  JOIN commerce.customers c ON c.id=o.customer_id AND c.tenant_id=o.tenant_id
  WHERE p.tenant_id=:tenantId AND p.id=:paymentId AND c.user_id=:userId LIMIT 1`,
  {replacements:{tenantId,paymentId,userId},type:QueryTypes.SELECT,transaction:tx}));
 if(!rows.length)throw fail("ORDER_PAYMENT_NOT_FOUND",404);
 return rows[0];
}
export async function expirePendingCommercePayments(batchSize=50){
 const limit=Math.min(Math.max(Math.trunc(batchSize)||50,1),200);
 const tenants=await sequelize.query<any>("SELECT id FROM tenant.tenants WHERE status='active' ORDER BY id",{type:QueryTypes.SELECT});
 let expired=0,reconciled=0,deferred=0;
 for(const tenant of tenants){
  const candidates=await withTenantTransaction(tenant.id,tx=>sequelize.query<any>(`SELECT o.id AS "orderId",p.id AS "paymentId",p.provider_code AS "providerCode",p.provider_session_id AS "providerSessionId",
   p.amount_minor AS "amountMinor",p.currency_code AS "currencyCode",p.session_attempt AS "sessionAttempt"
   FROM commerce.orders o JOIN commerce.order_payments p ON p.order_id=o.id AND p.tenant_id=o.tenant_id
   WHERE o.tenant_id=:tenantId AND o.status='awaiting_payment' AND o.payment_method='online' AND o.expires_at IS NOT NULL AND o.expires_at<=now()
    AND p.status='pending' AND p.provider_code='razorpay' AND p.provider_session_id IS NOT NULL
    AND (p.session_retry_after IS NULL OR p.session_retry_after<=now())
   ORDER BY o.expires_at,o.id LIMIT :limit`,
   {replacements:{tenantId:tenant.id,limit},type:QueryTypes.SELECT,transaction:tx}));
  for(const payment of candidates){
   const keyId=process.env.RAZORPAY_KEY_ID,keySecret=process.env.RAZORPAY_KEY_SECRET;
   if(!keyId||!keySecret){
    await withTenantTransaction(tenant.id,tx=>sequelize.query("UPDATE commerce.order_payments SET session_retry_after=now()+interval '5 minutes',session_last_error_code='PAYMENT_EXPIRY_RECONCILIATION_CREDENTIALS_MISSING',updated_at=now() WHERE tenant_id=:tenantId AND id=:paymentId AND status='pending'",
     {replacements:{tenantId:tenant.id,paymentId:payment.paymentId},transaction:tx}));
    deferred++;continue;
   }
   try{
    const result=await cancelRazorpayPaymentLink({keyId,keySecret,paymentLinkId:payment.providerSessionId,tenantId:tenant.id,paymentId:payment.paymentId,orderId:payment.orderId,
     amountMinor:String(payment.amountMinor),currencyCode:String(payment.currencyCode),
     execute:async(_action,operation)=>operation({operationId:"commerce-expiry-reconcile:"+payment.paymentId+":"+payment.sessionAttempt})});
    if(result.status==="captured"&&result.providerReference&&result.providerEventId&&result.payloadHash){
     await confirmOrderPayment(tenant.id,{paymentId:payment.paymentId,providerCode:"razorpay",providerEventId:result.providerEventId,providerReference:result.providerReference,
      amountMinor:String(payment.amountMinor),currencyCode:String(payment.currencyCode),payloadHash:result.payloadHash,success:true,providerSessionId:payment.providerSessionId});
     reconciled++;continue;
    }
    if(result.status==="pending"){
     await withTenantTransaction(tenant.id,tx=>sequelize.query("UPDATE commerce.order_payments SET session_retry_after=now()+interval '2 minutes',session_last_error_code='PAYMENT_LINK_STILL_PENDING_AFTER_ORDER_DEADLINE',updated_at=now() WHERE tenant_id=:tenantId AND id=:paymentId AND status='pending'",
      {replacements:{tenantId:tenant.id,paymentId:payment.paymentId},transaction:tx}));
     deferred++;continue;
    }
    await withTenantTransaction(tenant.id,tx=>sequelize.query("UPDATE commerce.order_payments SET session_retry_after=NULL,session_last_error_code=NULL,updated_at=now() WHERE tenant_id=:tenantId AND id=:paymentId AND status='pending'",
     {replacements:{tenantId:tenant.id,paymentId:payment.paymentId},transaction:tx}));
   }catch(error:any){
    await withTenantTransaction(tenant.id,tx=>sequelize.query("UPDATE commerce.order_payments SET session_retry_after=now()+interval '5 minutes',session_last_error_code=:code,updated_at=now() WHERE tenant_id=:tenantId AND id=:paymentId AND status='pending'",
     {replacements:{tenantId:tenant.id,paymentId:payment.paymentId,code:String(error?.message??"PAYMENT_EXPIRY_RECONCILIATION_FAILED").slice(0,120)},transaction:tx}));
    deferred++;
   }
  }
  expired+=await withTenantTransaction(tenant.id,async tx=>{
   const rows=await sequelize.query<any>(`SELECT o.id AS "orderId",o.customer_id AS "customerId",o.order_number AS "orderNumber",
    o.total_minor AS "totalMinor",o.currency_code AS "currencyCode",c.user_id AS "userId",p.id AS "paymentId"
    FROM commerce.orders o JOIN commerce.order_payments p ON p.order_id=o.id AND p.tenant_id=o.tenant_id
    JOIN commerce.customers c ON c.id=o.customer_id AND c.tenant_id=o.tenant_id
    WHERE o.tenant_id=:tenantId AND o.status='awaiting_payment' AND o.payment_method='online'
     AND o.expires_at IS NOT NULL AND o.expires_at<=now() AND p.status='pending'
     AND (p.session_retry_after IS NULL OR p.session_retry_after<=now())
    ORDER BY o.expires_at,o.id LIMIT :limit FOR UPDATE OF o,p SKIP LOCKED`,
    {replacements:{tenantId:tenant.id,limit},type:QueryTypes.SELECT,transaction:tx});
   for(const row of rows){
    await releaseOrderReservations(tenant.id,tx,row.orderId);
    await sequelize.query(`UPDATE commerce.order_payments SET status='failed',session_request_started_at=NULL,
     session_retry_after=NULL,session_last_error_code='PAYMENT_ORDER_EXPIRED',updated_at=now()
     WHERE tenant_id=:tenantId AND id=:paymentId AND status='pending'`,
     {replacements:{tenantId:tenant.id,paymentId:row.paymentId},transaction:tx});
    await sequelize.query(`UPDATE commerce.order_payment_session_attempts SET status='expired',error_code='PAYMENT_ORDER_EXPIRED',
     completed_at=now(),updated_at=now() WHERE tenant_id=:tenantId AND payment_id=:paymentId AND status IN ('requesting','ready')`,
     {replacements:{tenantId:tenant.id,paymentId:row.paymentId},transaction:tx});
    await sequelize.query(`UPDATE commerce.orders SET status='payment_failed',payment_status='failed',updated_at=now()
     WHERE tenant_id=:tenantId AND id=:orderId AND status='awaiting_payment'`,
     {replacements:{tenantId:tenant.id,orderId:row.orderId},transaction:tx});
    await reverseLoyaltyRedemptionInTransaction(tx,tenant.id,row.orderId,"Online payment expired after provider reconciliation");
    await sequelize.query(`INSERT INTO commerce.order_events(tenant_id,order_id,event_type,from_status,to_status,metadata)
     VALUES(:tenantId,:orderId,'payment_expired','awaiting_payment','payment_failed',:metadata)`,
     {replacements:{tenantId:tenant.id,orderId:row.orderId,metadata:JSON.stringify({paymentId:row.paymentId,reason:'ORDER_PAYMENT_DEADLINE_EXCEEDED',providerReconciled:true})},transaction:tx});
    await queueCustomerOrderNotificationInTransaction(tx,tenant.id,{userId:row.userId,customerId:row.customerId,
     orderId:row.orderId,orderNumber:row.orderNumber,status:'payment_failed',totalMinor:String(row.totalMinor),
     currencyCode:String(row.currencyCode).trim(),eventCode:'payment-expired'});
   }
   return rows.length;
  });
 }
 return {expired,reconciled,deferred};
}

export async function confirmOrderPayment(tenantId:string,input:{
 paymentId:string;providerCode:string;providerEventId:string;providerReference:string;amountMinor:string;currencyCode:string;payloadHash:string;success:boolean;providerSessionId?:string;
}){
 return withTenantTransaction(tenantId,async tx=>{
  const payments=await sequelize.query<any>(`SELECT p.*,o.id AS order_id,o.customer_id,u.user_id AS user_id,o.order_number,o.status AS order_status,o.total_minor,o.currency_code AS order_currency
   FROM commerce.order_payments p JOIN commerce.orders o ON o.id=p.order_id AND o.tenant_id=p.tenant_id
   JOIN commerce.customers u ON u.id=o.customer_id AND u.tenant_id=o.tenant_id
   WHERE p.tenant_id=:tenantId AND p.id=:paymentId FOR UPDATE OF p,o`,
   {replacements:{tenantId,paymentId:input.paymentId},type:QueryTypes.SELECT,transaction:tx});
  if(!payments.length)throw fail("ORDER_PAYMENT_NOT_FOUND",404);
  const p=payments[0];
  if(input.providerSessionId&&p.provider_session_id!==input.providerSessionId)throw fail("ORDER_PAYMENT_PROVIDER_SESSION_MISMATCH",409);
  if(p.status==="confirmed")return {replayed:true,orderStatus:p.order_status,paymentStatus:"paid"};
  if(!["pending","failed"].includes(p.status)||p.provider_code!==input.providerCode)
   throw fail("ORDER_PAYMENT_NOT_CONFIRMABLE");
  if(String(p.amount_minor)!==input.amountMinor||String(p.currency_code).trim()!==input.currencyCode.toUpperCase())
   throw fail("ORDER_PAYMENT_AMOUNT_OR_CURRENCY_MISMATCH");
  const lateSuccess=input.success&&p.order_status!=="awaiting_payment";
  if(input.success){
   const byReference=await sequelize.query<any>(`SELECT id FROM commerce.order_payment_events
    WHERE tenant_id=:tenantId AND payment_id=:paymentId AND provider_code=:provider
     AND provider_reference=:reference AND event_type='payment_confirmed' LIMIT 1`,
    {replacements:{tenantId,paymentId:input.paymentId,provider:input.providerCode,reference:input.providerReference},
     type:QueryTypes.SELECT,transaction:tx});
   if(byReference.length)return {replayed:true,orderStatus:p.order_status,paymentStatus:p.status};
  }
  const event=await sequelize.query<any>(`INSERT INTO commerce.order_payment_events(tenant_id,payment_id,provider_code,
   provider_event_id,provider_reference,event_type,payload_hash)
   VALUES(:tenantId,:paymentId,:provider,:eventId,:reference,:type,:hash)
   ON CONFLICT(tenant_id,provider_code,provider_event_id) DO NOTHING RETURNING id`,
   {replacements:{tenantId,paymentId:input.paymentId,provider:input.providerCode,eventId:input.providerEventId,
    reference:input.providerReference,type:input.success?"payment_confirmed":"payment_failed",hash:input.payloadHash},
    type:QueryTypes.SELECT,transaction:tx});
  if(!event.length){
   const prior=await sequelize.query<any>(`SELECT payload_hash FROM commerce.order_payment_events
    WHERE tenant_id=:tenantId AND provider_code=:provider AND provider_event_id=:eventId LIMIT 1`,
    {replacements:{tenantId,provider:input.providerCode,eventId:input.providerEventId},type:QueryTypes.SELECT,transaction:tx});
   if(prior.length&&prior[0].payload_hash===input.payloadHash)return {replayed:true,orderStatus:p.order_status,paymentStatus:p.payment_status};
   throw fail(prior.length?"ORDER_PAYMENT_EVENT_ID_COLLISION":"ORDER_PAYMENT_EVENT_ALREADY_PROCESSED",409);
  }
  if(lateSuccess){
   await sequelize.query(`UPDATE commerce.order_payments SET status='confirmed',provider_reference=:reference,updated_at=now()
    WHERE tenant_id=:tenantId AND id=:paymentId`,
    {replacements:{tenantId,paymentId:input.paymentId,reference:input.providerReference},transaction:tx});
   await sequelize.query(`UPDATE commerce.orders SET payment_status='paid',updated_at=now()
    WHERE tenant_id=:tenantId AND id=:orderId`,
    {replacements:{tenantId,orderId:p.order_id},transaction:tx});
   await sequelize.query(`INSERT INTO commerce.order_events(tenant_id,order_id,event_type,from_status,to_status,metadata)
    VALUES(:tenantId,:orderId,'late_payment_after_order_closed',:status,:status,:metadata)`,
    {replacements:{tenantId,orderId:p.order_id,status:p.order_status,
     metadata:JSON.stringify({provider:input.providerCode,requiresRefundReview:true})},transaction:tx});
   return {replayed:false,orderStatus:p.order_status,paymentStatus:"paid",requiresRefundReview:true};
  }
  if(p.order_status!=="awaiting_payment"&&!input.success){
   await sequelize.query(`UPDATE commerce.order_payments SET status='failed',provider_reference=:reference,updated_at=now()
    WHERE tenant_id=:tenantId AND id=:paymentId`,
    {replacements:{tenantId,paymentId:input.paymentId,reference:input.providerReference},transaction:tx});
   if(p.payment_status==="pending")await sequelize.query(`UPDATE commerce.orders SET payment_status='failed',updated_at=now()
    WHERE tenant_id=:tenantId AND id=:orderId`,
    {replacements:{tenantId,orderId:p.order_id},transaction:tx});
   await sequelize.query(`INSERT INTO commerce.order_events(tenant_id,order_id,event_type,from_status,to_status,metadata)
    VALUES(:tenantId,:orderId,'late_payment_failure_after_order_closed',:status,:status,:metadata)`,
    {replacements:{tenantId,orderId:p.order_id,status:p.order_status,
     metadata:JSON.stringify({provider:input.providerCode})},transaction:tx});
   return {replayed:false,orderStatus:p.order_status,paymentStatus:p.payment_status==="pending"?"failed":p.payment_status};
  }
  if(p.order_status!=="awaiting_payment")throw fail("ORDER_PAYMENT_NOT_CONFIRMABLE");
  if(input.success){
   await sequelize.query(`UPDATE commerce.order_payments SET status='confirmed',provider_reference=:reference,updated_at=now()
    WHERE tenant_id=:tenantId AND id=:paymentId`,
    {replacements:{tenantId,paymentId:input.paymentId,reference:input.providerReference},transaction:tx});
   await sequelize.query(`UPDATE commerce.orders SET status='confirmed',payment_status='paid',updated_at=now()
    WHERE tenant_id=:tenantId AND id=:orderId AND status='awaiting_payment'`,
    {replacements:{tenantId,orderId:p.order_id},transaction:tx});
   await sequelize.query(`UPDATE commerce.order_reservations SET expires_at=NULL,updated_at=now()
    WHERE tenant_id=:tenantId AND order_id=:orderId AND status='active'`,
    {replacements:{tenantId,orderId:p.order_id},transaction:tx});
   await sequelize.query(`INSERT INTO commerce.order_events(tenant_id,order_id,event_type,from_status,to_status,metadata)
    VALUES(:tenantId,:orderId,'payment_confirmed',:fromStatus,'confirmed',:metadata)`,
    {replacements:{tenantId,orderId:p.order_id,fromStatus:p.order_status,metadata:JSON.stringify({provider:input.providerCode})},transaction:tx});
   await queueCustomerOrderNotificationInTransaction(tx,tenantId,{userId:p.user_id,customerId:p.customer_id,orderId:p.order_id,
    orderNumber:p.order_number,status:"confirmed",totalMinor:String(p.total_minor),currencyCode:String(p.order_currency).trim(),eventCode:"payment-confirmed"});
   return {replayed:false,orderStatus:"confirmed",paymentStatus:"paid"};
  }
  await sequelize.query(`UPDATE commerce.order_payments SET status='failed',provider_reference=:reference,updated_at=now()
   WHERE tenant_id=:tenantId AND id=:paymentId`,
   {replacements:{tenantId,paymentId:input.paymentId,reference:input.providerReference},transaction:tx});
  await releaseOrderReservations(tenantId,tx,p.order_id);
  await sequelize.query(`UPDATE commerce.orders SET status='payment_failed',payment_status='failed',updated_at=now()
   WHERE tenant_id=:tenantId AND id=:orderId AND status='awaiting_payment'`,
   {replacements:{tenantId,orderId:p.order_id},transaction:tx});
  await sequelize.query(`INSERT INTO commerce.order_events(tenant_id,order_id,event_type,from_status,to_status)
   VALUES(:tenantId,:orderId,'payment_failed',:fromStatus,'payment_failed')`,
   {replacements:{tenantId,orderId:p.order_id,fromStatus:p.order_status},transaction:tx});
  await queueCustomerOrderNotificationInTransaction(tx,tenantId,{userId:p.user_id,customerId:p.customer_id,orderId:p.order_id,
   orderNumber:p.order_number,status:"payment_failed",totalMinor:String(p.total_minor),currencyCode:String(p.order_currency).trim(),eventCode:"payment-failed"});
  return {replayed:false,orderStatus:"payment_failed",paymentStatus:"failed"};
 });
}
export async function releaseOrderReservations(tenantId:string,tx:any,orderId:string){
 const reservations=await sequelize.query<any>(`SELECT * FROM commerce.order_reservations
  WHERE tenant_id=:tenantId AND order_id=:orderId AND status='active' FOR UPDATE`,
  {replacements:{tenantId,orderId},type:QueryTypes.SELECT,transaction:tx});
 for(const res of reservations){
  const balances=await sequelize.query<any>(`UPDATE inventory.stock_balances SET reserved=reserved-:quantity::numeric,
   version=version+1,updated_at=now() WHERE tenant_id=:tenantId AND warehouse_id=:warehouseId
   AND location_id=:locationId AND variant_id=:variantId AND reserved>=:quantity::numeric
   RETURNING on_hand::text,reserved::text`,
   {replacements:{tenantId,warehouseId:res.warehouse_id,locationId:res.location_id,variantId:res.variant_id,quantity:res.quantity},type:QueryTypes.SELECT,transaction:tx});
  if(!balances.length)throw fail("ORDER_RESERVATION_BALANCE_MISMATCH");
  const batchReservations=await sequelize.query<any>(`SELECT id,batch_id,quantity::text FROM inventory.stock_reservations
   WHERE tenant_id=:tenantId AND reference_type='ecommerce_order' AND reference_id=:orderId AND location_id=:locationId
    AND variant_id=:variantId AND status='active' AND batch_id IS NOT NULL FOR UPDATE`,
   {replacements:{tenantId,orderId,locationId:res.location_id,variantId:res.variant_id},type:QueryTypes.SELECT,transaction:tx});
  for(const br of batchReservations){
   const bb=await sequelize.query<any>(`UPDATE inventory.batch_stock_balances SET reserved=reserved-:q::numeric,updated_at=now()
    WHERE tenant_id=:tenantId AND batch_id=:batchId AND location_id=:locationId AND reserved>=:q::numeric RETURNING id`,
    {replacements:{tenantId,batchId:br.batch_id,locationId:res.location_id,q:br.quantity},type:QueryTypes.SELECT,transaction:tx});
   if(!bb.length)throw fail("ORDER_BATCH_RESERVATION_MISMATCH");
   await sequelize.query(`UPDATE inventory.stock_reservations SET status='released',updated_at=now() WHERE tenant_id=:tenantId AND id=:id`,
    {replacements:{tenantId,id:br.id},transaction:tx});
   await sequelize.query(`INSERT INTO inventory.stock_movements(tenant_id,warehouse_id,location_id,variant_id,batch_id,movement_type,quantity_delta,on_hand_after,reserved_after,
    reference_type,reference_id,idempotency_key,notes,request_fingerprint)
    VALUES(:tenantId,:warehouseId,:locationId,:variantId,:batchId,'release',0,:onHand,:reserved,'ecommerce_order',:orderId,:key,
     'Ecommerce batch reservation released',:fingerprint)`,
    {replacements:{tenantId,warehouseId:res.warehouse_id,locationId:res.location_id,variantId:res.variant_id,batchId:br.batch_id,onHand:balances[0].on_hand,reserved:balances[0].reserved,
     orderId,key:`order:${orderId}:release:${br.id}`,fingerprint:hash(JSON.stringify({operation:"order_batch_release",orderId,reservationId:br.id,quantity:br.quantity}))},transaction:tx});
  }
  await releaseSerialUnitsInTransaction(tenantId,tx,{variantId:res.variant_id,referenceType:"ecommerce_order",referenceId:orderId,
   idempotencyKey:`order:${orderId}:release:${res.id}:serial`,quantity:res.quantity});
  await sequelize.query(`UPDATE commerce.order_reservations SET status='released',updated_at=now() WHERE tenant_id=:tenantId AND id=:id`,
   {replacements:{tenantId,id:res.id},transaction:tx});
  if(!batchReservations.length)await sequelize.query(`INSERT INTO inventory.stock_movements(tenant_id,warehouse_id,location_id,variant_id,movement_type,
   quantity_delta,on_hand_after,reserved_after,reference_type,reference_id,idempotency_key,notes,request_fingerprint)
   VALUES(:tenantId,:warehouseId,:locationId,:variantId,'release',0,:onHand,:reserved,'ecommerce_order',:orderId,:key,
    'Ecommerce order reservation released',:fingerprint)`,
   {replacements:{tenantId,warehouseId:res.warehouse_id,locationId:res.location_id,variantId:res.variant_id,
    onHand:balances[0].on_hand,reserved:balances[0].reserved,orderId,key:`order:${orderId}:release:${res.id}`,
    fingerprint:hash(JSON.stringify({operation:"order_reservation_release",orderId,reservationId:res.id,quantity:res.quantity}))},transaction:tx});
 }
}

export async function cancelOrder(tenantId:string,userId:string,orderId:string){
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT o.id,o.status,o.payment_status,o.customer_id,o.order_number,o.total_minor,o.currency_code
   FROM commerce.orders o JOIN commerce.customers c ON c.id=o.customer_id AND c.tenant_id=o.tenant_id
   WHERE o.tenant_id=:tenantId AND o.id=:orderId AND c.user_id=:userId FOR UPDATE`,
   {replacements:{tenantId,orderId,userId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("ORDER_NOT_FOUND",404);
  const o=rows[0];
  if(!["awaiting_payment","confirmed"].includes(o.status)||o.payment_status==="paid")
   throw fail("ORDER_NOT_CANCELLABLE_CONTACT_STORE");
  await releaseOrderReservations(tenantId,tx,orderId);
  await cancelDeliveryInTransaction(tx,tenantId,orderId,userId);
  await sequelize.query(`UPDATE commerce.orders SET status='cancelled',updated_at=now() WHERE tenant_id=:tenantId AND id=:orderId`,
   {replacements:{tenantId,orderId},transaction:tx});
  await reverseLoyaltyRedemptionInTransaction(tx,tenantId,orderId,"Customer cancelled unpaid order");
  await sequelize.query(`INSERT INTO commerce.order_events(tenant_id,order_id,event_type,from_status,to_status,actor_user_id)
   VALUES(:tenantId,:orderId,'customer_cancelled',:fromStatus,'cancelled',:userId)`,
   {replacements:{tenantId,orderId,fromStatus:o.status,userId},transaction:tx});
  await queueCustomerOrderNotificationInTransaction(tx,tenantId,{userId,customerId:o.customer_id,orderId,
   orderNumber:o.order_number,status:"cancelled",totalMinor:String(o.total_minor),currencyCode:String(o.currency_code).trim(),eventCode:"customer-cancelled"});
  return {id:orderId,status:"cancelled"};
 });
}
export async function listCustomerOrders(tenantId:string,userId:string){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT o.id,o.order_number AS "orderNumber",o.status,
  o.payment_status AS "paymentStatus",o.fulfilment_method AS "fulfilmentMethod",o.total_minor AS "totalMinor",
  o.currency_code AS "currencyCode",o.placed_at AS "placedAt",s.name AS "storeName"
  FROM commerce.orders o JOIN commerce.customers c ON c.id=o.customer_id AND c.tenant_id=o.tenant_id
  JOIN store.stores s ON s.id=o.store_id AND s.tenant_id=o.tenant_id
  WHERE o.tenant_id=:tenantId AND c.user_id=:userId ORDER BY o.placed_at DESC LIMIT 100`,
  {replacements:{tenantId,userId},type:QueryTypes.SELECT,transaction:tx}));
}
export async function getCustomerOrder(tenantId:string,userId:string,orderId:string){
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT o.*,s.name AS store_name FROM commerce.orders o
   JOIN commerce.customers c ON c.id=o.customer_id AND c.tenant_id=o.tenant_id
   JOIN store.stores s ON s.id=o.store_id AND s.tenant_id=o.tenant_id
   WHERE o.tenant_id=:tenantId AND o.id=:orderId AND c.user_id=:userId`,
   {replacements:{tenantId,orderId,userId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("ORDER_NOT_FOUND",404);
  const lines=await sequelize.query<any>(`SELECT id,variant_id,line_number,sku,product_name,quantity::text,unit_price_minor,
   taxable_minor,tax_minor,total_minor FROM commerce.order_lines WHERE tenant_id=:tenantId AND order_id=:orderId ORDER BY line_number`,
   {replacements:{tenantId,orderId},type:QueryTypes.SELECT,transaction:tx});
  const events=await sequelize.query<any>(`SELECT event_type,from_status,to_status,occurred_at
   FROM commerce.order_events WHERE tenant_id=:tenantId AND order_id=:orderId ORDER BY occurred_at`,
   {replacements:{tenantId,orderId},type:QueryTypes.SELECT,transaction:tx});
  const deliveryRows=await sequelize.query<any>(`SELECT d.id,d.status,d.tracking_code AS "trackingCode",
   d.delivery_fee_minor AS "deliveryFeeMinor",d.delivery_taxable_minor AS "deliveryTaxableMinor",
   d.delivery_tax_minor AS "deliveryTaxMinor",d.delivery_cgst_minor AS "deliveryCgstMinor",
   d.delivery_sgst_minor AS "deliverySgstMinor",d.delivery_igst_minor AS "deliveryIgstMinor",
   d.delivery_cess_minor AS "deliveryCessMinor",d.distance_km AS "distanceKm",d.assigned_driver_user_id AS "driverUserId",
   d.created_at AS "createdAt",d.delivered_at AS "deliveredAt",sl.starts_at AS "slotStartsAt",sl.ends_at AS "slotEndsAt"
   FROM delivery.deliveries d LEFT JOIN delivery.delivery_slots sl ON sl.id=d.slot_id
   WHERE d.tenant_id=:tenantId AND d.order_id=:orderId`,
   {replacements:{tenantId,orderId},type:QueryTypes.SELECT,transaction:tx});
  let delivery=null;
  if(deliveryRows.length){
   const deliveryEvents=await sequelize.query<any>(`SELECT event_type,to_status,note,occurred_at AS "occurredAt"
    FROM delivery.delivery_events WHERE tenant_id=:tenantId AND delivery_id=:deliveryId ORDER BY occurred_at`,
    {replacements:{tenantId,deliveryId:deliveryRows[0].id},type:QueryTypes.SELECT,transaction:tx});
   const carrierRows=await sequelize.query<any>(`SELECT carrier_code AS "carrierCode",status AS "carrierBookingStatus",provider_status AS "providerStatus",
     tracking_code AS "carrierTrackingCode",courier_name AS "courierName",pickup_requested_at AS "pickupRequestedAt"
    FROM delivery.carrier_shipments WHERE tenant_id=:tenantId AND delivery_id=:deliveryId ORDER BY updated_at DESC,id DESC LIMIT 1`,
    {replacements:{tenantId,deliveryId:deliveryRows[0].id},type:QueryTypes.SELECT,transaction:tx});
   const publicCarrierEvents=carrierRows.length?await sequelize.query<any>(`SELECT event_type AS "eventType",to_status AS "status",note,occurred_at AS "occurredAt"
    FROM delivery.delivery_events WHERE tenant_id=:tenantId AND delivery_id=:deliveryId
    AND event_type='carrier_status_update' ORDER BY occurred_at DESC LIMIT 100`,
    {replacements:{tenantId,deliveryId:deliveryRows[0].id},type:QueryTypes.SELECT,transaction:tx}):[];
   delivery={...deliveryRows[0],...(carrierRows[0]??{}),events:deliveryEvents,carrierEvents:publicCarrierEvents};
  }
  return {order:rows[0],lines,events,delivery};
 });
}
export async function listStoreOrders(tenantId:string,storeId:string,status?:string){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT o.id,o.order_number AS "orderNumber",o.status,
  o.payment_status AS "paymentStatus",o.payment_method AS "paymentMethod",o.fulfilment_method AS "fulfilmentMethod",
  o.total_minor AS "totalMinor",o.currency_code AS "currencyCode",o.placed_at AS "placedAt",
  c.display_name AS "customerName",c.phone AS "customerPhone"
  FROM commerce.orders o JOIN commerce.customers c ON c.id=o.customer_id AND c.tenant_id=o.tenant_id
  WHERE o.tenant_id=:tenantId AND o.store_id=:storeId AND (:status IS NULL OR o.status=:status)
  ORDER BY o.placed_at DESC LIMIT 200`,
  {replacements:{tenantId,storeId,status:status??null},type:QueryTypes.SELECT,transaction:tx}));
}
export async function transitionStoreOrder(tenantId:string,storeId:string,actorUserId:string,orderId:string,status:"processing"|"ready_for_pickup"|"out_for_delivery"|"completed"|"cancelled"){
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT o.*,c.user_id AS customer_user_id FROM commerce.orders o
   JOIN commerce.customers c ON c.id=o.customer_id AND c.tenant_id=o.tenant_id
   WHERE o.tenant_id=:tenantId AND o.store_id=:storeId AND o.id=:orderId FOR UPDATE OF o`,{replacements:{tenantId,storeId,orderId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("ORDER_NOT_FOUND",404);
  const o=rows[0];
  const allowed:Record<string,string[]>={confirmed:["processing","cancelled"],processing:["ready_for_pickup","out_for_delivery","cancelled"],
   ready_for_pickup:["completed","cancelled"],out_for_delivery:["completed","cancelled"]};
  if(!allowed[o.status]?.includes(status))throw fail("INVALID_ORDER_STATUS_TRANSITION");
  if(o.fulfilment_method==="delivery"&&status==="ready_for_pickup")throw fail("DELIVERY_ORDER_CANNOT_BE_READY_FOR_PICKUP");
  if(o.fulfilment_method==="pickup"&&status==="out_for_delivery")throw fail("PICKUP_ORDER_CANNOT_BE_OUT_FOR_DELIVERY");
  if(status==="cancelled"){
   if(o.payment_status==="paid")throw fail("PAID_ORDER_REQUIRES_REFUND_BEFORE_CANCELLATION");
   await releaseOrderReservations(tenantId,tx,orderId);
   await cancelDeliveryInTransaction(tx,tenantId,orderId,actorUserId);
  }
  if(status==="completed"&&o.fulfilment_method==="delivery"){
   const delivery=await sequelize.query<any>(`SELECT status FROM delivery.deliveries
    WHERE tenant_id=:tenantId AND order_id=:orderId FOR UPDATE`,
    {replacements:{tenantId,orderId},type:QueryTypes.SELECT,transaction:tx});
   if(!delivery.length||delivery[0].status!=="delivered")throw fail("DELIVERY_MUST_BE_MARKED_DELIVERED_FIRST",409);
  }
  if(status==="completed"){
   const reservations=await sequelize.query<any>(`SELECT * FROM commerce.order_reservations
    WHERE tenant_id=:tenantId AND order_id=:orderId AND status='active' FOR UPDATE`,
    {replacements:{tenantId,orderId},type:QueryTypes.SELECT,transaction:tx});
   for(const res of reservations){
    const balance=await sequelize.query<any>(`UPDATE inventory.stock_balances SET on_hand=on_hand-:quantity::numeric,
     reserved=reserved-:quantity::numeric,version=version+1,updated_at=now()
     WHERE tenant_id=:tenantId AND warehouse_id=:warehouseId AND location_id=:locationId AND variant_id=:variantId
      AND on_hand>=:quantity::numeric AND reserved>=:quantity::numeric
     RETURNING on_hand::text,reserved::text`,
     {replacements:{tenantId,warehouseId:res.warehouse_id,locationId:res.location_id,variantId:res.variant_id,quantity:res.quantity},type:QueryTypes.SELECT,transaction:tx});
    if(!balance.length)throw fail("ORDER_RESERVATION_BALANCE_MISMATCH");
    const batchReservations=await sequelize.query<any>(`SELECT id,batch_id,quantity::text FROM inventory.stock_reservations
     WHERE tenant_id=:tenantId AND reference_type='ecommerce_order' AND reference_id=:orderId AND location_id=:locationId
      AND variant_id=:variantId AND status='active' AND batch_id IS NOT NULL ORDER BY id FOR UPDATE`,
     {replacements:{tenantId,orderId,locationId:res.location_id,variantId:res.variant_id},type:QueryTypes.SELECT,transaction:tx});
    await sequelize.query(`UPDATE commerce.order_reservations SET status='fulfilled',updated_at=now() WHERE tenant_id=:tenantId AND id=:id`,
     {replacements:{tenantId,id:res.id},transaction:tx});
    if(batchReservations.length){
     const allocated=batchReservations.reduce((sum:number,x:any)=>sum+Number(x.quantity),0);
     if(Math.abs(allocated-Number(res.quantity))>0.0005)throw fail("ORDER_BATCH_RESERVATION_QUANTITY_MISMATCH",409);
     for(let bi=0;bi<batchReservations.length;bi++){
      const br=batchReservations[bi];
      const batch=await sequelize.query<any>(`UPDATE inventory.batch_stock_balances SET on_hand=on_hand-:q::numeric,reserved=reserved-:q::numeric,updated_at=now()
       WHERE tenant_id=:tenantId AND batch_id=:batchId AND location_id=:locationId AND on_hand>=:q::numeric AND reserved>=:q::numeric RETURNING id`,
       {replacements:{tenantId,batchId:br.batch_id,locationId:res.location_id,q:br.quantity},type:QueryTypes.SELECT,transaction:tx});
      if(!batch.length)throw fail("ORDER_BATCH_RESERVATION_MISMATCH",409);
      await sequelize.query(`UPDATE inventory.stock_reservations SET status='fulfilled',updated_at=now() WHERE tenant_id=:tenantId AND id=:id`,
       {replacements:{tenantId,id:br.id},transaction:tx});
      await sequelize.query(`INSERT INTO inventory.stock_movements(tenant_id,warehouse_id,location_id,variant_id,batch_id,movement_type,quantity_delta,on_hand_after,reserved_after,
       reference_type,reference_id,idempotency_key,notes,actor_user_id,request_fingerprint)
       VALUES(:tenantId,:warehouseId,:locationId,:variantId,:batchId,'issue',-:quantity::numeric,:onHand,:reserved,'ecommerce_order',:orderId,:key,
        'Ecommerce batch fulfilled',:actor,:fingerprint)`,
       {replacements:{tenantId,warehouseId:res.warehouse_id,locationId:res.location_id,variantId:res.variant_id,batchId:br.batch_id,quantity:br.quantity,
        onHand:balance[0].on_hand,reserved:balance[0].reserved,orderId,key:`order:${orderId}:fulfill:${res.id}:${bi}`,actor:actorUserId,
        fingerprint:hash(JSON.stringify({operation:"order_batch_fulfil",orderId,reservationId:br.id,batchId:br.batch_id,quantity:br.quantity}))},transaction:tx});
     }
    }else{
     await sequelize.query(`INSERT INTO inventory.stock_movements(tenant_id,warehouse_id,location_id,variant_id,movement_type,
      quantity_delta,on_hand_after,reserved_after,reference_type,reference_id,idempotency_key,notes,actor_user_id,request_fingerprint)
      VALUES(:tenantId,:warehouseId,:locationId,:variantId,'issue',-:quantity::numeric,:onHand,:reserved,'ecommerce_order',:orderId,:key,
       'Ecommerce order fulfilled',:actor,:fingerprint)`,
      {replacements:{tenantId,warehouseId:res.warehouse_id,locationId:res.location_id,variantId:res.variant_id,quantity:res.quantity,onHand:balance[0].on_hand,
       reserved:balance[0].reserved,orderId,key:`order:${orderId}:fulfill:${res.id}`,actor:actorUserId,
       fingerprint:hash(JSON.stringify({operation:"order_reservation_fulfil",orderId,reservationId:res.id,quantity:res.quantity}))},transaction:tx});
    }
    await fulfillSerialUnitsInTransaction(tenantId,tx,{variantId:res.variant_id,referenceType:"ecommerce_order",referenceId:orderId,
     quantity:res.quantity,idempotencyKey:`order:${orderId}:fulfill:${res.id}:serial`,actorUserId,batchId:null});
   }
  }
  await sequelize.query(`UPDATE commerce.orders SET status=:status,
   payment_status=CASE WHEN :status='completed' AND payment_method='cash_on_delivery' THEN 'paid' ELSE payment_status END,
   updated_at=now() WHERE tenant_id=:tenantId AND id=:orderId`,
   {replacements:{tenantId,status,orderId},transaction:tx});
  if(status==="cancelled"&&o.payment_status!=="paid")await reverseLoyaltyRedemptionInTransaction(tx,tenantId,orderId,"Store cancelled unpaid order");
  await sequelize.query(`INSERT INTO commerce.order_events(tenant_id,order_id,event_type,from_status,to_status,actor_user_id)
   VALUES(:tenantId,:orderId,'store_status_changed',:fromStatus,:status,:actor)`,
   {replacements:{tenantId,orderId,fromStatus:o.status,status,actor:actorUserId},transaction:tx});
  if(status==="completed"&&(o.payment_status==="paid"||o.payment_method==="cash_on_delivery"))
   await enqueueFinancePostingInTransaction(tx,tenantId,"commerce_order",orderId,storeId);
  if(status==="completed"){
   await accrueLoyaltyForCompletedOrderInTransaction(tx,tenantId,storeId,orderId,o.customer_id);
  }
  await queueCustomerOrderNotificationInTransaction(tx,tenantId,{userId:o.customer_user_id,customerId:o.customer_id,orderId,
   orderNumber:o.order_number,status,totalMinor:String(o.total_minor),currencyCode:String(o.currency_code).trim(),eventCode:`store-status-${status}`});
  return {id:orderId,status};
 });
}
