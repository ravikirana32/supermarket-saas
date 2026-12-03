import {QueryTypes} from "sequelize";
import {sequelize} from "../db/index.js";
import {withTenantTransaction} from "../tenancy/context.js";

const fail=(code:string,statusCode=409)=>Object.assign(new Error(code),{statusCode});
const event=async(tx:any,tenantId:string,requestId:string,eventType:string,actorUserId:string|null,detail:Record<string,unknown>={})=>{
 await sequelize.query(`INSERT INTO commerce.customer_privacy_request_events(tenant_id,request_id,event_type,actor_user_id,detail)
  VALUES(:tenantId,:requestId,:eventType,:actorUserId,CAST(:detail AS jsonb))`,
  {replacements:{tenantId,requestId,eventType,actorUserId,detail:JSON.stringify(detail)},transaction:tx});
};

export async function listPrivacyRequests(tenantId:string,status?:string,limit=50){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT r.id,r.customer_id AS "customerId",c.display_name AS "customerName",
  c.email,c.phone,r.request_type AS "requestType",r.status,r.reason,r.requested_at AS "requestedAt",
  r.decision_at AS "decisionAt",r.completed_at AS "completedAt",r.decision_by AS "decisionBy",
  r.outcome_note AS "outcomeNote",r.result_summary AS "resultSummary",
  EXISTS(SELECT 1 FROM commerce.customer_privacy_holds h WHERE h.tenant_id=r.tenant_id AND h.customer_id=r.customer_id AND h.active) AS "hasActiveHold"
 FROM commerce.customer_privacy_requests r JOIN commerce.customers c ON c.id=r.customer_id AND c.tenant_id=r.tenant_id
 WHERE r.tenant_id=:tenantId AND (:status IS NULL OR r.status=:status)
 ORDER BY CASE r.status WHEN 'requested' THEN 0 WHEN 'processing' THEN 1 ELSE 2 END,r.requested_at
 LIMIT :limit`,{replacements:{tenantId,status:status??null,limit},type:QueryTypes.SELECT,transaction:tx}));
}

export async function getPrivacyRequest(tenantId:string,requestId:string){
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT r.id,r.customer_id AS "customerId",c.display_name AS "customerName",
   c.email,c.phone,r.request_type AS "requestType",r.status,r.reason,r.requested_at AS "requestedAt",
   r.decision_at AS "decisionAt",r.completed_at AS "completedAt",r.decision_by AS "decisionBy",
   r.outcome_note AS "outcomeNote",r.result_summary AS "resultSummary"
   FROM commerce.customer_privacy_requests r JOIN commerce.customers c ON c.id=r.customer_id AND c.tenant_id=r.tenant_id
   WHERE r.tenant_id=:tenantId AND r.id=:requestId`,
   {replacements:{tenantId,requestId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("CUSTOMER_PRIVACY_REQUEST_NOT_FOUND",404);
  const events=await sequelize.query<any>(`SELECT event_type AS "eventType",actor_user_id AS "actorUserId",detail,occurred_at AS "occurredAt"
   FROM commerce.customer_privacy_request_events WHERE tenant_id=:tenantId AND request_id=:requestId ORDER BY occurred_at,id`,
   {replacements:{tenantId,requestId},type:QueryTypes.SELECT,transaction:tx});
  const holds=await sequelize.query<any>(`SELECT id,hold_type AS "holdType",reason,source_reference AS "sourceReference",active,created_at AS "createdAt",released_at AS "releasedAt"
   FROM commerce.customer_privacy_holds WHERE tenant_id=:tenantId AND customer_id=:customerId ORDER BY created_at DESC`,
   {replacements:{tenantId,customerId:rows[0].customerId},type:QueryTypes.SELECT,transaction:tx});
  return {...rows[0],events,holds};
 });
}

