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
  const rows=await sequelize.query<any>(`INSERT INTO commerce.customer_privacy_requests(tenant_id,customer_id,request_type,reason)
   VALUES(:tenantId,:cid,:type,:reason) RETURNING id,request_type AS "requestType",status,requested_at AS "requestedAt"`,
   {replacements:{tenantId,cid,type,reason:reason??null},type:QueryTypes.SELECT,transaction:tx});return rows[0];
 });
}
export async function exportCustomerData(tenantId:string,userId:string){
 return withTenantTransaction(tenantId,async tx=>{
  const cid=await customerId(tenantId,userId,tx);
  const [profile,addresses,preferences,consents,orders]=await Promise.all([
   sequelize.query<any>(`SELECT display_name AS "displayName",email,phone,status,created_at AS "createdAt" FROM commerce.customers WHERE tenant_id=:tenantId AND id=:cid`,{replacements:{tenantId,cid},type:QueryTypes.SELECT,transaction:tx}),
   sequelize.query<any>(`SELECT ${addressSelect} FROM commerce.customer_addresses WHERE tenant_id=:tenantId AND customer_id=:cid`,{replacements:{tenantId,cid},type:QueryTypes.SELECT,transaction:tx}),
   sequelize.query<any>(`SELECT order_updates AS "orderUpdates",promotions,preferred_locale AS "preferredLocale" FROM commerce.customer_preferences WHERE tenant_id=:tenantId AND customer_id=:cid`,{replacements:{tenantId,cid},type:QueryTypes.SELECT,transaction:tx}),
   sequelize.query<any>(`SELECT consent_type AS "consentType",policy_version AS "policyVersion",granted,captured_at AS "capturedAt" FROM commerce.customer_consents WHERE tenant_id=:tenantId AND customer_id=:cid ORDER BY captured_at`,{replacements:{tenantId,cid},type:QueryTypes.SELECT,transaction:tx}),
   sequelize.query<any>(`SELECT id,order_number AS "orderNumber",status,payment_status AS "paymentStatus",total_minor AS "totalMinor",currency_code AS "currencyCode",created_at AS "createdAt" FROM commerce.orders WHERE tenant_id=:tenantId AND customer_id=:cid ORDER BY created_at DESC`,{replacements:{tenantId,cid},type:QueryTypes.SELECT,transaction:tx})
  ]);
  return {exportedAt:new Date().toISOString(),profile:profile[0]??null,addresses,preferences:preferences[0]??null,consents,orders};
 });
}
export function createOpaqueToken(){return randomBytes(32).toString("base64url");}
export {hash};
