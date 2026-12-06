import {randomBytes} from "node:crypto";
import {QueryTypes} from "sequelize";
import {sequelize} from "../db/index.js";
import {withTenantTransaction} from "../tenancy/context.js";
import {encryptProviderCredentials,decryptProviderCredentials} from "./credential-vault.js";

export type DelhiveryEnvironment="staging"|"production";
export type DelhiveryCredentials={apiToken:string;environment:DelhiveryEnvironment;clientName:string;sellerGstTin:string};
const fail=(code:string,statusCode=409)=>Object.assign(new Error(code),{statusCode});
function valid(value:any):value is DelhiveryCredentials{return !!value&&typeof value.apiToken==="string"&&value.apiToken.trim().length>=12&&value.apiToken.length<=512&&(value.environment==="staging"||value.environment==="production")&&typeof value.clientName==="string"&&value.clientName.trim().length>=2&&value.clientName.trim().length<=120&&typeof value.sellerGstTin==="string"&&/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(value.sellerGstTin.trim().toUpperCase());}
export async function saveDelhiveryCredentials(tenantId:string,actorId:string,value:DelhiveryCredentials){
 if(!valid(value))throw fail("DELHIVERY_CREDENTIALS_INVALID",422);
 const webhookSecret=randomBytes(32).toString("hex");const encrypted=encryptProviderCredentials({email:value.environment,password:value.apiToken,webhookSecret:JSON.stringify({clientName:value.clientName.trim(),sellerGstTin:value.sellerGstTin.trim().toUpperCase(),webhookSecret})});
 await withTenantTransaction(tenantId,async tx=>{
  await sequelize.query(`INSERT INTO tenant.integration_credentials(tenant_id,provider_code,ciphertext_version,key_id,nonce,auth_tag,ciphertext,configured_by,is_enabled,disabled_at,disabled_by,updated_at)
   VALUES(:t,'delhivery',:v,:keyId,:n,:tag,:c,:u,true,NULL,NULL,now())
   ON CONFLICT(tenant_id,provider_code) DO UPDATE SET ciphertext_version=EXCLUDED.ciphertext_version,key_id=EXCLUDED.key_id,nonce=EXCLUDED.nonce,auth_tag=EXCLUDED.auth_tag,ciphertext=EXCLUDED.ciphertext,configured_by=EXCLUDED.configured_by,is_enabled=true,disabled_at=NULL,disabled_by=NULL,updated_at=now()`,
   {replacements:{t:tenantId,v:encrypted.version,keyId:encrypted.keyId,n:encrypted.nonce,tag:encrypted.tag,c:encrypted.ciphertext,u:actorId},transaction:tx});
  await sequelize.query(`INSERT INTO tenant.integration_credential_events(tenant_id,provider_code,action,actor_id,created_at) VALUES(:t,'delhivery','credentials_saved',:u,now())`,{replacements:{t:tenantId,u:actorId},transaction:tx});
 });
 return {providerCode:"delhivery",configured:true,enabled:true,environment:value.environment,clientName:value.clientName.trim(),sellerGstTinMasked:value.sellerGstTin.slice(0,2)+"********"+value.sellerGstTin.slice(-3),webhookSecret,keyId:encrypted.keyId,activeKeyId:activeKeyId(),updatedAt:new Date().toISOString()};
}
export async function getDelhiveryCredentialStatus(tenantId:string){
 const rows=await withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT configured_by,updated_at,is_enabled,key_id,ciphertext_version,nonce,auth_tag,ciphertext FROM tenant.integration_credentials WHERE tenant_id=:t AND provider_code='delhivery'`,{replacements:{t:tenantId},type:QueryTypes.SELECT,transaction:tx}));
 if(!rows.length)return {providerCode:"delhivery",configured:false,enabled:false,environment:null,activeKeyId:activeKeyId(),webhookEndpoint:"/api/carriers/delhivery/tenants/"+tenantId+"/webhooks",updatedAt:null};
 const row=rows[0],value=decryptProviderCredentials({version:row.ciphertext_version,keyId:row.key_id,nonce:row.nonce,tag:row.auth_tag,ciphertext:row.ciphertext});
 const metadata=JSON.parse(value.webhookSecret??"{}");return {providerCode:"delhivery",configured:true,enabled:Boolean(row.is_enabled),environment:value.email as DelhiveryEnvironment,activeKeyId:activeKeyId(),webhookEndpoint:"/api/carriers/delhivery/tenants/"+tenantId+"/webhooks",clientName:metadata.clientName??null,sellerGstTinMasked:typeof metadata.sellerGstTin==="string"?metadata.sellerGstTin.slice(0,2)+"********"+metadata.sellerGstTin.slice(-3):null,keyId:row.key_id,updatedAt:row.updated_at,configuredBy:row.configured_by};
}
export async function getDelhiveryCredentials(tenantId:string):Promise<DelhiveryCredentials>{
 const rows=await withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT is_enabled,key_id,ciphertext_version,nonce,auth_tag,ciphertext FROM tenant.integration_credentials WHERE tenant_id=:t AND provider_code='delhivery'`,{replacements:{t:tenantId},type:QueryTypes.SELECT,transaction:tx}));
 if(!rows.length)throw fail("DELHIVERY_NOT_CONFIGURED",404);
 const row=rows[0];if(!row.is_enabled)throw fail("DELHIVERY_CREDENTIALS_DISABLED",409);
 const value=decryptProviderCredentials({version:row.ciphertext_version,keyId:row.key_id,nonce:row.nonce,tag:row.auth_tag,ciphertext:row.ciphertext});
 const metadata=JSON.parse(value.webhookSecret??"{}");if(!value.password||!(value.email==="staging"||value.email==="production")||typeof metadata.clientName!=="string"||typeof metadata.sellerGstTin!=="string")throw fail("DELHIVERY_CREDENTIAL_PAYLOAD_INVALID",500);
 return {apiToken:value.password,environment:value.email,clientName:metadata.clientName,sellerGstTin:metadata.sellerGstTin};
}
export async function disableDelhiveryCredentials(tenantId:string,actorId:string){
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`UPDATE tenant.integration_credentials SET is_enabled=false,disabled_at=now(),disabled_by=:u,updated_at=now() WHERE tenant_id=:t AND provider_code='delhivery' AND is_enabled=true RETURNING provider_code`,{replacements:{t:tenantId,u:actorId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("DELHIVERY_NOT_CONFIGURED_OR_ALREADY_DISABLED",409);
  await sequelize.query(`INSERT INTO tenant.integration_credential_events(tenant_id,provider_code,action,actor_id,created_at) VALUES(:t,'delhivery','credentials_disabled',:u,now())`,{replacements:{t:tenantId,u:actorId},transaction:tx});
  return {providerCode:"delhivery",configured:true,enabled:false,disabledAt:new Date().toISOString()};
 });
}

