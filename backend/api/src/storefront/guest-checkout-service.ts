import bcrypt from "bcryptjs";
import {createHash,createHmac,randomBytes,randomInt,randomUUID,timingSafeEqual} from "node:crypto";
import {QueryTypes} from "sequelize";
import {sequelize} from "../db/index.js";
import {withTenantTransaction} from "../tenancy/context.js";
import {getOrCreateCart,addCartLine,updateCartLine,getCart,checkoutCart,getCustomerOrder,cancelOrder,createCommercePaymentSession} from "../commerce/service.js";

const fail=(message:string,statusCode=409)=>Object.assign(new Error(message),{statusCode});
const pepper=()=>{const value=process.env.CONTACT_VERIFICATION_PEPPER;if(!value||value.length<32)throw fail("GUEST_CHECKOUT_VERIFICATION_NOT_CONFIGURED",503);return value;};
const digest=(value:string)=>createHmac("sha256",pepper()).update(value).digest("hex");
const tokenHash=(value:string)=>createHash("sha256").update(value).digest("hex");
const equal=(a:string,b:string)=>{const x=Buffer.from(a,"hex"),y=Buffer.from(b,"hex");return x.length===y.length&&timingSafeEqual(x,y);};
type GuestSession={id:string;userId:string;customerId:string;storeId:string;cartId:string|null;createdAccount:boolean;profile:{displayName:string;email:string|null;phone:string|null}};

export async function requestGuestCheckoutChallenge(tenantId:string,storeId:string,input:{
 channel:"email"|"sms";destination:string;displayName:string;
}){
 const destination=input.channel==="email"?input.destination.trim().toLowerCase():input.destination.trim();
 if(input.channel==="email"&&(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(destination)||destination.length>320))throw fail("INVALID_EMAIL_ADDRESS",400);
 if(input.channel==="sms"&&!/^\+[1-9]\d{7,14}$/.test(destination))throw fail("PHONE_MUST_BE_E164",400);
 const destinationFingerprint=digest("guest:"+input.channel+":"+destination);
 const challengeId=randomUUID(),code=String(randomInt(0,1_000_000)).padStart(6,"0"),codeHash=digest(challengeId+":"+code);
 return withTenantTransaction(tenantId,async tx=>{
  const stores=await sequelize.query<any>(`SELECT id FROM store.stores WHERE tenant_id=:tenantId AND id=:storeId AND status='active'`,
   {replacements:{tenantId,storeId},type:QueryTypes.SELECT,transaction:tx});
  if(!stores.length)throw fail("STOREFRONT_NOT_FOUND",404);
  const recent=await sequelize.query<any>(`SELECT count(*)::int AS count FROM commerce.guest_checkout_challenges
   WHERE tenant_id=:tenantId AND store_id=:storeId AND destination_fingerprint=:fingerprint
    AND created_at>now()-interval '1 hour'`,
   {replacements:{tenantId,storeId,fingerprint:destinationFingerprint},type:QueryTypes.SELECT,transaction:tx});
  if(Number(recent[0]?.count??0)>=5)throw fail("GUEST_VERIFICATION_RATE_LIMITED",429);
  await sequelize.query(`UPDATE commerce.guest_checkout_challenges SET consumed_at=now()
   WHERE tenant_id=:tenantId AND store_id=:storeId AND destination_fingerprint=:fingerprint AND consumed_at IS NULL`,
   {replacements:{tenantId,storeId,fingerprint:destinationFingerprint},transaction:tx});
  const rows=await sequelize.query<any>(`INSERT INTO commerce.guest_checkout_challenges
   (id,tenant_id,store_id,contact_channel,destination,destination_fingerprint,display_name,code_hash,expires_at)
   VALUES(:id,:tenantId,:storeId,:channel,:destination,:fingerprint,:displayName,:codeHash,now()+interval '10 minutes')
   RETURNING id,expires_at AS "expiresAt"`,
   {replacements:{id:challengeId,tenantId,storeId,channel:input.channel,destination,fingerprint:destinationFingerprint,
    displayName:input.displayName.trim(),codeHash},type:QueryTypes.SELECT,transaction:tx});
  await sequelize.query(`INSERT INTO identity.notification_outbox(tenant_id,channel,template_code,destination,payload,idempotency_key)
   VALUES(:tenantId,:channel,'GUEST_CHECKOUT_VERIFICATION',:destination,CAST(:payload AS jsonb),:key)
   ON CONFLICT(idempotency_key) WHERE idempotency_key IS NOT NULL DO NOTHING`,
   {replacements:{tenantId,channel:input.channel,destination,payload:JSON.stringify({verificationCode:code,expiresInMinutes:10}),
    key:"guest-checkout-verification:"+challengeId},transaction:tx});
  return {challengeId:rows[0].id,expiresAt:rows[0].expiresAt,deliveryQueued:true};
 });
}

