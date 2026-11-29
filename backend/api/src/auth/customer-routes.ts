import {Router} from "express";
import {z} from "zod";
import bcrypt from "bcryptjs";
import {createHash,randomBytes} from "node:crypto";
import {QueryTypes} from "sequelize";
import {sequelize} from "../db/index.js";
import {requireAuth} from "./middleware.js";
import {resolveTenantContext,withTenantTransaction} from "../tenancy/context.js";
import {requireTenantPermission} from "../tenancy/authorization.js";

export const customerRegistrationRouter=Router();
const hash=(v:string)=>createHash("sha256").update(v).digest("hex");
const token=()=>randomBytes(32).toString("base64url");
const acceptSchema=z.object({token:z.string().min(32).max(128),password:z.string().min(10).max(128),displayName:z.string().trim().min(2).max(180),email:z.string().email().max(320).nullable().optional(),phone:z.string().trim().min(7).max(32).nullable().optional(),termsAccepted:z.literal(true),privacyAccepted:z.literal(true),policyVersion:z.string().min(1).max(40).default('2026-11')}).refine(v=>!!(v.email||v.phone),{message:"Email or phone is required"});
customerRegistrationRouter.post("/auth/customer-invitations/accept",async(req,res,next)=>{
 try{
  const p=acceptSchema.safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  const invite=await sequelize.query<any>(`SELECT i.id,i.tenant_id,i.email,i.phone,t.slug AS tenant_slug
   FROM commerce.customer_invites i JOIN tenant.tenants t ON t.id=i.tenant_id
   WHERE i.token_hash=:tokenHash AND i.accepted_at IS NULL AND i.expires_at>now() AND t.status='active'`,
   {replacements:{tokenHash:hash(p.data.token)},type:QueryTypes.SELECT});
  if(!invite.length)return res.status(400).json({error:"INVITATION_INVALID_OR_EXPIRED"});
  const i=invite[0];
  if(i.email&&i.email.toLowerCase()!==(p.data.email??"").toLowerCase())return res.status(400).json({error:"INVITATION_EMAIL_MISMATCH"});
  if(i.phone&&i.phone!==p.data.phone)return res.status(400).json({error:"INVITATION_PHONE_MISMATCH"});
  const passwordHash=await bcrypt.hash(p.data.password,12);
  const result=await sequelize.transaction(async tx=>{
   await sequelize.query("SELECT set_config('app.tenant_id', :tenantId, true)",{replacements:{tenantId:i.tenant_id},transaction:tx});
   const users=await sequelize.query<any>(`INSERT INTO identity.users(email,phone,password_hash,display_name,status)
    VALUES(:email,:phone,:passwordHash,:displayName,'active')
    RETURNING id,email,phone,display_name AS "displayName"`,
    {replacements:{email:p.data.email??null,phone:p.data.phone??null,passwordHash,displayName:p.data.displayName},type:QueryTypes.SELECT,transaction:tx});
   const user=users[0];
   await sequelize.query(`INSERT INTO tenant.tenant_memberships(tenant_id,user_id,status) VALUES(:tenantId,:userId,'active')`,
    {replacements:{tenantId:i.tenant_id,userId:user.id},transaction:tx});
   await sequelize.query(`INSERT INTO tenant.tenant_roles(tenant_id,user_id,role_id)
    SELECT :tenantId,:userId,id FROM identity.roles WHERE code='customer'
    ON CONFLICT(tenant_id,user_id,role_id) DO NOTHING`,
    {replacements:{tenantId:i.tenant_id,userId:user.id},transaction:tx});
   await sequelize.query(`INSERT INTO commerce.customers(tenant_id,user_id,display_name,email,phone)
    VALUES(:tenantId,:userId,:displayName,:email,:phone)`,
    {replacements:{tenantId:i.tenant_id,userId:user.id,displayName:p.data.displayName,email:p.data.email??null,phone:p.data.phone??null},transaction:tx});
   await sequelize.query(`INSERT INTO commerce.customer_consents(tenant_id,customer_id,consent_type,policy_version,granted,source)
    SELECT :tenantId,id,'terms',:policyVersion,true,'mobile' FROM commerce.customers WHERE tenant_id=:tenantId AND user_id=:userId
    UNION ALL
    SELECT :tenantId,id,'privacy',:policyVersion,true,'mobile' FROM commerce.customers WHERE tenant_id=:tenantId AND user_id=:userId`,
    {replacements:{tenantId:i.tenant_id,userId:user.id,policyVersion:p.data.policyVersion},transaction:tx});
   await sequelize.query(`UPDATE commerce.customer_invites SET accepted_at=now() WHERE id=:id`,{replacements:{id:i.id},transaction:tx});
   return user;
  });
  return res.status(201).json({data:{user:result,tenantSlug:i.tenant_slug,requiresLogin:true}});
 }catch(e:any){if(e?.name==="SequelizeUniqueConstraintError")return res.status(409).json({error:"ACCOUNT_ALREADY_EXISTS"});return next(e);}
});