export async function createCustomerPrivacyHold(tenantId:string,actorUserId:string,input:{
 customerId:string;holdType:"legal"|"financial"|"dispute"|"operational";reason:string;sourceReference?:string|null;
}){
 return withTenantTransaction(tenantId,async tx=>{
  const customers=await sequelize.query<any>(`SELECT id FROM commerce.customers WHERE tenant_id=:tenantId AND id=:customerId FOR UPDATE`,
   {replacements:{tenantId,customerId:input.customerId},type:QueryTypes.SELECT,transaction:tx});
  if(!customers.length)throw fail("CUSTOMER_PROFILE_NOT_FOUND",404);
  const rows=await sequelize.query<any>(`INSERT INTO commerce.customer_privacy_holds
   (tenant_id,customer_id,hold_type,reason,source_reference,created_by)
   VALUES(:tenantId,:customerId,:holdType,:reason,:sourceReference,:actorUserId)
   RETURNING id,customer_id AS "customerId",hold_type AS "holdType",reason,source_reference AS "sourceReference",active,created_at AS "createdAt"`,
   {replacements:{tenantId,customerId:input.customerId,holdType:input.holdType,reason:input.reason.trim(),
    sourceReference:input.sourceReference?.trim()||null,actorUserId},type:QueryTypes.SELECT,transaction:tx});
  const requests=await sequelize.query<any>(`SELECT id FROM commerce.customer_privacy_requests WHERE tenant_id=:tenantId AND customer_id=:customerId AND request_type='deletion' AND status IN ('requested','processing')`,
   {replacements:{tenantId,customerId:input.customerId},type:QueryTypes.SELECT,transaction:tx});
  for(const request of requests)await event(tx,tenantId,request.id,"blocked_by_hold",actorUserId,{holdId:rows[0].id,holdType:input.holdType});
  return rows[0];
 });
}

export async function releaseCustomerPrivacyHold(tenantId:string,actorUserId:string,holdId:string,note:string){
 if(note.trim().length<5)throw fail("PRIVACY_HOLD_RELEASE_NOTE_REQUIRED",400);
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`UPDATE commerce.customer_privacy_holds SET active=false,released_by=:actorUserId,
   released_at=now(),reason=left(reason||' | Released: '||:note,1000)
   WHERE tenant_id=:tenantId AND id=:holdId AND active
   RETURNING id,customer_id AS "customerId",hold_type AS "holdType",active,released_at AS "releasedAt"`,
   {replacements:{tenantId,holdId,actorUserId,note:note.trim()},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("ACTIVE_PRIVACY_HOLD_NOT_FOUND",404);
  return rows[0];
 });
}

