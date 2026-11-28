import {createHmac,randomInt,randomUUID,timingSafeEqual} from "node:crypto";
import {QueryTypes} from "sequelize";
import {sequelize} from "../db/index.js";
import {withTenantTransaction} from "../tenancy/context.js";
import {canAcceptContactVerification} from "./customer-notification-contact-contract.js";

const fail=(message:string,statusCode=409)=>Object.assign(new Error(message),{statusCode});
const fingerprint=(value:string)=>{const pepper=process.env.CONTACT_VERIFICATION_PEPPER;if(!pepper||pepper.length<32)throw fail("CONTACT_VERIFICATION_NOT_CONFIGURED",503);return createHmac("sha256",pepper).update(`contact:${value.trim().toLowerCase()}`).digest("hex");};
function codeDigest(challengeId:string,code:string){
 const pepper=process.env.CONTACT_VERIFICATION_PEPPER;
 if(!pepper||pepper.length<32)throw fail("CONTACT_VERIFICATION_NOT_CONFIGURED",503);
 return createHmac("sha256",pepper).update(`${challengeId}:${code}`).digest("hex");
}
function safeEqual(a:string,b:string){const left=Buffer.from(a,"hex"),right=Buffer.from(b,"hex");return left.length===right.length&&timingSafeEqual(left,right);}

export async function listVerifiedNotificationContacts(tenantId:string,userId:string){
 return withTenantTransaction(tenantId,async tx=>sequelize.query<any>(`SELECT c.id,c.channel,c.destination,c.verified_at AS "verifiedAt",
 fallback_opted_in_at AS "fallbackOptedInAt",revoked_at AS "revokedAt"
 FROM commerce.customer_verified_notification_contacts c JOIN commerce.customers u ON u.id=c.customer_id AND u.tenant_id=c.tenant_id
 WHERE c.tenant_id=:tenantId AND u.user_id=:userId ORDER BY c.created_at DESC`,
 {replacements:{tenantId,userId},type:QueryTypes.SELECT,transaction:tx}));
}

export async function requestNotificationContactVerification(tenantId:string,userId:string,input:{channel:"email"|"sms";destination:string}){
 const destination=input.channel==="email"?input.destination.trim().toLowerCase():input.destination.trim();
 if(input.channel==="sms"&&!/^\+[1-9]\d{7,14}$/.test(destination))throw fail("PHONE_MUST_BE_E164",400);
 if(input.channel==="email"&&destination.length>320)throw fail("EMAIL_TOO_LONG",400);
 const code=String(randomInt(0,1_000_000)).padStart(6,"0");
 const challengeId=randomUUID();
 const codeHash=codeDigest(challengeId,code);
 return withTenantTransaction(tenantId,async tx=>{
  const customers=await sequelize.query<any>(`SELECT id FROM commerce.customers WHERE tenant_id=:tenantId AND user_id=:userId AND status='active' FOR UPDATE`,
   {replacements:{tenantId,userId},type:QueryTypes.SELECT,transaction:tx});
  if(!customers.length)throw fail("CUSTOMER_PROFILE_NOT_FOUND",404);
  const recent=await sequelize.query<any>(`SELECT count(*)::int AS count FROM identity.customer_notification_contact_challenges
   WHERE tenant_id=:tenantId AND user_id=:userId AND created_at>now()-interval '1 hour'`,
   {replacements:{tenantId,userId},type:QueryTypes.SELECT,transaction:tx});
  if(Number(recent[0]?.count??0)>=5)throw fail("CONTACT_VERIFICATION_RATE_LIMITED",429);
  await sequelize.query(`UPDATE identity.customer_notification_contact_challenges SET consumed_at=now()
   WHERE tenant_id=:tenantId AND user_id=:userId AND channel=:channel AND consumed_at IS NULL`,
   {replacements:{tenantId,userId,channel:input.channel},transaction:tx});
  const challengeRows=await sequelize.query<any>(`INSERT INTO identity.customer_notification_contact_challenges
   (id,tenant_id,customer_id,user_id,channel,destination,code_hash,expires_at)
   VALUES(:id,:tenantId,:customerId,:userId,:channel,:destination,:codeHash,now()+interval '10 minutes')
   RETURNING id,expires_at AS "expiresAt"`,
   {replacements:{id:challengeId,tenantId,customerId:customers[0].id,userId,channel:input.channel,destination,codeHash},type:QueryTypes.SELECT,transaction:tx});
  const challenge=challengeRows[0];
  await sequelize.query(`INSERT INTO identity.notification_outbox(tenant_id,user_id,channel,template_code,destination,payload,idempotency_key)
   VALUES(:tenantId,:userId,:channel,'CUSTOMER_CONTACT_VERIFICATION',:destination,CAST(:payload AS jsonb),:key)
   ON CONFLICT(idempotency_key) WHERE idempotency_key IS NOT NULL DO NOTHING`,
   {replacements:{tenantId,userId,channel:input.channel,destination,payload:JSON.stringify({verificationCode:code,expiresInMinutes:10}),key:`contact-verification:${challenge.id}`},transaction:tx});
  return {challengeId:challenge.id,expiresAt:challenge.expiresAt,deliveryQueued:true};
 });
}