export async function getDelhiveryWebhookSecret(tenantId:string):Promise<string|null>{
 const rows=await withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT key_id,ciphertext_version,nonce,auth_tag,ciphertext FROM tenant.integration_credentials WHERE tenant_id=:t AND provider_code='delhivery' AND is_enabled=true`,{replacements:{t:tenantId},type:QueryTypes.SELECT,transaction:tx}));
 if(!rows.length)return null;
 const value=decryptProviderCredentials({version:rows[0].ciphertext_version,keyId:rows[0].key_id,nonce:rows[0].nonce,tag:rows[0].auth_tag,ciphertext:rows[0].ciphertext});
 const metadata=JSON.parse(value.webhookSecret??"{}");return typeof metadata.webhookSecret==="string"?metadata.webhookSecret:null;
}
export async function rotateDelhiveryWebhookSecret(tenantId:string,actorId:string){
 const current=await getDelhiveryCredentials(tenantId),webhookSecret=randomBytes(32).toString("hex");
 const encrypted=encryptProviderCredentials({email:current.environment,password:current.apiToken,webhookSecret:JSON.stringify({clientName:current.clientName,sellerGstTin:current.sellerGstTin,webhookSecret})});
 await withTenantTransaction(tenantId,async tx=>{
  await sequelize.query(`UPDATE tenant.integration_credentials SET ciphertext_version=:v,key_id=:keyId,nonce=:n,auth_tag=:tag,ciphertext=:c,configured_by=:u,updated_at=now() WHERE tenant_id=:t AND provider_code='delhivery' AND is_enabled=true`,{replacements:{t:tenantId,v:encrypted.version,keyId:encrypted.keyId,n:encrypted.nonce,tag:encrypted.tag,c:encrypted.ciphertext,u:actorId},transaction:tx});
  await sequelize.query(`INSERT INTO tenant.integration_credential_events(tenant_id,provider_code,action,actor_id,created_at) VALUES(:t,'delhivery','webhook_secret_rotated',:u,now())`,{replacements:{t:tenantId,u:actorId},transaction:tx});
 });
 return {configured:true,webhookSecret,rotatedAt:new Date().toISOString()};
}

export async function rotateDelhiveryEncryptionKey(tenantId:string,actorId:string){
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT key_id,ciphertext_version,nonce,auth_tag,ciphertext FROM tenant.integration_credentials WHERE tenant_id=:t AND provider_code='delhivery' FOR UPDATE`,{replacements:{t:tenantId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("DELHIVERY_NOT_CONFIGURED",404);
  const row=rows[0],current=decryptProviderCredentials({version:row.ciphertext_version,keyId:row.key_id,nonce:row.nonce,tag:row.auth_tag,ciphertext:row.ciphertext}),targetKeyId=activeKeyId();
  if(row.key_id===targetKeyId)return {configured:true,rotated:false,keyId:targetKeyId,activeKeyId:targetKeyId};
  const encrypted=encryptProviderCredentials(current);
  await sequelize.query(`UPDATE tenant.integration_credentials SET ciphertext_version=:v,key_id=:keyId,nonce=:n,auth_tag=:tag,ciphertext=:c,configured_by=:u,updated_at=now() WHERE tenant_id=:t AND provider_code='delhivery'`,{replacements:{t:tenantId,v:encrypted.version,keyId:encrypted.keyId,n:encrypted.nonce,tag:encrypted.tag,c:encrypted.ciphertext,u:actorId},transaction:tx});
  await sequelize.query(`INSERT INTO tenant.integration_credential_events(tenant_id,provider_code,action,actor_id,created_at) VALUES(:t,'delhivery','credentials_reencrypted',:u,now())`,{replacements:{t:tenantId,u:actorId},transaction:tx});
  return {configured:true,rotated:true,keyId:targetKeyId,activeKeyId:targetKeyId};
 });
}