export async function confirmGuestCheckoutChallenge(tenantId:string,storeId:string,input:{
 challengeId:string;code:string;allowTransactionalFallback:boolean;
}){
 const guestToken=randomBytes(32).toString("base64url");
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT id,contact_channel,destination,destination_fingerprint,display_name,code_hash,
   expires_at,attempts,consumed_at FROM commerce.guest_checkout_challenges
   WHERE tenant_id=:tenantId AND store_id=:storeId AND id=:id FOR UPDATE`,
   {replacements:{tenantId,storeId,id:input.challengeId},type:QueryTypes.SELECT,transaction:tx});
  const challenge=rows[0];
  if(!challenge)throw fail("GUEST_CHECKOUT_CHALLENGE_NOT_FOUND",404);
  if(challenge.consumed_at||Number(challenge.attempts)>=5||new Date(challenge.expires_at).getTime()<=Date.now())
   throw fail("GUEST_CHECKOUT_CHALLENGE_EXPIRED",410);
  if(!equal(digest(challenge.id+":"+input.code),challenge.code_hash)){
   await sequelize.query(`UPDATE commerce.guest_checkout_challenges SET attempts=attempts+1,
    consumed_at=CASE WHEN attempts+1>=5 THEN now() ELSE consumed_at END WHERE id=:id`,
    {replacements:{id:challenge.id},transaction:tx});
   return {verified:false,remainingAttempts:Math.max(0,4-Number(challenge.attempts))};
  }
  await sequelize.query(`UPDATE commerce.guest_checkout_challenges SET consumed_at=now(),attempts=attempts+1 WHERE id=:id`,
   {replacements:{id:challenge.id},transaction:tx});
  await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:key,0))",
   {replacements:{key:"guest-identity:"+challenge.destination_fingerprint},transaction:tx});
  const identityRows=challenge.contact_channel==="email"
   ? await sequelize.query<any>(`SELECT id,email,phone,display_name,status,password_setup_required FROM identity.users WHERE email=:destination FOR UPDATE`,
      {replacements:{destination:challenge.destination},type:QueryTypes.SELECT,transaction:tx})
   : await sequelize.query<any>(`SELECT id,email,phone,display_name,status,password_setup_required FROM identity.users WHERE phone=:destination FOR UPDATE`,
      {replacements:{destination:challenge.destination},type:QueryTypes.SELECT,transaction:tx});
  let user=identityRows[0];
  if(user&&user.status!=="active")throw fail("CUSTOMER_ACCOUNT_NOT_ACTIVE",403);
  if(user){
   const mfa=await sequelize.query<any>(`SELECT 1 FROM identity.user_mfa WHERE user_id=:userId AND enabled_at IS NOT NULL LIMIT 1`,
    {replacements:{userId:user.id},type:QueryTypes.SELECT,transaction:tx});
   if(mfa.length)throw fail("GUEST_CHECKOUT_ACCOUNT_REQUIRES_SIGN_IN",403);
  }
  if(!user){
   const newPasswordHash=await bcrypt.hash(randomBytes(32).toString("hex"),12);
   const inserted=await sequelize.query<any>(`INSERT INTO identity.users(email,phone,password_hash,display_name,password_setup_required)
    VALUES(:email,:phone,:passwordHash,:displayName,true)
    RETURNING id,email,phone,display_name,status,password_setup_required`,
    {replacements:{email:challenge.contact_channel==="email"?challenge.destination:null,
     phone:challenge.contact_channel==="sms"?challenge.destination:null,passwordHash:newPasswordHash,displayName:challenge.display_name},
     type:QueryTypes.SELECT,transaction:tx});
   user=inserted[0];
  }
  const memberships=await sequelize.query<any>(`SELECT status FROM tenant.tenant_memberships
   WHERE tenant_id=:tenantId AND user_id=:userId FOR UPDATE`,
   {replacements:{tenantId,userId:user.id},type:QueryTypes.SELECT,transaction:tx});
  if(memberships.length&&memberships[0].status!=="active")throw fail("TENANT_ACCESS_DENIED",403);
  if(!memberships.length)await sequelize.query(`INSERT INTO tenant.tenant_memberships(tenant_id,user_id,status)
   VALUES(:tenantId,:userId,'active') ON CONFLICT(tenant_id,user_id) DO NOTHING`,
   {replacements:{tenantId,userId:user.id},transaction:tx});
  const roles=await sequelize.query<any>(`SELECT id FROM identity.roles WHERE code='customer' LIMIT 1`,
   {type:QueryTypes.SELECT,transaction:tx});
  if(!roles.length)throw fail("CUSTOMER_ROLE_NOT_CONFIGURED",503);
  await sequelize.query(`INSERT INTO identity.user_roles(user_id,role_id) VALUES(:userId,:roleId)
   ON CONFLICT(user_id,role_id) DO NOTHING`,
   {replacements:{userId:user.id,roleId:roles[0].id},transaction:tx});
  await sequelize.query(`INSERT INTO tenant.tenant_roles(tenant_id,user_id,role_id)
   VALUES(:tenantId,:userId,:roleId) ON CONFLICT(tenant_id,user_id,role_id) DO NOTHING`,
   {replacements:{tenantId,userId:user.id,roleId:roles[0].id},transaction:tx});
  const email=user.email??(challenge.contact_channel==="email"?challenge.destination:null);
  const phone=user.phone??(challenge.contact_channel==="sms"?challenge.destination:null);
  const customerRows=await sequelize.query<any>(`INSERT INTO commerce.customers(tenant_id,user_id,display_name,email,phone)
   VALUES(:tenantId,:userId,:displayName,:email,:phone)
   ON CONFLICT(tenant_id,user_id) DO UPDATE SET email=COALESCE(commerce.customers.email,EXCLUDED.email),
    phone=COALESCE(commerce.customers.phone,EXCLUDED.phone),updated_at=now()
   RETURNING id,display_name AS "displayName",email,phone`,
   {replacements:{tenantId,userId:user.id,displayName:user.display_name||challenge.display_name,email,phone},
    type:QueryTypes.SELECT,transaction:tx});
  const customer=customerRows[0];
  const previous=await sequelize.query<any>(`UPDATE commerce.customer_verified_notification_contacts
   SET revoked_at=now(),updated_at=now() WHERE tenant_id=:tenantId AND customer_id=:customerId
    AND channel=:channel AND revoked_at IS NULL RETURNING id,destination,channel`,
   {replacements:{tenantId,customerId:customer.id,channel:challenge.contact_channel},type:QueryTypes.SELECT,transaction:tx});
  for(const prior of previous)await sequelize.query(`INSERT INTO commerce.customer_notification_contact_events
   (tenant_id,customer_id,contact_id,actor_user_id,event_type,channel,destination_fingerprint)
   VALUES(:tenantId,:customerId,:contactId,:userId,'replaced',:channel,:fingerprint)`,
   {replacements:{tenantId,customerId:customer.id,contactId:prior.id,userId:user.id,channel:prior.channel,
    fingerprint:digest("contact:"+prior.destination)},transaction:tx});
  const contacts=await sequelize.query<any>(`INSERT INTO commerce.customer_verified_notification_contacts
   (tenant_id,customer_id,channel,destination,verified_at,fallback_opted_in_at)
   VALUES(:tenantId,:customerId,:channel,:destination,now(),CASE WHEN :allowFallback THEN now() ELSE NULL END)
   RETURNING id`,
   {replacements:{tenantId,customerId:customer.id,channel:challenge.contact_channel,destination:challenge.destination,
    allowFallback:input.allowTransactionalFallback},type:QueryTypes.SELECT,transaction:tx});
  await sequelize.query(`INSERT INTO commerce.customer_notification_contact_events
   (tenant_id,customer_id,contact_id,actor_user_id,event_type,channel,destination_fingerprint)
   VALUES(:tenantId,:customerId,:contactId,:userId,:eventType,:channel,:fingerprint)`,
   {replacements:{tenantId,customerId:customer.id,contactId:contacts[0].id,userId:user.id,
    eventType:input.allowTransactionalFallback?"verified_opted_in":"verified",channel:challenge.contact_channel,
    fingerprint:digest("contact:"+challenge.destination)},transaction:tx});
  const expiresAt=new Date(Date.now()+7*24*60*60*1000);
  await sequelize.query(`INSERT INTO commerce.guest_checkout_sessions
   (tenant_id,store_id,user_id,customer_id,token_hash,expires_at,created_account)
   VALUES(:tenantId,:storeId,:userId,:customerId,:tokenHash,:expiresAt,:createdAccount)`,
   {replacements:{tenantId,storeId,userId:user.id,customerId:customer.id,tokenHash:tokenHash(guestToken),expiresAt,createdAccount:Boolean(user.password_setup_required)},transaction:tx});
  return {verified:true,guestToken,expiresAt,customer,createdAccount:Boolean(user.password_setup_required)};
 });
}

export async function resolveGuestCheckoutSession(tenantId:string,storeId:string,guestToken:string):Promise<GuestSession>{
 if(!guestToken||guestToken.length<32||guestToken.length>256)throw fail("GUEST_CHECKOUT_SESSION_REQUIRED",401);
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT s.id,s.user_id AS "userId",s.customer_id AS "customerId",
   s.store_id AS "storeId",s.cart_id AS "cartId",s.created_account AS "createdAccount",c.display_name AS "displayName",c.email,c.phone
   FROM commerce.guest_checkout_sessions s JOIN commerce.customers c
    ON c.id=s.customer_id AND c.tenant_id=s.tenant_id
   WHERE s.tenant_id=:tenantId AND s.store_id=:storeId AND s.token_hash=:tokenHash
    AND s.revoked_at IS NULL AND s.expires_at>now() AND c.status='active'
   LIMIT 1 FOR UPDATE OF s`,
   {replacements:{tenantId,storeId,tokenHash:tokenHash(guestToken)},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("GUEST_CHECKOUT_SESSION_INVALID_OR_EXPIRED",401);
  await sequelize.query(`UPDATE commerce.guest_checkout_sessions SET last_used_at=now() WHERE id=:id`,
   {replacements:{id:rows[0].id},transaction:tx});
  return {id:rows[0].id,userId:rows[0].userId,customerId:rows[0].customerId,storeId:rows[0].storeId,
   cartId:rows[0].cartId,createdAccount:Boolean(rows[0].createdAccount),profile:{displayName:rows[0].displayName,email:rows[0].email,phone:rows[0].phone}};
 });
}

