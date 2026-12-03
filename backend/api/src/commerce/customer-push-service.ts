import {QueryTypes} from "sequelize";
import {sequelize} from "../db/index.js";
import {withTenantTransaction} from "../tenancy/context.js";
const fail=(message:string,statusCode=409)=>Object.assign(new Error(message),{statusCode});
export type CustomerPushDeviceInput={deviceId:string;expoPushToken:string;platform:"ios"|"android"};
export async function registerCustomerPushDevice(tenantId:string,userId:string,input:CustomerPushDeviceInput){
 return withTenantTransaction(tenantId,async tx=>{
  const customers=await sequelize.query<any>(`SELECT id FROM commerce.customers WHERE tenant_id=:tenantId AND user_id=:userId AND status='active' FOR UPDATE`,{replacements:{tenantId,userId},type:QueryTypes.SELECT,transaction:tx});
  if(!customers.length)throw fail("CUSTOMER_PROFILE_NOT_FOUND",404);
  const rows=await sequelize.query<any>(`INSERT INTO commerce.customer_push_devices(tenant_id,customer_id,user_id,device_id,expo_push_token,platform,last_seen_at,revoked_at)
   VALUES(:tenantId,:customerId,:userId,:deviceId,:expoPushToken,:platform,now(),NULL)
   ON CONFLICT(tenant_id,device_id) DO UPDATE SET customer_id=EXCLUDED.customer_id,user_id=EXCLUDED.user_id,expo_push_token=EXCLUDED.expo_push_token,platform=EXCLUDED.platform,last_seen_at=now(),revoked_at=NULL,updated_at=now()
   RETURNING id,device_id AS "deviceId",platform,last_seen_at AS "lastSeenAt",created_at AS "createdAt"`,
   {replacements:{tenantId,userId,customerId:customers[0].id,...input},type:QueryTypes.SELECT,transaction:tx});return rows[0];
 });
}
export async function revokeCustomerPushDevice(tenantId:string,userId:string,deviceId:string){
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`UPDATE commerce.customer_push_devices SET revoked_at=COALESCE(revoked_at,now()),updated_at=now()
   WHERE tenant_id=:tenantId AND user_id=:userId AND device_id=:deviceId RETURNING device_id AS "deviceId",revoked_at AS "revokedAt"`,
   {replacements:{tenantId,userId,deviceId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("CUSTOMER_PUSH_DEVICE_NOT_FOUND",404);return {revoked:true,...rows[0]};
 });
}
export async function listCustomerPushDevices(tenantId:string,userId:string){
 return withTenantTransaction(tenantId,async tx=>sequelize.query<any>(`SELECT device_id AS "deviceId",platform,last_seen_at AS "lastSeenAt",created_at AS "createdAt"
  FROM commerce.customer_push_devices WHERE tenant_id=:tenantId AND user_id=:userId AND revoked_at IS NULL ORDER BY last_seen_at DESC`,
  {replacements:{tenantId,userId},type:QueryTypes.SELECT,transaction:tx}));
}
