import {createHash,randomBytes} from "node:crypto";
import {QueryTypes} from "sequelize";
import {sequelize} from "../db/index.js";
import {withTenantTransaction} from "../tenancy/context.js";
const fail=(code:string,statusCode=409):never=>{throw Object.assign(new Error(code),{statusCode});};
const hash=(token:string)=>createHash("sha256").update(token).digest("hex");
export async function createDriverInvitation(tenantId:string,storeId:string,actorId:string,input:{inviteeUserId:string;expiresInHours:number}){
 const token=randomBytes(32).toString("base64url");
 const expiresAt=new Date(Date.now()+input.expiresInHours*3600000);
 return withTenantTransaction(tenantId,async tx=>{
  await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:key,0))",{replacements:{key:`driver-invite:${tenantId}:${storeId}:${input.inviteeUserId}`},transaction:tx});
  const stores=await sequelize.query<any>("SELECT id,name FROM store.stores WHERE tenant_id=:tenantId AND id=:storeId AND status='active'",
   {replacements:{tenantId,storeId},type:QueryTypes.SELECT,transaction:tx});
  if(!stores.length)fail("DRIVER_INVITATION_STORE_NOT_FOUND",404);
  const users=await sequelize.query<any>(`SELECT u.id,u.display_name AS "displayName",u.email,u.phone
   FROM identity.users u JOIN tenant.tenant_memberships tm ON tm.user_id=u.id
   WHERE u.id=:userId AND tm.tenant_id=:tenantId AND tm.status='active'`,
   {replacements:{userId:input.inviteeUserId,tenantId},type:QueryTypes.SELECT,transaction:tx});
  if(!users.length)fail("DRIVER_INVITEE_NOT_ACTIVE_TENANT_MEMBER",404);
  const member=await sequelize.query<any>("SELECT status FROM store.store_memberships WHERE tenant_id=:tenantId AND store_id=:storeId AND user_id=:userId FOR UPDATE",
   {replacements:{tenantId,storeId,userId:input.inviteeUserId},type:QueryTypes.SELECT,transaction:tx});
  if(member[0]?.status==="active")fail("USER_ALREADY_ACTIVE_STORE_MEMBER",409);
  await sequelize.query("UPDATE delivery.driver_invitations SET status='revoked',updated_at=now() WHERE tenant_id=:tenantId AND store_id=:storeId AND invitee_user_id=:userId AND status='pending'",
   {replacements:{tenantId,storeId,userId:input.inviteeUserId},transaction:tx});
  const rows=await sequelize.query<any>(`INSERT INTO delivery.driver_invitations
   (tenant_id,store_id,invitee_user_id,token_hash,status,expires_at,created_by)
   VALUES(:tenantId,:storeId,:userId,:tokenHash,'pending',:expiresAt,:actorId)
   RETURNING id,expires_at AS "expiresAt",created_at AS "createdAt"`,
   {replacements:{tenantId,storeId,userId:input.inviteeUserId,tokenHash:hash(token),expiresAt,actorId},type:QueryTypes.SELECT,transaction:tx});
  let notificationQueued=false;
  if(users[0].email){
   const queued=await sequelize.query<any>(`INSERT INTO identity.notification_outbox
    (tenant_id,user_id,channel,template_code,destination,payload,idempotency_key)
    VALUES(:tenantId,:userId,'email','DELIVERY_DRIVER_INVITATION',:destination,CAST(:payload AS jsonb),:key)
    ON CONFLICT(idempotency_key) WHERE idempotency_key IS NOT NULL DO NOTHING RETURNING id`,
    {replacements:{tenantId,userId:input.inviteeUserId,destination:users[0].email,
     key:`driver-invite:${rows[0].id}:email`,
     payload:JSON.stringify({storeName:stores[0].name,inviteeName:users[0].displayName,invitationToken:token,
      expiresAt:expiresAt.toISOString(),acceptanceEndpoint:"/api/driver/invitations/accept",acceptanceMethod:"POST"})},
     type:QueryTypes.SELECT,transaction:tx});
   notificationQueued=queued.length>0;
  }
  return {...rows[0],invitee:users[0],token,notificationQueued};
 });
}
export async function listDriverInvitations(tenantId:string,storeId:string){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT i.id,i.invitee_user_id AS "inviteeUserId",
  u.display_name AS "inviteeName",u.email AS "inviteeEmail",u.phone AS "inviteePhone",
  i.status,i.expires_at AS "expiresAt",i.accepted_at AS "acceptedAt",i.created_at AS "createdAt"
  FROM delivery.driver_invitations i JOIN identity.users u ON u.id=i.invitee_user_id
  WHERE i.tenant_id=:tenantId AND i.store_id=:storeId ORDER BY i.created_at DESC LIMIT 200`,
  {replacements:{tenantId,storeId},type:QueryTypes.SELECT,transaction:tx}));
}
export async function revokeDriverInvitation(tenantId:string,storeId:string,invitationId:string){
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`UPDATE delivery.driver_invitations SET status='revoked',updated_at=now()
   WHERE tenant_id=:tenantId AND store_id=:storeId AND id=:id AND status='pending'
   RETURNING id,status`,{replacements:{tenantId,storeId,id:invitationId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)fail("DRIVER_INVITATION_NOT_PENDING",404);
  return rows[0];
 });
}
export async function acceptDriverInvitation(tenantId:string,userId:string,token:string){
 if(!/^[A-Za-z0-9_-]{40,60}$/.test(token))fail("DRIVER_INVITATION_TOKEN_INVALID",400);
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT i.id,i.store_id AS "storeId",i.invitee_user_id AS "inviteeUserId",
   i.status,i.expires_at AS "expiresAt",s.name AS "storeName"
   FROM delivery.driver_invitations i JOIN store.stores s ON s.id=i.store_id AND s.tenant_id=i.tenant_id
   WHERE i.tenant_id=:tenantId AND i.token_hash=:tokenHash FOR UPDATE OF i`,
   {replacements:{tenantId,tokenHash:hash(token)},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)fail("DRIVER_INVITATION_NOT_FOUND",404);
  const invite=rows[0];
  if(invite.inviteeUserId!==userId)fail("DRIVER_INVITATION_USER_MISMATCH",403);
  if(invite.status==="accepted"){
   const profiles=await sequelize.query<any>("SELECT onboarding_status AS status FROM delivery.driver_profiles WHERE tenant_id=:tenantId AND store_id=:storeId AND user_id=:userId",
    {replacements:{tenantId,storeId:invite.storeId,userId},type:QueryTypes.SELECT,transaction:tx});
   if(profiles.length)return {invitationId:invite.id,storeId:invite.storeId,storeName:invite.storeName,status:profiles[0].status,replayed:true};
   fail("DRIVER_INVITATION_ACCEPTANCE_INCONSISTENT",409);
  }
  if(invite.status!=="pending")fail("DRIVER_INVITATION_NOT_PENDING",409);
  if(new Date(invite.expiresAt).getTime()<=Date.now()){
   await sequelize.query("UPDATE delivery.driver_invitations SET status='expired',updated_at=now() WHERE id=:id",{replacements:{id:invite.id},transaction:tx});
   fail("DRIVER_INVITATION_EXPIRED",410);
  }
  const tenantMember=await sequelize.query<any>("SELECT 1 FROM tenant.tenant_memberships WHERE tenant_id=:tenantId AND user_id=:userId AND status='active'",
   {replacements:{tenantId,userId},type:QueryTypes.SELECT,transaction:tx});
  if(!tenantMember.length)fail("DRIVER_TENANT_MEMBERSHIP_NOT_ACTIVE",403);
  await sequelize.query(`INSERT INTO store.store_memberships(tenant_id,store_id,user_id,status)
   VALUES(:tenantId,:storeId,:userId,'active') ON CONFLICT(store_id,user_id) DO UPDATE SET status='active',updated_at=now()`,
   {replacements:{tenantId,storeId:invite.storeId,userId},transaction:tx});
  await sequelize.query(`INSERT INTO delivery.driver_profiles(tenant_id,store_id,user_id,onboarding_status,accepted_invitation_id,activated_at)
   VALUES(:tenantId,:storeId,:userId,'active',:invitationId,now())
   ON CONFLICT(tenant_id,store_id,user_id) DO UPDATE SET onboarding_status='active',
    accepted_invitation_id=EXCLUDED.accepted_invitation_id,activated_at=COALESCE(delivery.driver_profiles.activated_at,now()),updated_at=now()`,
   {replacements:{tenantId,storeId:invite.storeId,userId,invitationId:invite.id},transaction:tx});
  await sequelize.query("UPDATE delivery.driver_invitations SET status='accepted',accepted_at=now(),accepted_by=:userId,updated_at=now() WHERE id=:id",
   {replacements:{userId,id:invite.id},transaction:tx});
  return {invitationId:invite.id,storeId:invite.storeId,storeName:invite.storeName,status:"active",replayed:false};
 });
}
export async function listStoreDriverProfiles(tenantId:string,storeId:string){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT p.user_id AS "userId",u.display_name AS "displayName",u.email,u.phone,
  p.onboarding_status AS "onboardingStatus",p.vehicle_type AS "vehicleType",p.vehicle_registration AS "vehicleRegistration",
  p.activated_at AS "activatedAt",p.updated_at AS "updatedAt"
  FROM delivery.driver_profiles p JOIN identity.users u ON u.id=p.user_id
  WHERE p.tenant_id=:tenantId AND p.store_id=:storeId ORDER BY u.display_name`,
  {replacements:{tenantId,storeId},type:QueryTypes.SELECT,transaction:tx}));
}