export async function guestCheckout(tenantId:string,storeId:string,session:GuestSession,input:{
 lines:{variantId:string;quantity:string}[];idempotencyKey:string;address:any;deliverySlotId?:string|null;promotionCode?:string|null;loyaltyPointsToRedeem?:string|null;customerNote?:string|null;
 paymentMethod?:"cash_on_delivery"|"online";providerCode?:string|null;
}){
 const paymentMethod=input.paymentMethod??"cash_on_delivery";
 const providerCode=paymentMethod==="online"?(input.providerCode??null):null;
 if(paymentMethod==="online"&&!providerCode)throw fail("PAYMENT_PROVIDER_REQUIRED",400);
 let cart:any=null;
 if(session.cartId){
  try{
   cart=await getCart(tenantId,session.userId,session.cartId);
   if(cart.status!=="active"){
    try{
     const replay=await checkoutCart(tenantId,session.userId,{cartId:session.cartId,idempotencyKey:input.idempotencyKey,
      paymentMethod,providerCode,fulfilmentMethod:"delivery",address:input.address,
      deliverySlotId:input.deliverySlotId??null,customerNote:input.customerNote??null,promotionCode:input.promotionCode??null,loyaltyPointsToRedeem:input.loyaltyPointsToRedeem??null,profile:session.profile});
     if(replay.replayed)return replay;
    }catch(error:any){if(error?.message!=="ACTIVE_NONEMPTY_CART_REQUIRED")throw error;}
    cart=null;
   }
  }catch(error:any){if(error?.message!=="CART_NOT_FOUND")throw error;cart=null;}
 }
 if(!cart)cart=await getOrCreateCart(tenantId,session.userId,{storeId,profile:session.profile});
 const keep=new Set(input.lines.map(x=>x.variantId));
 for(const line of cart.lines??[])if(!keep.has(line.variantId))await updateCartLine(tenantId,session.userId,{cartId:cart.id,lineId:line.lineId,quantity:null});
 for(const line of input.lines)await addCartLine(tenantId,session.userId,{cartId:cart.id,...line});
 await withTenantTransaction(tenantId,tx=>sequelize.query(`UPDATE commerce.guest_checkout_sessions SET cart_id=:cartId
  WHERE tenant_id=:tenantId AND id=:sessionId AND revoked_at IS NULL`,
  {replacements:{tenantId,sessionId:session.id,cartId:cart.id},transaction:tx}));
 return checkoutCart(tenantId,session.userId,{cartId:cart.id,idempotencyKey:input.idempotencyKey,
  paymentMethod,providerCode,fulfilmentMethod:"delivery",address:input.address,
  deliverySlotId:input.deliverySlotId??null,customerNote:input.customerNote??null,promotionCode:input.promotionCode??null,
  loyaltyPointsToRedeem:input.loyaltyPointsToRedeem??null,profile:session.profile});
}