export async function confirmNotificationContactVerification(tenantId:string,userId:string,input:{challengeId:string;code:string;allowTransactionalFallback:true}){
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT id,customer_id,channel,destination,code_hash,expires_at,attempts,consumed_at
   FROM identity.customer_notification_contact_challenges WHERE id=:id AND tenant_id=:tenantId AND user_id=:userId FOR UPDATE`,
   {replacements:{id:input.challengeId,tenantId,userId},type:QueryTypes.SELECT,transaction:tx});
  const c=rows[0];if(!c)throw fail("CONTACT_VERIFICATION_CHALLENGE_NOT_FOUND",404);
  if(!canAcceptContactVerification({consumedAt:c.consumed_at,expiresAt:c.expires_at,attempts:Number(c.attempts)}))throw fail("CONTACT_VERIFICATION_CHALLENGE_EXPIRED",410);
  const expected=codeDigest(c.id,input.code);
  if(!safeEqual(expected,c.code_hash)){
   await sequelize.query(`UPDATE identity.customer_notification_contact_challenges SET attempts=attempts+1,
    consumed_at=CASE WHEN attempts+1>=5 THEN now() ELSE consumed_at END WHERE id=:id`,
    {replacements:{id:c.id},transaction:tx});
   return {verified:false,remainingAttempts:Math.max(0,4-Number(c.attempts))};
  }
  await sequelize.query(`UPDATE identity.customer_notification_contact_challenges SET consumed_at=now(),attempts=attempts+1 WHERE id=:id`,
   {replacements:{id:c.id},transaction:tx});
  const replaced=await sequelize.query<any>(`UPDATE commerce.customer_verified_notification_contacts SET revoked_at=now(),updated_at=now()
   WHERE tenant_id=:tenantId AND customer_id=:customerId AND channel=:channel AND revoked_at IS NULL
   RETURNING id,channel,destination`,
   {replacements:{tenantId,customerId:c.customer_id,channel:c.channel},type:QueryTypes.SELECT,transaction:tx});
  for(const prior of replaced)await sequelize.query(`INSERT INTO commerce.customer_notification_contact_events
   (tenant_id,customer_id,contact_id,actor_user_id,event_type,channel,destination_fingerprint)
   VALUES(:tenantId,:customerId,:contactId,:userId,'replaced',:channel,:fingerprint)`,
   {replacements:{tenantId,customerId:c.customer_id,contactId:prior.id,userId,channel:prior.channel,fingerprint:fingerprint(prior.destination)},transaction:tx});
  const contacts=await sequelize.query<any>(`INSERT INTO commerce.customer_verified_notification_contacts
   (tenant_id,customer_id,channel,destination,verified_at,fallback_opted_in_at)
   VALUES(:tenantId,:customerId,:channel,:destination,now(),now()) RETURNING id,channel,destination,
   verified_at AS "verifiedAt",fallback_opted_in_at AS "fallbackOptedInAt"`,
   {replacements:{tenantId,customerId:c.customer_id,channel:c.channel,destination:c.destination},type:QueryTypes.SELECT,transaction:tx});
  await sequelize.query(`INSERT INTO commerce.customer_notification_contact_events
   (tenant_id,customer_id,contact_id,actor_user_id,event_type,channel,destination_fingerprint)
   VALUES(:tenantId,:customerId,:contactId,:userId,'verified_opted_in',:channel,:fingerprint)`,
   {replacements:{tenantId,customerId:c.customer_id,contactId:contacts[0].id,userId,channel:c.channel,fingerprint:fingerprint(c.destination)},transaction:tx});
  return {verified:true,contact:contacts[0],transactionalFallbackOptedIn:true};
 });
}

export async function revokeNotificationContactFallback(tenantId:string,userId:string,contactId:string){
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`UPDATE commerce.customer_verified_notification_contacts c SET revoked_at=now(),updated_at=now()
   FROM commerce.customers u WHERE c.tenant_id=:tenantId AND c.id=:contactId AND c.customer_id=u.id AND u.user_id=:userId
   AND c.revoked_at IS NULL RETURNING c.id,c.customer_id,c.channel,c.destination`,
   {replacements:{tenantId,contactId,userId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("ACTIVE_VERIFIED_CONTACT_NOT_FOUND",404);
  const c=rows[0];
  await sequelize.query(`INSERT INTO commerce.customer_notification_contact_events
   (tenant_id,customer_id,contact_id,actor_user_id,event_type,channel,destination_fingerprint)
   VALUES(:tenantId,:customerId,:contactId,:userId,'revoked',:channel,:fingerprint)`,
   {replacements:{tenantId,customerId:c.customer_id,contactId:c.id,userId,channel:c.channel,fingerprint:fingerprint(c.destination)},transaction:tx});
  return {revoked:true,contactId:c.id};
 });
}