export async function decideCustomerPrivacyRequest(tenantId:string,actorUserId:string,requestId:string,input:{
 decision:"approve"|"reject";note:string;
}){
 if(input.note.trim().length<5)throw fail("PRIVACY_DECISION_NOTE_REQUIRED",400);
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT r.id,r.customer_id,r.request_type,r.status,c.user_id
   FROM commerce.customer_privacy_requests r JOIN commerce.customers c ON c.id=r.customer_id AND c.tenant_id=r.tenant_id
   WHERE r.tenant_id=:tenantId AND r.id=:requestId FOR UPDATE OF r,c`,
   {replacements:{tenantId,requestId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("CUSTOMER_PRIVACY_REQUEST_NOT_FOUND",404);
  const request=rows[0];
  if(request.request_type!=="deletion")throw fail("ONLY_DELETION_REQUESTS_REQUIRE_REVIEW",409);
  if(request.status!=="requested"&&request.status!=="processing")throw fail("CUSTOMER_PRIVACY_REQUEST_NOT_REVIEWABLE",409);
  if(input.decision==="reject"){
   await sequelize.query(`UPDATE commerce.customer_privacy_requests SET status='rejected',decision_by=:actorUserId,
    decision_at=now(),outcome_note=:note,completed_at=now() WHERE tenant_id=:tenantId AND id=:requestId`,
    {replacements:{tenantId,requestId,actorUserId,note:input.note.trim()},transaction:tx});
   await event(tx,tenantId,requestId,"rejected",actorUserId,{note:input.note.trim()});
   return {requestId,status:"rejected"};
  }
  const holds=await sequelize.query<any>(`SELECT id,hold_type,reason FROM commerce.customer_privacy_holds
   WHERE tenant_id=:tenantId AND customer_id=:customerId AND active ORDER BY created_at FOR UPDATE`,
   {replacements:{tenantId,customerId:request.customer_id},type:QueryTypes.SELECT,transaction:tx});
  if(holds.length){
   await sequelize.query(`UPDATE commerce.customer_privacy_requests SET status='processing',decision_by=:actorUserId,
    decision_at=COALESCE(decision_at,now()),outcome_note='Deletion is paused by an active retention/legal hold'
    WHERE tenant_id=:tenantId AND id=:requestId`,{replacements:{tenantId,requestId,actorUserId},transaction:tx});
   await event(tx,tenantId,requestId,"blocked_by_hold",actorUserId,{holdIds:holds.map((h:any)=>h.id),holdTypes:holds.map((h:any)=>h.hold_type)});
   return {requestId,status:"processing",blocked:true,holds:holds.map((h:any)=>({id:h.id,type:h.hold_type,reason:h.reason}))};
  }
  const openOrders=await sequelize.query<any>(`SELECT count(*)::int AS count FROM commerce.orders
   WHERE tenant_id=:tenantId AND customer_id=:customerId
    AND status IN ('awaiting_payment','confirmed','processing','ready_for_pickup','out_for_delivery')`,
   {replacements:{tenantId,customerId:request.customer_id},type:QueryTypes.SELECT,transaction:tx});
  const openRefunds=await sequelize.query<any>(`SELECT count(*)::int AS count FROM commerce.order_refunds r
   JOIN commerce.orders o ON o.id=r.order_id AND o.tenant_id=r.tenant_id
   WHERE r.tenant_id=:tenantId AND o.customer_id=:customerId
    AND r.status IN ('pending_dispatch','submitted','outcome_unknown','manual_review')`,
   {replacements:{tenantId,customerId:request.customer_id},type:QueryTypes.SELECT,transaction:tx});
  const openDisputes=await sequelize.query<any>(`SELECT count(*)::int AS count FROM commerce.order_disputes
   WHERE tenant_id=:tenantId AND customer_id=:customerId AND status IN ('open','evidence_submitted')`,
   {replacements:{tenantId,customerId:request.customer_id},type:QueryTypes.SELECT,transaction:tx});
  if(Number(openOrders[0]?.count??0)>0||Number(openRefunds[0]?.count??0)>0||Number(openDisputes[0]?.count??0)>0){
   const holdType=Number(openDisputes[0]?.count??0)>0?"dispute":Number(openRefunds[0]?.count??0)>0?"financial":"operational";
   const reason=Number(openDisputes[0]?.count??0)>0?"Customer has open payment disputes":Number(openRefunds[0]?.count??0)>0?"Customer has unsettled refunds":"Customer has active orders";
   const hold=await sequelize.query<any>(`INSERT INTO commerce.customer_privacy_holds(tenant_id,customer_id,hold_type,reason,source_reference,created_by)
    VALUES(:tenantId,:customerId,:holdType,:reason,:requestId,:actorUserId) RETURNING id`,
    {replacements:{tenantId,customerId:request.customer_id,holdType,reason,requestId,actorUserId},type:QueryTypes.SELECT,transaction:tx});
   await sequelize.query(`UPDATE commerce.customer_privacy_requests SET status='processing',decision_by=:actorUserId,
    decision_at=COALESCE(decision_at,now()),outcome_note=:reason WHERE tenant_id=:tenantId AND id=:requestId`,
    {replacements:{tenantId,requestId,actorUserId,reason},transaction:tx});
   await event(tx,tenantId,requestId,"blocked_by_hold",actorUserId,{holdId:hold[0].id,reason});
   return {requestId,status:"processing",blocked:true,holdId:hold[0].id,reason};
  }
  const redactedName="Deleted customer "+String(request.customer_id).replace(/-/g,"").slice(0,12);
  await sequelize.query(`UPDATE commerce.orders SET address_snapshot=jsonb_build_object('redacted',true),customer_note=NULL,updated_at=now()
   WHERE tenant_id=:tenantId AND customer_id=:customerId`,{replacements:{tenantId,customerId:request.customer_id},transaction:tx});
  await sequelize.query(`UPDATE commerce.order_cancellation_requests SET reason='[redacted]',resolution_note='[redacted]',updated_at=now()
   WHERE tenant_id=:tenantId AND customer_id=:customerId`,{replacements:{tenantId,customerId:request.customer_id},transaction:tx});
  await sequelize.query(`DELETE FROM commerce.customer_addresses WHERE tenant_id=:tenantId AND customer_id=:customerId`,
   {replacements:{tenantId,customerId:request.customer_id},transaction:tx});
  await sequelize.query(`DELETE FROM commerce.customer_preferences WHERE tenant_id=:tenantId AND customer_id=:customerId`,
   {replacements:{tenantId,customerId:request.customer_id},transaction:tx});
  await sequelize.query(`DELETE FROM commerce.customer_push_devices WHERE tenant_id=:tenantId AND customer_id=:customerId`,
   {replacements:{tenantId,customerId:request.customer_id},transaction:tx});
  await sequelize.query(`DELETE FROM commerce.customer_verified_notification_contacts WHERE tenant_id=:tenantId AND customer_id=:customerId`,{replacements:{tenantId,customerId:request.customer_id},transaction:tx});
  await sequelize.query(`DELETE FROM identity.customer_notification_contact_challenges WHERE tenant_id=:tenantId AND customer_id=:customerId`,{replacements:{tenantId,customerId:request.customer_id},transaction:tx});
  await sequelize.query(`UPDATE commerce.loyalty_referral_codes SET active=false,updated_at=now()
   WHERE tenant_id=:tenantId AND referrer_customer_id=:customerId`,{replacements:{tenantId,customerId:request.customer_id},transaction:tx});
  await sequelize.query(`UPDATE commerce.loyalty_referrals SET status='rejected',rejection_reason='customer_privacy_deletion'
   WHERE tenant_id=:tenantId AND status='pending' AND (referrer_customer_id=:customerId OR referred_customer_id=:customerId)`,
   {replacements:{tenantId,customerId:request.customer_id},transaction:tx});
  await sequelize.query(`UPDATE identity.notification_outbox SET destination='[redacted]',payload='{}'::jsonb,
   user_id=NULL,status=CASE WHEN status IN ('pending','processing') THEN 'cancelled' ELSE status END,updated_at=now()
   WHERE tenant_id=:tenantId AND user_id=:userId`,{replacements:{tenantId,userId:request.user_id},transaction:tx});
  await sequelize.query(`UPDATE commerce.customers SET display_name=:name,email=NULL,phone=NULL,status='blocked',updated_at=now()
   WHERE tenant_id=:tenantId AND id=:customerId`,{replacements:{tenantId,customerId:request.customer_id,name:redactedName},transaction:tx});
  const summary={addressesRemoved:true,preferencesRemoved:true,pushDevicesRemoved:true,verifiedNotificationContactsRemoved:true,verificationChallengesRemoved:true,orderSnapshotsRedacted:true,
   notificationDestinationsRedacted:true,consentHistoryRetained:true,financialOrderHistoryRetained:true,globalIdentityAccountRetained:true};
  await sequelize.query(`UPDATE commerce.customer_privacy_requests SET status='completed',decision_by=:actorUserId,
   decision_at=COALESCE(decision_at,now()),completed_at=now(),reason='[redacted]',outcome_note=:note,
   result_summary=CAST(:summary AS jsonb) WHERE tenant_id=:tenantId AND id=:requestId`,
   {replacements:{tenantId,requestId,actorUserId,note:input.note.trim(),summary:JSON.stringify(summary)},transaction:tx});
  await event(tx,tenantId,requestId,"approved",actorUserId,{note:input.note.trim()});
  await event(tx,tenantId,requestId,"completed",actorUserId,summary);
  return {requestId,status:"completed",summary};
 });
}

export async function getCustomerRetentionPolicy(tenantId:string){
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`INSERT INTO commerce.customer_retention_policies(tenant_id)
   VALUES(:tenantId) ON CONFLICT(tenant_id) DO UPDATE SET updated_at=commerce.customer_retention_policies.updated_at
   RETURNING notification_payload_retention_days AS "notificationPayloadRetentionDays",
    notification_destination_retention_days AS "notificationDestinationRetentionDays",
    privacy_audit_retention_years AS "privacyAuditRetentionYears",updated_at AS "updatedAt"`,
   {replacements:{tenantId},type:QueryTypes.SELECT,transaction:tx});
  return rows[0];
 });
}
export async function updateCustomerRetentionPolicy(tenantId:string,actorUserId:string,input:{
 notificationPayloadRetentionDays:number;notificationDestinationRetentionDays:number;privacyAuditRetentionYears:number;
}){
 if(input.notificationDestinationRetentionDays<input.notificationPayloadRetentionDays)throw fail("DESTINATION_RETENTION_MUST_NOT_PRECEDE_PAYLOAD_RETENTION",400);
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`INSERT INTO commerce.customer_retention_policies
   (tenant_id,notification_payload_retention_days,notification_destination_retention_days,privacy_audit_retention_years,updated_by)
   VALUES(:tenantId,:payloadDays,:destinationDays,:auditYears,:actorUserId)
   ON CONFLICT(tenant_id) DO UPDATE SET notification_payload_retention_days=EXCLUDED.notification_payload_retention_days,
    notification_destination_retention_days=EXCLUDED.notification_destination_retention_days,
    privacy_audit_retention_years=EXCLUDED.privacy_audit_retention_years,updated_by=EXCLUDED.updated_by,updated_at=now()
   RETURNING notification_payload_retention_days AS "notificationPayloadRetentionDays",
    notification_destination_retention_days AS "notificationDestinationRetentionDays",
    privacy_audit_retention_years AS "privacyAuditRetentionYears",updated_at AS "updatedAt"`,
   {replacements:{tenantId,payloadDays:input.notificationPayloadRetentionDays,destinationDays:input.notificationDestinationRetentionDays,
    auditYears:input.privacyAuditRetentionYears,actorUserId},type:QueryTypes.SELECT,transaction:tx});
  return rows[0];
 });
}

export async function runCustomerRetentionBatch(batchSize=200){
 const tenants=await sequelize.query<any>(`SELECT id FROM tenant.tenants ORDER BY id`,{type:QueryTypes.SELECT});
 let tenantsProcessed=0,payloadsRedacted=0,destinationsRedacted=0;
 for(const tenant of tenants){
  const result=await withTenantTransaction(tenant.id,async tx=>{
   await sequelize.query(`INSERT INTO commerce.customer_retention_policies(tenant_id) VALUES(:tenantId) ON CONFLICT(tenant_id) DO NOTHING`,{replacements:{tenantId:tenant.id},transaction:tx});
   const policy=await sequelize.query<any>(`SELECT notification_payload_retention_days,notification_destination_retention_days
    FROM commerce.customer_retention_policies WHERE tenant_id=:tenantId`,
    {replacements:{tenantId:tenant.id},type:QueryTypes.SELECT,transaction:tx});
   if(!policy.length)return {payloads:0,destinations:0};
   const run=await sequelize.query<any>(`INSERT INTO commerce.customer_retention_runs(tenant_id) VALUES(:tenantId) RETURNING id`,
    {replacements:{tenantId:tenant.id},type:QueryTypes.SELECT,transaction:tx});
   const payloads=await sequelize.query<any>(`WITH batch AS(
     SELECT id FROM identity.notification_outbox WHERE tenant_id=:tenantId
      AND status IN ('sent','failed','cancelled') AND created_at<now()-(:days||' days')::interval
      AND payload<>'{}'::jsonb ORDER BY created_at LIMIT :batchSize FOR UPDATE SKIP LOCKED
    ) UPDATE identity.notification_outbox o SET payload='{}'::jsonb,updated_at=now()
      FROM batch WHERE o.id=batch.id RETURNING o.id`,
    {replacements:{tenantId:tenant.id,days:policy[0].notification_payload_retention_days,batchSize},type:QueryTypes.SELECT,transaction:tx});
   const destinations=await sequelize.query<any>(`WITH batch AS(
     SELECT id FROM identity.notification_outbox WHERE tenant_id=:tenantId
      AND status IN ('sent','failed','cancelled') AND created_at<now()-(:days||' days')::interval
      AND destination<>'[redacted]' ORDER BY created_at LIMIT :batchSize FOR UPDATE SKIP LOCKED
    ) UPDATE identity.notification_outbox o SET destination='[redacted]',user_id=NULL,updated_at=now()
      FROM batch WHERE o.id=batch.id RETURNING o.id`,
    {replacements:{tenantId:tenant.id,days:policy[0].notification_destination_retention_days,batchSize},type:QueryTypes.SELECT,transaction:tx});
   await sequelize.query(`UPDATE commerce.customer_retention_runs SET run_completed_at=now(),payloads_redacted=:payloads,
    destinations_redacted=:destinations,status='completed' WHERE id=:runId AND tenant_id=:tenantId`,
    {replacements:{tenantId:tenant.id,runId:run[0].id,payloads:payloads.length,destinations:destinations.length},transaction:tx});
   return {payloads:payloads.length,destinations:destinations.length};
  });
  tenantsProcessed++;payloadsRedacted+=result.payloads;destinationsRedacted+=result.destinations;
 }
 return {tenantsProcessed,payloadsRedacted,destinationsRedacted};
}