export async function createGuestCommercePaymentSession(tenantId:string,session:GuestSession,paymentId:string,config:{
 adapterUrl:string;providerCode:string;secret:string;returnUrl:string;callbackUrl:string;allowedCheckoutOrigins:string[];
}){
 const owned=await withTenantTransaction(tenantId,tx=>sequelize.query<any>(`
  SELECT p.id FROM commerce.order_payments p JOIN commerce.orders o ON o.id=p.order_id AND o.tenant_id=p.tenant_id
  WHERE p.tenant_id=:tenantId AND p.id=:paymentId AND o.store_id=:storeId AND o.customer_id=:customerId LIMIT 1`,
  {replacements:{tenantId,paymentId,storeId:session.storeId,customerId:session.customerId},type:QueryTypes.SELECT,transaction:tx}));
 if(!owned.length)throw fail("ORDER_PAYMENT_NOT_FOUND",404);
 return createCommercePaymentSession(tenantId,session.userId,paymentId,config);
}

export async function getGuestCommercePaymentStatus(tenantId:string,session:GuestSession,paymentId:string){
 const rows=await withTenantTransaction(tenantId,tx=>sequelize.query<any>(`
  SELECT p.id AS "paymentId",p.provider_code AS "providerCode",p.status AS "paymentStatus",
   p.amount_minor AS "amountMinor",p.currency_code AS "currencyCode",
   p.provider_session_id AS "providerSessionId",p.session_expires_at AS "sessionExpiresAt",
   p.session_attempt AS "sessionAttempt",p.session_retry_after AS "sessionRetryAfter",p.session_last_error_code AS "sessionLastErrorCode",
   o.id AS "orderId",o.order_number AS "orderNumber",o.status AS "orderStatus",
   o.payment_status AS "orderPaymentStatus",o.total_minor AS "orderTotalMinor"
  FROM commerce.order_payments p JOIN commerce.orders o ON o.id=p.order_id AND o.tenant_id=p.tenant_id
  WHERE p.tenant_id=:tenantId AND p.id=:paymentId AND o.store_id=:storeId AND o.customer_id=:customerId LIMIT 1`,
  {replacements:{tenantId,paymentId,storeId:session.storeId,customerId:session.customerId},type:QueryTypes.SELECT,transaction:tx}));
 if(!rows.length)throw fail("ORDER_PAYMENT_NOT_FOUND",404);
 return rows[0];
}

