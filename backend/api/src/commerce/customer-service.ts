import {QueryTypes} from "sequelize";
import {createHash,randomBytes} from "node:crypto";
import {sequelize} from "../db/index.js";
import {withTenantTransaction} from "../tenancy/context.js";

const fail=(message:string,statusCode=409)=>Object.assign(new Error(message),{statusCode});
const hash=(v:string)=>createHash("sha256").update(v).digest("hex");
async function customerId(tenantId:string,userId:string,tx:any){
 const rows=await sequelize.query<any>(`SELECT id FROM commerce.customers WHERE tenant_id=:tenantId AND user_id=:userId AND status='active'`,
 {replacements:{tenantId,userId},type:QueryTypes.SELECT,transaction:tx});
 if(!rows.length)throw fail("CUSTOMER_PROFILE_NOT_FOUND",404);
 return rows[0].id as string;
}
export async function readProfile(tenantId:string,userId:string){
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT c.id,c.display_name AS "displayName",c.email,c.phone,c.status,
   u.created_at AS "accountCreatedAt" FROM commerce.customers c JOIN identity.users u ON u.id=c.user_id
   WHERE c.tenant_id=:tenantId AND c.user_id=:userId`,
   {replacements:{tenantId,userId},type:QueryTypes.SELECT,transaction:tx});
  return rows[0]??null;
 });
}
export async function updateProfile(tenantId:string,userId:string,input:{displayName:string;phone?:string|null}){
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`UPDATE commerce.customers SET display_name=:displayName,
   phone=COALESCE(:phone,phone),updated_at=now() WHERE tenant_id=:tenantId AND user_id=:userId
   RETURNING id,display_name AS "displayName",email,phone,status`,
   {replacements:{tenantId,userId,...input,phone:input.phone??null},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("CUSTOMER_PROFILE_NOT_FOUND",404);
  await sequelize.query(`UPDATE identity.users SET display_name=:displayName,phone=COALESCE(:phone,phone),updated_at=now() WHERE id=:userId`,
   {replacements:{...input,userId,phone:input.phone??null},transaction:tx});
  return rows[0];
 });
}
const addressFields=`id,label,"recipientName",phone,line1,line2,locality,city,district,"stateCode","postalCode","countryCode","isDefault"`;
const addressSelect=`id,label,recipient_name AS "recipientName",phone,line1,line2,locality,city,district,state_code AS "stateCode",postal_code AS "postalCode",country_code AS "countryCode",is_default AS "isDefault"`;
export async function listAddresses(tenantId:string,userId:string){
 return withTenantTransaction(tenantId,async tx=>{
  const cid=await customerId(tenantId,userId,tx);
  return sequelize.query<any>(`SELECT ${addressSelect} FROM commerce.customer_addresses WHERE tenant_id=:tenantId AND customer_id=:cid ORDER BY is_default DESC,created_at DESC`,
   {replacements:{tenantId,cid},type:QueryTypes.SELECT,transaction:tx});
 });
}
type AddressInput={label:string;recipientName:string;phone:string;line1:string;line2?:string|null;locality?:string|null;city:string;district?:string|null;stateCode:string;postalCode:string;countryCode:string;isDefault:boolean};
export async function createAddress(tenantId:string,userId:string,v:AddressInput){
 return withTenantTransaction(tenantId,async tx=>{
  const cid=await customerId(tenantId,userId,tx);
  if(v.isDefault)await sequelize.query(`UPDATE commerce.customer_addresses SET is_default=false,updated_at=now() WHERE tenant_id=:tenantId AND customer_id=:cid`,{replacements:{tenantId,cid},transaction:tx});
  const rows=await sequelize.query<any>(`INSERT INTO commerce.customer_addresses(tenant_id,customer_id,label,recipient_name,phone,line1,line2,locality,city,district,state_code,postal_code,country_code,is_default)
   VALUES(:tenantId,:cid,:label,:recipientName,:phone,:line1,:line2,:locality,:city,:district,:stateCode,:postalCode,:countryCode,:isDefault) RETURNING ${addressSelect}`,
   {replacements:{tenantId,cid,...v,line2:v.line2??null,locality:v.locality??null,district:v.district??null},type:QueryTypes.SELECT,transaction:tx});
  return rows[0];
 });
}
export async function updateAddress(tenantId:string,userId:string,id:string,v:AddressInput){
 return withTenantTransaction(tenantId,async tx=>{
  const cid=await customerId(tenantId,userId,tx);
  if(v.isDefault)await sequelize.query(`UPDATE commerce.customer_addresses SET is_default=false,updated_at=now() WHERE tenant_id=:tenantId AND customer_id=:cid`,{replacements:{tenantId,cid},transaction:tx});
  const rows=await sequelize.query<any>(`UPDATE commerce.customer_addresses SET label=:label,recipient_name=:recipientName,phone=:phone,line1=:line1,line2=:line2,locality=:locality,city=:city,district=:district,state_code=:stateCode,postal_code=:postalCode,country_code=:countryCode,is_default=:isDefault,updated_at=now()
   WHERE tenant_id=:tenantId AND customer_id=:cid AND id=:id RETURNING ${addressSelect}`,
   {replacements:{tenantId,cid,id,...v,line2:v.line2??null,locality:v.locality??null,district:v.district??null},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("CUSTOMER_ADDRESS_NOT_FOUND",404);
  return rows[0];
 });
}
export async function deleteAddress(tenantId:string,userId:string,id:string){
 return withTenantTransaction(tenantId,async tx=>{
  const cid=await customerId(tenantId,userId,tx);
  const rows=await sequelize.query<any>(`DELETE FROM commerce.customer_addresses WHERE tenant_id=:tenantId AND customer_id=:cid AND id=:id RETURNING id`,
   {replacements:{tenantId,cid,id},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("CUSTOMER_ADDRESS_NOT_FOUND",404);
  return {deleted:true};
 });
}
export async function getPreferences(tenantId:string,userId:string){
 return withTenantTransaction(tenantId,async tx=>{
  const cid=await customerId(tenantId,userId,tx);
  const rows=await sequelize.query<any>(`INSERT INTO commerce.customer_preferences(tenant_id,customer_id) VALUES(:tenantId,:cid)
   ON CONFLICT(tenant_id,customer_id) DO UPDATE SET updated_at=commerce.customer_preferences.updated_at
   RETURNING order_updates AS "orderUpdates",promotions,preferred_locale AS "preferredLocale"`,
   {replacements:{tenantId,cid},type:QueryTypes.SELECT,transaction:tx});return rows[0];
 });
}
export async function updatePreferences(tenantId:string,userId:string,v:{orderUpdates:boolean;promotions:boolean;preferredLocale?:string|null}){
 return withTenantTransaction(tenantId,async tx=>{
  const cid=await customerId(tenantId,userId,tx);
  const rows=await sequelize.query<any>(`INSERT INTO commerce.customer_preferences(tenant_id,customer_id,order_updates,promotions,preferred_locale)
   VALUES(:tenantId,:cid,:orderUpdates,:promotions,:preferredLocale)
   ON CONFLICT(tenant_id,customer_id) DO UPDATE SET order_updates=EXCLUDED.order_updates,promotions=EXCLUDED.promotions,preferred_locale=EXCLUDED.preferred_locale,updated_at=now()
   RETURNING order_updates AS "orderUpdates",promotions,preferred_locale AS "preferredLocale"`,
   {replacements:{tenantId,cid,...v,preferredLocale:v.preferredLocale??null},type:QueryTypes.SELECT,transaction:tx});return rows[0];
 });
}
export async function recordConsent(tenantId:string,userId:string,v:{consentType:"terms"|"privacy"|"marketing_email"|"marketing_sms";policyVersion:string;granted:boolean;source:string}){
 return withTenantTransaction(tenantId,async tx=>{
  const cid=await customerId(tenantId,userId,tx);
  const rows=await sequelize.query<any>(`INSERT INTO commerce.customer_consents(tenant_id,customer_id,consent_type,policy_version,granted,source)
   VALUES(:tenantId,:cid,:consentType,:policyVersion,:granted,:source) RETURNING id,consent_type AS "consentType",policy_version AS "policyVersion",granted,captured_at AS "capturedAt",source`,
   {replacements:{tenantId,cid,...v},type:QueryTypes.SELECT,transaction:tx});return rows[0];
 });
}
export async function listConsents(tenantId:string,userId:string){
 return withTenantTransaction(tenantId,async tx=>{
  const cid=await customerId(tenantId,userId,tx);
  return sequelize.query<any>(`SELECT id,consent_type AS "consentType",policy_version AS "policyVersion",granted,captured_at AS "capturedAt",source FROM commerce.customer_consents WHERE tenant_id=:tenantId AND customer_id=:cid ORDER BY captured_at DESC`,
   {replacements:{tenantId,cid},type:QueryTypes.SELECT,transaction:tx});
 });
}
export async function requestPrivacyAction(tenantId:string,userId:string,type:"export"|"deletion",reason?:string|null){
 return withTenantTransaction(tenantId,async tx=>{
  const cid=await customerId(tenantId,userId,tx);
  if(type==="deletion"){
   const pending=await sequelize.query<any>(`SELECT id FROM commerce.customer_privacy_requests
    WHERE tenant_id=:tenantId AND customer_id=:cid AND request_type='deletion' AND status IN ('requested','processing')
    LIMIT 1 FOR UPDATE`,{replacements:{tenantId,cid},type:QueryTypes.SELECT,transaction:tx});
   if(pending.length)throw fail("CUSTOMER_DELETION_REQUEST_ALREADY_OPEN",409);
  }
  const rows=await sequelize.query<any>(`INSERT INTO commerce.customer_privacy_requests(tenant_id,customer_id,request_type,reason)
   VALUES(:tenantId,:cid,:type,:reason) RETURNING id,request_type AS "requestType",status,requested_at AS "requestedAt"`,
   {replacements:{tenantId,cid,type,reason:reason??null},type:QueryTypes.SELECT,transaction:tx});
  await sequelize.query(`INSERT INTO commerce.customer_privacy_request_events(tenant_id,request_id,event_type,detail)
   VALUES(:tenantId,:requestId,'requested',CAST(:detail AS jsonb))`,
   {replacements:{tenantId,requestId:rows[0].id,detail:JSON.stringify({requestType:type})},transaction:tx});
  return rows[0];
 });
}
export async function listCustomerPrivacyRequests(tenantId:string,userId:string){
 return withTenantTransaction(tenantId,async tx=>{
  const customers=await sequelize.query<any>(`SELECT id FROM commerce.customers WHERE tenant_id=:tenantId AND user_id=:userId`,
   {replacements:{tenantId,userId},type:QueryTypes.SELECT,transaction:tx});
  if(!customers.length)return [];
  return sequelize.query<any>(`SELECT id,request_type AS "requestType",status,requested_at AS "requestedAt",
   completed_at AS "completedAt",outcome_note AS "outcomeNote",result_summary AS "resultSummary"
   FROM commerce.customer_privacy_requests WHERE tenant_id=:tenantId AND customer_id=:cid
   ORDER BY requested_at DESC LIMIT 50`,{replacements:{tenantId,cid:customers[0].id},type:QueryTypes.SELECT,transaction:tx});
 });
}
export async function completePrivacyExportRequest(tenantId:string,userId:string,requestId:string,exportData:any){
 return withTenantTransaction(tenantId,async tx=>{
  const cid=await customerId(tenantId,userId,tx);
  const summary={addresses:exportData.addresses?.length??0,verifiedNotificationContacts:exportData.verifiedNotificationContacts?.length??0,consents:exportData.consents?.length??0,
   orders:exportData.orders?.length??0,orderLines:exportData.orderLines?.length??0,
   refunds:exportData.refunds?.length??0,disputes:exportData.disputes?.length??0,referrals:exportData.referrals?.length??0};
  const fingerprint=hash(JSON.stringify(exportData));
  const rows=await sequelize.query<any>(`UPDATE commerce.customer_privacy_requests
   SET status='completed',completed_at=now(),result_fingerprint=:fingerprint,
    result_summary=CAST(:summary AS jsonb),outcome_note='Export returned to the authenticated customer'
   WHERE tenant_id=:tenantId AND customer_id=:cid AND id=:requestId AND request_type='export'
    AND status='requested'
   RETURNING id,status,completed_at AS "completedAt",result_summary AS "resultSummary"`,
   {replacements:{tenantId,cid,requestId,fingerprint,summary:JSON.stringify(summary)},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("CUSTOMER_EXPORT_REQUEST_NOT_PENDING",409);
  await sequelize.query(`INSERT INTO commerce.customer_privacy_request_events(tenant_id,request_id,event_type,detail)
   VALUES(:tenantId,:requestId,'exported',CAST(:detail AS jsonb))`,
   {replacements:{tenantId,requestId,detail:JSON.stringify({fingerprint,summary})},transaction:tx});
  return rows[0];
 });
}
export async function exportCustomerData(tenantId:string,userId:string){
 return withTenantTransaction(tenantId,async tx=>{
  const cid=await customerId(tenantId,userId,tx);
  const [profile,addresses,preferences,consents,verifiedNotificationContacts,orders,orderLines,refunds,cancellations,disputes,loyalty,referrals,privacyRequests]=await Promise.all([
   sequelize.query<any>(`SELECT display_name AS "displayName",email,phone,status,created_at AS "createdAt" FROM commerce.customers WHERE tenant_id=:tenantId AND id=:cid`,{replacements:{tenantId,cid},type:QueryTypes.SELECT,transaction:tx}),
   sequelize.query<any>(`SELECT ${addressSelect} FROM commerce.customer_addresses WHERE tenant_id=:tenantId AND customer_id=:cid`,{replacements:{tenantId,cid},type:QueryTypes.SELECT,transaction:tx}),
   sequelize.query<any>(`SELECT order_updates AS "orderUpdates",promotions,preferred_locale AS "preferredLocale" FROM commerce.customer_preferences WHERE tenant_id=:tenantId AND customer_id=:cid`,{replacements:{tenantId,cid},type:QueryTypes.SELECT,transaction:tx}),
   sequelize.query<any>(`SELECT consent_type AS "consentType",policy_version AS "policyVersion",granted,captured_at AS "capturedAt",source FROM commerce.customer_consents WHERE tenant_id=:tenantId AND customer_id=:cid ORDER BY captured_at`,{replacements:{tenantId,cid},type:QueryTypes.SELECT,transaction:tx}),
   sequelize.query<any>(`SELECT channel,destination,verified_at AS "verifiedAt",fallback_opted_in_at AS "fallbackOptedInAt",revoked_at AS "revokedAt" FROM commerce.customer_verified_notification_contacts WHERE tenant_id=:tenantId AND customer_id=:cid ORDER BY created_at DESC`,{replacements:{tenantId,cid},type:QueryTypes.SELECT,transaction:tx}),
   sequelize.query<any>(`SELECT id,order_number AS "orderNumber",status,payment_status AS "paymentStatus",total_minor AS "totalMinor",currency_code AS "currencyCode",placed_at AS "placedAt",address_snapshot AS "deliveryAddress",customer_note AS "customerNote" FROM commerce.orders WHERE tenant_id=:tenantId AND customer_id=:cid ORDER BY placed_at DESC`,{replacements:{tenantId,cid},type:QueryTypes.SELECT,transaction:tx}),
   sequelize.query<any>(`SELECT l.order_id AS "orderId",l.line_number AS "lineNumber",l.sku,l.product_name AS "productName",l.quantity,l.unit_price_minor::text AS "unitPriceMinor",l.tax_minor::text AS "taxMinor",l.total_minor::text AS "totalMinor" FROM commerce.order_lines l JOIN commerce.orders o ON o.id=l.order_id AND o.tenant_id=l.tenant_id WHERE l.tenant_id=:tenantId AND o.customer_id=:cid ORDER BY o.placed_at DESC,l.line_number`,{replacements:{tenantId,cid},type:QueryTypes.SELECT,transaction:tx}),
   sequelize.query<any>(`SELECT r.order_id AS "orderId",r.amount_minor::text AS "amountMinor",r.currency_code AS "currencyCode",r.status,r.method,r.created_at AS "requestedAt",r.confirmed_at AS "confirmedAt" FROM commerce.order_refunds r JOIN commerce.orders o ON o.id=r.order_id AND o.tenant_id=r.tenant_id WHERE r.tenant_id=:tenantId AND o.customer_id=:cid ORDER BY r.created_at DESC`,{replacements:{tenantId,cid},type:QueryTypes.SELECT,transaction:tx}),
   sequelize.query<any>(`SELECT r.order_id AS "orderId",r.request_type AS "requestType",r.status,r.reason,r.created_at AS "requestedAt",r.updated_at AS "updatedAt" FROM commerce.order_cancellation_requests r JOIN commerce.orders o ON o.id=r.order_id AND o.tenant_id=r.tenant_id WHERE r.tenant_id=:tenantId AND r.customer_id=:cid ORDER BY r.created_at DESC`,{replacements:{tenantId,cid},type:QueryTypes.SELECT,transaction:tx}),
   sequelize.query<any>(`SELECT id,order_id AS "orderId",provider_code AS "providerCode",amount_minor::text AS "amountMinor",currency_code AS "currencyCode",reason_code AS "reasonCode",status,opened_at AS "openedAt",evidence_due_at AS "evidenceDueAt" FROM commerce.order_disputes WHERE tenant_id=:tenantId AND customer_id=:cid ORDER BY opened_at DESC`,{replacements:{tenantId,cid},type:QueryTypes.SELECT,transaction:tx}),
   sequelize.query<any>(`SELECT a.points_balance::text AS "pointsBalance",a.lifetime_earned::text AS "lifetimeEarned",a.lifetime_redeemed::text AS "lifetimeRedeemed",l.entry_type AS "entryType",l.points_delta::text AS "pointsDelta",l.note,l.created_at AS "createdAt" FROM commerce.loyalty_accounts a LEFT JOIN commerce.loyalty_ledger l ON l.tenant_id=a.tenant_id AND l.account_id=a.id WHERE a.tenant_id=:tenantId AND a.customer_id=:cid ORDER BY l.created_at DESC`,{replacements:{tenantId,cid},type:QueryTypes.SELECT,transaction:tx}),
   sequelize.query<any>(`SELECT r.id,r.status,r.qualified_at AS "qualifiedAt",r.created_at AS "createdAt",CASE WHEN r.referrer_customer_id=:cid THEN 'referrer' ELSE 'referred_customer' END AS "customerRole",c.code AS "referralCode" FROM commerce.loyalty_referrals r LEFT JOIN commerce.loyalty_referral_codes c ON c.id=r.referral_code_id AND c.tenant_id=r.tenant_id WHERE r.tenant_id=:tenantId AND (r.referrer_customer_id=:cid OR r.referred_customer_id=:cid) ORDER BY r.created_at DESC`,{replacements:{tenantId,cid},type:QueryTypes.SELECT,transaction:tx}),
   sequelize.query<any>(`SELECT request_type AS "requestType",status,requested_at AS "requestedAt",completed_at AS "completedAt" FROM commerce.customer_privacy_requests WHERE tenant_id=:tenantId AND customer_id=:cid ORDER BY requested_at DESC`,{replacements:{tenantId,cid},type:QueryTypes.SELECT,transaction:tx})
  ]);
  return {exportedAt:new Date().toISOString(),profile:profile[0]??null,addresses,preferences:preferences[0]??null,consents,verifiedNotificationContacts,orders,orderLines,refunds,cancellations,disputes,loyalty,referrals,privacyRequests};
 });
}
export function createOpaqueToken(){return randomBytes(32).toString("base64url");}
export {hash};