// Existing global identities can join another tenant through an invitation.
// The authenticated identity must match the invitation contact; no new password is
// accepted here, preventing an invite from silently creating/overwriting an account.
customerRegistrationRouter.post("/auth/customer-invitations/accept-existing",requireAuth,async(req,res,next)=>{
 try{
  const p=z.object({token:z.string().min(32).max(128),termsAccepted:z.literal(true),privacyAccepted:z.literal(true),policyVersion:z.string().min(1).max(40).default("2026-11")}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  const result=await sequelize.transaction(async tx=>{
   const invites=await sequelize.query<any>(`SELECT i.id,i.tenant_id,i.email,i.phone,t.slug AS tenant_slug
    FROM commerce.customer_invites i JOIN tenant.tenants t ON t.id=i.tenant_id
    WHERE i.token_hash=:tokenHash AND i.accepted_at IS NULL AND i.expires_at>now() AND t.status='active'
    FOR UPDATE OF i`,{replacements:{tokenHash:hash(p.data.token)},type:QueryTypes.SELECT,transaction:tx});
   if(!invites.length)throw Object.assign(new Error("INVITATION_INVALID_OR_EXPIRED"),{statusCode:400});
   const invite=invites[0];
   const users=await sequelize.query<any>(`SELECT id,email,phone,display_name AS "displayName",status
    FROM identity.users WHERE id=:userId FOR UPDATE`,{replacements:{userId:req.auth!.userId},type:QueryTypes.SELECT,transaction:tx});
   if(!users.length||users[0].status!=="active")throw Object.assign(new Error("ACCOUNT_NOT_ACTIVE"),{statusCode:403});
   const user=users[0];
   if(invite.email&&invite.email.toLowerCase()!==(user.email??"").toLowerCase())throw Object.assign(new Error("INVITATION_EMAIL_MISMATCH"),{statusCode:403});
   if(invite.phone&&invite.phone!==user.phone)throw Object.assign(new Error("INVITATION_PHONE_MISMATCH"),{statusCode:403});
   await sequelize.query("SELECT set_config('app.tenant_id', :tenantId, true)",{replacements:{tenantId:invite.tenant_id},transaction:tx});
   await sequelize.query(`INSERT INTO tenant.tenant_memberships(tenant_id,user_id,status)
    VALUES(:tenantId,:userId,'active') ON CONFLICT(tenant_id,user_id) DO UPDATE SET status='active'`,
    {replacements:{tenantId:invite.tenant_id,userId:user.id},transaction:tx});
   await sequelize.query(`INSERT INTO tenant.tenant_roles(tenant_id,user_id,role_id)
    SELECT :tenantId,:userId,id FROM identity.roles WHERE code='customer'
    ON CONFLICT(tenant_id,user_id,role_id) DO NOTHING`,
    {replacements:{tenantId:invite.tenant_id,userId:user.id},transaction:tx});
   await sequelize.query(`INSERT INTO commerce.customers(tenant_id,user_id,display_name,email,phone)
    VALUES(:tenantId,:userId,:displayName,:email,:phone)
    ON CONFLICT(tenant_id,user_id) DO UPDATE SET
     display_name=EXCLUDED.display_name,email=COALESCE(EXCLUDED.email,commerce.customers.email),
     phone=COALESCE(EXCLUDED.phone,commerce.customers.phone),updated_at=now()`,
    {replacements:{tenantId:invite.tenant_id,userId:user.id,displayName:user.displayName,email:user.email,phone:user.phone},transaction:tx});
   await sequelize.query(`INSERT INTO commerce.customer_consents(tenant_id,customer_id,consent_type,policy_version,granted,source)
    SELECT :tenantId,id,'terms',:policyVersion,true,'mobile' FROM commerce.customers WHERE tenant_id=:tenantId AND user_id=:userId
    UNION ALL
    SELECT :tenantId,id,'privacy',:policyVersion,true,'mobile' FROM commerce.customers WHERE tenant_id=:tenantId AND user_id=:userId`,
    {replacements:{tenantId:invite.tenant_id,userId:user.id,policyVersion:p.data.policyVersion},transaction:tx});
   await sequelize.query(`UPDATE commerce.customer_invites SET accepted_at=now() WHERE id=:id AND accepted_at IS NULL`,
    {replacements:{id:invite.id},transaction:tx});
   return {user,tenantSlug:invite.tenant_slug};
  });
  return res.status(200).json({data:{...result,membershipLinked:true}});
 }catch(e:any){if(e?.statusCode)return res.status(e.statusCode).json({error:e.message});return next(e);}
});

customerRegistrationRouter.post("/commerce/customer-invites",requireAuth,resolveTenantContext,requireTenantPermission("commerce.order.manage"),async(req,res,next)=>{
 try{
  const p=z.object({email:z.string().email().max(320).nullable().optional(),phone:z.string().trim().min(7).max(32).nullable().optional(),expiresInHours:z.number().int().min(1).max(168).default(72)}).refine(v=>!!(v.email||v.phone),{message:"Email or phone is required"}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  const raw=token();
  const rows=await withTenantTransaction(req.tenant!.tenantId,tx=>sequelize.query<any>(`INSERT INTO commerce.customer_invites(tenant_id,token_hash,email,phone,expires_at,created_by)
   VALUES(:tenantId,:tokenHash,:email,:phone,now()+(:hours)::interval,:createdBy)
   RETURNING id,expires_at AS "expiresAt"`,
   {replacements:{tenantId:req.tenant!.tenantId,tokenHash:hash(raw),email:p.data.email??null,phone:p.data.phone??null,hours:`${p.data.expiresInHours} hours`,createdBy:req.auth!.userId},type:QueryTypes.SELECT,transaction:tx}));
  return res.status(201).json({data:{...rows[0],invitationToken:raw,acceptancePath:"/api/auth/customer-invitations/accept"}});
 }catch(e){return next(e);}
});

customerRegistrationRouter.post("/auth/password-reset/request",async(req,res,next)=>{
 try{
  const p=z.object({identifier:z.string().trim().min(3).max(320)}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});
  const rows=await sequelize.query<any>(`SELECT id,email,phone FROM identity.users WHERE lower(COALESCE(email,''))=lower(:identifier) OR phone=:identifier LIMIT 1`,
   {replacements:{identifier:p.data.identifier},type:QueryTypes.SELECT});
  if(rows.length){
   const u=rows[0],raw=token(),channel=u.email?"email":"sms",destination=u.email??u.phone;
   await sequelize.transaction(async tx=>{
    await sequelize.query(`INSERT INTO identity.password_reset_tokens(user_id,token_hash,expires_at) VALUES(:userId,:tokenHash,now()+interval '30 minutes')`,
     {replacements:{userId:u.id,tokenHash:hash(raw)},transaction:tx});
    await sequelize.query(`INSERT INTO identity.notification_outbox(user_id,channel,template_code,destination,payload)
     VALUES(:userId,:channel,'customer.password_reset',:destination,CAST(:payload AS jsonb))`,
     {replacements:{userId:u.id,channel,destination,payload:JSON.stringify({resetToken:raw,expiresInMinutes:30})},transaction:tx});
   });
  }
  return res.status(202).json({data:{message:"If the account exists, password reset instructions will be sent."}});
 }catch(e){return next(e);}
});
customerRegistrationRouter.post("/auth/password-reset/consume",async(req,res,next)=>{
 try{
  const p=z.object({token:z.string().min(32).max(128),newPassword:z.string().min(10).max(128)}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  const passwordHash=await bcrypt.hash(p.data.newPassword,12);
  const result=await sequelize.transaction(async tx=>{
   const rows=await sequelize.query<any>(`SELECT id,user_id FROM identity.password_reset_tokens WHERE token_hash=:tokenHash AND consumed_at IS NULL AND expires_at>now() FOR UPDATE`,
    {replacements:{tokenHash:hash(p.data.token)},type:QueryTypes.SELECT,transaction:tx});
   if(!rows.length)return false;
   const id=rows[0].id,userId=rows[0].user_id;
   await sequelize.query(`UPDATE identity.users SET password_hash=:passwordHash,updated_at=now() WHERE id=:userId`,{replacements:{passwordHash,userId},transaction:tx});
   await sequelize.query(`UPDATE identity.user_sessions SET revoked_at=now() WHERE user_id=:userId AND revoked_at IS NULL`,{replacements:{userId},transaction:tx});
   await sequelize.query(`UPDATE identity.password_reset_tokens SET consumed_at=now() WHERE id=:id`,{replacements:{id},transaction:tx});
   return true;
  });
  if(!result)return res.status(400).json({error:"RESET_TOKEN_INVALID_OR_EXPIRED"});
  return res.json({data:{passwordUpdated:true,allSessionsRevoked:true}});
 }catch(e){return next(e);}
});


// Authenticated customer view of POS refund status. Ownership is derived only
// from the signed-in identity's tenant-scoped commerce customer record.
customerRegistrationRouter.get("/commerce/customer/refunds",requireAuth,resolveTenantContext,async(req,res,next)=>{
 try{
  const p=z.object({limit:z.coerce.number().int().min(1).max(100).default(50),offset:z.coerce.number().int().min(0).max(10000).default(0)}).safeParse(req.query);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});
  const data=await withTenantTransaction(req.tenant!.tenantId,async tx=>{
   const customers=await sequelize.query<any>(`SELECT id FROM commerce.customers
    WHERE tenant_id=:tenantId AND user_id=:userId AND status='active'`,
    {replacements:{tenantId:req.tenant!.tenantId,userId:req.auth!.userId},type:QueryTypes.SELECT,transaction:tx});
   if(!customers.length)return {items:[],total:0};
   const rows=await sequelize.query<any>(`
    SELECT * FROM (
     SELECT r.id AS "refundId",'standard'::text AS "refundType",r.status,r.method,
      r.amount_minor::text AS "amountMinor",r.currency_code AS "currencyCode",
      r.created_at AS "requestedAt",r.confirmed_at AS "confirmedAt",r.failed_at AS "failedAt",
      b.bill_number AS "billNumber",s.name AS "storeName",a.reason AS "returnReason",
      NULL::text AS "providerCode",NULL::text AS "providerReference",NULL::int AS "dispatchAttempts",
      '[]'::json AS timeline,
      COALESCE((SELECT SUM(br.points_reversed) FROM commerce.loyalty_bill_redemption_refund_reversals br WHERE br.tenant_id=r.tenant_id AND br.refund_intent_id=r.id),0)::text AS "loyaltyPointsRestored",
      COALESCE((SELECT SUM(cr.points_reversed) FROM commerce.loyalty_campaign_award_refund_reversals cr WHERE cr.tenant_id=r.tenant_id AND cr.refund_source_type='pos_refund_intent' AND cr.refund_source_id=r.id),0)::text AS "campaignPointsReversed",
      COALESCE((SELECT SUM(cr.points_debt_created) FROM commerce.loyalty_campaign_award_refund_reversals cr WHERE cr.tenant_id=r.tenant_id AND cr.refund_source_type='pos_refund_intent' AND cr.refund_source_id=r.id),0)::text AS "campaignClawbackDebtPoints",
      COALESCE((SELECT SUM(cr.points_recovered) FROM commerce.loyalty_campaign_award_refund_reversals cr WHERE cr.tenant_id=r.tenant_id AND cr.refund_source_type='pos_refund_intent' AND cr.refund_source_id=r.id),0)::text AS "campaignPointsRecovered",
      COALESCE((SELECT SUM(cr.points_expired_waived) FROM commerce.loyalty_campaign_award_refund_reversals cr WHERE cr.tenant_id=r.tenant_id AND cr.refund_source_type='pos_refund_intent' AND cr.refund_source_id=r.id),0)::text AS "campaignPointsExpiredWaived"
     FROM billing.refund_intents r
     JOIN billing.bill_adjustments a ON a.id=r.adjustment_id AND a.tenant_id=r.tenant_id
     JOIN billing.bills b ON b.id=a.original_bill_id AND b.tenant_id=a.tenant_id
     JOIN store.stores s ON s.id=b.store_id AND s.tenant_id=b.tenant_id
     WHERE r.tenant_id=:tenantId AND b.customer_reference=:customerId
     UNION ALL
     SELECT o.id AS "refundId",'late_capture'::text AS "refundType",
      CASE WHEN o.status='refund_confirmed' THEN 'confirmed'
           WHEN o.status='refund_failed' THEN 'failed' ELSE COALESCE(d.status,'pending') END AS status,
      'online'::text AS method,o.amount_minor::text AS "amountMinor",o.currency_code AS "currencyCode",
      o.created_at AS "requestedAt",d.confirmed_at AS "confirmedAt",
      CASE WHEN o.status='refund_failed' THEN (SELECT max(e.received_at) FROM billing.late_capture_refund_callback_events e WHERE e.tenant_id=o.tenant_id AND e.dispatch_id=d.id AND e.event_type='failed') ELSE NULL END AS "failedAt",
      b.bill_number AS "billNumber",s.name AS "storeName",
      'Late payment capture refund'::text AS "returnReason",o.provider_code AS "providerCode",
      d.provider_reference AS "providerReference",d.dispatch_attempts AS "dispatchAttempts",
      COALESCE((SELECT json_agg(events.event ORDER BY events.occurred_at,events.event_id) FROM (
        SELECT ev.id AS event_id,ev.occurred_at,json_build_object('eventType',ev.event_type,'occurredAt',ev.occurred_at,'detail',ev.detail,'providerReference',ev.provider_reference) AS event
         FROM billing.late_capture_refund_dispatch_events ev WHERE ev.tenant_id=o.tenant_id AND ev.dispatch_id=d.id
        UNION ALL
        SELECT rr.id,rr.requested_at,json_build_object('eventType','operator_retry_requested','occurredAt',rr.requested_at,'detail',rr.reason,'providerReference',rr.previous_provider_reference)
         FROM billing.late_capture_refund_retry_requests rr WHERE rr.tenant_id=o.tenant_id AND rr.dispatch_id=d.id
       ) events),'[]'::json) AS timeline,
      '0'::text AS "loyaltyPointsRestored",'0'::text AS "campaignPointsReversed",'0'::text AS "campaignClawbackDebtPoints",'0'::text AS "campaignPointsRecovered",'0'::text AS "campaignPointsExpiredWaived"
     FROM billing.payment_capture_recovery_obligations o
     JOIN billing.bills b ON b.id=o.bill_id AND b.tenant_id=o.tenant_id
     JOIN store.stores s ON s.id=b.store_id AND s.tenant_id=b.tenant_id
     LEFT JOIN billing.late_capture_refund_dispatches d ON d.obligation_id=o.id AND d.tenant_id=o.tenant_id
     WHERE o.tenant_id=:tenantId AND b.customer_reference=:customerId
     UNION ALL
     SELECT f.id AS "refundId",'commerce_order'::text AS "refundType",f.status,f.method,
      f.amount_minor::text AS "amountMinor",f.currency_code AS "currencyCode",
      f.created_at AS "requestedAt",f.confirmed_at AS "confirmedAt",NULL::timestamptz AS "failedAt",
      o.order_number AS "billNumber",s.name AS "storeName",'Online order refund'::text AS "returnReason",
      f.provider_code AS "providerCode",f.provider_refund_reference AS "providerReference",NULL::int AS "dispatchAttempts",
      COALESCE((SELECT json_agg(json_build_object('eventType',e.event_type,'occurredAt',e.occurred_at,'detail',e.provider_reference) ORDER BY e.occurred_at)
       FROM commerce.order_refund_events e WHERE e.tenant_id=f.tenant_id AND e.refund_id=f.id),'[]'::json) AS timeline,
      COALESCE((SELECT SUM(rr.points_reversed) FROM commerce.loyalty_redemption_refund_reversals rr WHERE rr.tenant_id=f.tenant_id AND rr.refund_id=f.id),0)::text AS "loyaltyPointsRestored",
      COALESCE((SELECT SUM(cr.points_reversed) FROM commerce.loyalty_campaign_award_refund_reversals cr WHERE cr.tenant_id=f.tenant_id AND cr.refund_source_type='commerce_order_refund' AND cr.refund_source_id=f.id),0)::text AS "campaignPointsReversed",
      COALESCE((SELECT SUM(cr.points_debt_created) FROM commerce.loyalty_campaign_award_refund_reversals cr WHERE cr.tenant_id=f.tenant_id AND cr.refund_source_type='commerce_order_refund' AND cr.refund_source_id=f.id),0)::text AS "campaignClawbackDebtPoints",
      COALESCE((SELECT SUM(cr.points_recovered) FROM commerce.loyalty_campaign_award_refund_reversals cr WHERE cr.tenant_id=f.tenant_id AND cr.refund_source_type='commerce_order_refund' AND cr.refund_source_id=f.id),0)::text AS "campaignPointsRecovered",
      COALESCE((SELECT SUM(cr.points_expired_waived) FROM commerce.loyalty_campaign_award_refund_reversals cr WHERE cr.tenant_id=f.tenant_id AND cr.refund_source_type='commerce_order_refund' AND cr.refund_source_id=f.id),0)::text AS "campaignPointsExpiredWaived"
     FROM commerce.order_refunds f JOIN commerce.orders o ON o.id=f.order_id AND o.tenant_id=f.tenant_id
     JOIN store.stores s ON s.id=o.store_id AND s.tenant_id=o.tenant_id
     WHERE f.tenant_id=:tenantId AND o.customer_id=:customerId
    ) refunds
    ORDER BY "requestedAt" DESC,"refundId" DESC LIMIT :limit OFFSET :offset`,
    {replacements:{tenantId:req.tenant!.tenantId,customerId:customers[0].id,limit:p.data.limit,offset:p.data.offset},type:QueryTypes.SELECT,transaction:tx});
   const totals=await sequelize.query<any>(`
    SELECT (
     (SELECT count(*) FROM billing.refund_intents r
      JOIN billing.bill_adjustments a ON a.id=r.adjustment_id AND a.tenant_id=r.tenant_id
      JOIN billing.bills b ON b.id=a.original_bill_id AND b.tenant_id=a.tenant_id
      WHERE r.tenant_id=:tenantId AND b.customer_reference=:customerId) +
     (SELECT count(*) FROM billing.payment_capture_recovery_obligations o
      JOIN billing.bills b ON b.id=o.bill_id AND b.tenant_id=o.tenant_id
      WHERE o.tenant_id=:tenantId AND b.customer_reference=:customerId) +
     (SELECT count(*) FROM commerce.order_refunds f JOIN commerce.orders o ON o.id=f.order_id AND o.tenant_id=f.tenant_id
      WHERE f.tenant_id=:tenantId AND o.customer_id=:customerId)
    )::int AS total`,
    {replacements:{tenantId:req.tenant!.tenantId,customerId:customers[0].id},type:QueryTypes.SELECT,transaction:tx});
   return {items:rows,total:totals[0]?.total??0};
  });
  return res.json({data});
 }catch(error){return next(error);}
});