export async function listGuestOrders(tenantId:string,session:GuestSession){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT o.id,o.order_number AS "orderNumber",o.status,
  o.payment_status AS "paymentStatus",o.fulfilment_method AS "fulfilmentMethod",o.total_minor AS "totalMinor",
  o.currency_code AS "currencyCode",o.placed_at AS "placedAt",s.name AS "storeName"
  FROM commerce.orders o JOIN commerce.customers c ON c.id=o.customer_id AND c.tenant_id=o.tenant_id
  JOIN store.stores s ON s.id=o.store_id AND s.tenant_id=o.tenant_id
  WHERE o.tenant_id=:tenantId AND o.store_id=:storeId AND c.user_id=:userId
  ORDER BY o.placed_at DESC LIMIT 100`,
  {replacements:{tenantId,storeId:session.storeId,userId:session.userId},type:QueryTypes.SELECT,transaction:tx}));
}
async function assertGuestOrderStoreScope(tenantId:string,session:GuestSession,orderId:string){
 const rows=await withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT id FROM commerce.orders
  WHERE tenant_id=:tenantId AND store_id=:storeId AND customer_id=:customerId AND id=:orderId LIMIT 1`,
  {replacements:{tenantId,storeId:session.storeId,customerId:session.customerId,orderId},type:QueryTypes.SELECT,transaction:tx}));
 if(!rows.length)throw fail("ORDER_NOT_FOUND",404);
}
export async function getGuestOrder(tenantId:string,session:GuestSession,orderId:string){
 await assertGuestOrderStoreScope(tenantId,session,orderId);
 return getCustomerOrder(tenantId,session.userId,orderId);
}
export async function cancelGuestOrder(tenantId:string,session:GuestSession,orderId:string){
 await assertGuestOrderStoreScope(tenantId,session,orderId);
 return cancelOrder(tenantId,session.userId,orderId);
}
export async function claimGuestCheckoutAccount(tenantId:string,session:GuestSession,password:string){
 if(!session.createdAccount)throw fail("GUEST_ACCOUNT_ALREADY_LINKED",409);
 if(password.length<12||password.length>128||!/[a-z]/.test(password)||!/[A-Z]/.test(password)||!/[0-9]/.test(password)||!/[^A-Za-z0-9]/.test(password))
  throw fail("PASSWORD_POLICY_NOT_MET",400);
 const passwordHash=await bcrypt.hash(password,12);
 await withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT s.created_account,u.password_setup_required
   FROM commerce.guest_checkout_sessions s JOIN identity.users u ON u.id=s.user_id
   WHERE s.tenant_id=:tenantId AND s.id=:sessionId AND s.revoked_at IS NULL AND s.expires_at>now()
   FOR UPDATE OF s,u`,
   {replacements:{tenantId,sessionId:session.id},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("GUEST_CHECKOUT_SESSION_INVALID_OR_EXPIRED",401);
  if(!rows[0].created_account||!rows[0].password_setup_required)throw fail("GUEST_ACCOUNT_ALREADY_LINKED",409);
  const updated=await sequelize.query<any>(`UPDATE identity.users SET password_hash=:passwordHash,password_setup_required=false,updated_at=now()
   WHERE id=:userId AND status='active' RETURNING id`,
   {replacements:{passwordHash,userId:session.userId},type:QueryTypes.SELECT,transaction:tx});
  if(!updated.length)throw fail("CUSTOMER_ACCOUNT_NOT_ACTIVE",403);
  await sequelize.query(`UPDATE commerce.guest_checkout_sessions SET created_account=false WHERE tenant_id=:tenantId AND id=:sessionId`,
   {replacements:{tenantId,sessionId:session.id},transaction:tx});
 });
 return {passwordSet:true,canSignInWithVerifiedContact:true};
}
export async function revokeGuestCheckoutSession(tenantId:string,session:GuestSession){
 await withTenantTransaction(tenantId,tx=>sequelize.query(`UPDATE commerce.guest_checkout_sessions
  SET revoked_at=now() WHERE tenant_id=:tenantId AND id=:id AND revoked_at IS NULL`,
  {replacements:{tenantId,id:session.id},transaction:tx}));
 return {revoked:true};
}
