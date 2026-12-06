import { randomUUID, createHash } from "node:crypto";
import { storeManualRepairEvidence } from "../notifications/notification-oncall-p150-manual-repair-evidence-storage.js";
import { Router } from "express";
import { z } from "zod";
import { requireAuth, requireRecentMfa } from "../auth/middleware.js";
import { requirePlatformPermission } from "./authorization.js";
import { createOrganization, listTenants, provisionTenant, setTenantStatus, updateOrganization } from "./service.js";
import { changeSubscriptionWithProration, getSubscriptionPlanChangeHistory } from "./subscription-plan-change-service.js";
import { resolveTenantContext } from "../tenancy/context.js";
import { requireTenantPermission } from "../tenancy/authorization.js";
import { sequelize } from "../db/index.js";
import { QueryTypes } from "sequelize";
import { writeAuditEvent } from "./audit.js";
import { aggregateNotificationLifecycle } from "../notifications/notification-lifecycle-aggregate-contract.js";
import { buildHandoverAnalyticsRates, isValidHandoverAnalyticsRange } from "../notifications/notification-handover-analytics-contract.js";
import { isValidRecoveryProgressAnalyticsRange } from "../notifications/notification-oncall-recovery-progress-analytics-contract.mjs";
import { fingerprintCycleReconciliationFindings, cycleReconciliationExpectedRepairCount } from "../notifications/notification-oncall-cycle-reconciliation-operations-contract.mjs";
import { canRequestVerificationRetry } from "../notifications/notification-oncall-p147-verification-hardening-contract.mjs";
import { validateEvidenceProviderConfiguration, runEvidenceProviderHealthCheck, buildEvidenceProviderContractTestMatrix } from "../notifications/notification-oncall-p154-evidence-provider-contract.mjs";
import { reconcileCarrierShipment } from "../delivery/carrier-adapter.js";
import { validateEvidenceProviderDossier } from "../notifications/notification-oncall-p157-evidence-provider-onboarding.mjs";
import { requestMarketplaceDeliveryManualRelease, approveMarketplaceDeliveryManualRelease, listMarketplaceDeliveryManualReleaseRequests } from "./marketplace-delivery-manual-release-service.js";

export const platformRouter = Router();
platformRouter.use(requireAuth);
platformRouter.get("/platform/delivery/carrier-operations",requirePlatformPermission("platform.delivery.carriers.read"),async(req,res,next)=>{
 try{
  const tenants=await sequelize.query<any>("SELECT id,slug,name FROM tenant.tenants ORDER BY name LIMIT 500",{type:QueryTypes.SELECT});
  const items:any[]=[];
  for(const tenant of tenants){
   const data=await sequelize.transaction(async transaction=>{
    await sequelize.query("SELECT set_config('app.tenant_id',:tenantId,true)",{replacements:{tenantId:tenant.id},transaction});
    const shipments=await sequelize.query<any>(`SELECT carrier_code AS "carrierCode",status,COALESCE(provider_status,'unknown') AS "providerStatus",COUNT(*)::int AS count,MAX(updated_at) AS "lastUpdated",COUNT(*) FILTER(WHERE status IN ('outcome_unknown','manual_review','failed'))::int AS "actionRequired",COUNT(*) FILTER(WHERE status='outcome_unknown')::int AS "unknownOutcomes" FROM delivery.carrier_shipments WHERE tenant_id=:tenantId GROUP BY carrier_code,status,COALESCE(provider_status,'unknown') ORDER BY carrier_code,status`,{replacements:{tenantId:tenant.id},type:QueryTypes.SELECT,transaction});
    const returnShipments=await sequelize.query<any>(`SELECT carrier_code AS "carrierCode",status,COALESCE(provider_status,'unknown') AS "providerStatus",COUNT(*)::int AS count,MAX(updated_at) AS "lastUpdated",COUNT(*) FILTER(WHERE status IN ('outcome_unknown','manual_review','failed'))::int AS "actionRequired" FROM delivery.carrier_return_shipments WHERE tenant_id=:tenantId GROUP BY carrier_code,status,COALESCE(provider_status,'unknown') ORDER BY carrier_code,status`,{replacements:{tenantId:tenant.id},type:QueryTypes.SELECT,transaction});
    return {shipments,returnShipments};
   });
   if(data.shipments.length||data.returnShipments.length)items.push({tenantId:tenant.id,tenantSlug:tenant.slug,tenantName:tenant.name,shipments:data.shipments,returnShipments:data.returnShipments});
  }
  const summary=items.reduce((acc,item)=>{for(const row of item.shipments){acc.total+=row.count;acc.actionRequired+=row.actionRequired;acc.unknownOutcomes+=row.unknownOutcomes;}for(const row of item.returnShipments){acc.returnPickupTotal+=row.count;acc.returnPickupActionRequired+=row.actionRequired;}return acc;},{total:0,actionRequired:0,unknownOutcomes:0,returnPickupTotal:0,returnPickupActionRequired:0});
  return res.json({data:{items,summary,tenantCount:tenants.length,tenantLimit:500,truncated:tenants.length===500}});
 }catch(e){return next(e);}
});


platformRouter.get("/platform/delivery/carrier-operations/tenants/:tenantId/shipments",requirePlatformPermission("platform.delivery.carriers.read"),async(req,res,next)=>{
 try{
  const tenantId=z.string().uuid().safeParse(req.params.tenantId);
  const query=z.object({page:z.coerce.number().int().min(1).max(10000).default(1),perPage:z.coerce.number().int().min(1).max(100).default(50),carrierCode:z.string().regex(/^[A-Za-z0-9_-]{2,60}$/).optional(),status:z.string().regex(/^[a-z_]{1,40}$/).optional(),search:z.string().trim().min(1).max(80).optional()}).strict().safeParse(req.query);
  if(!tenantId.success||!query.success)return res.status(400).json({error:"VALIDATION_ERROR"});
  const data=await sequelize.transaction(async transaction=>{
   await sequelize.query("SELECT set_config('app.tenant_id',:tenantId,true)",{replacements:{tenantId:tenantId.data},transaction});
   const count=await sequelize.query<any>(`SELECT COUNT(*)::int AS total FROM delivery.carrier_shipments s LEFT JOIN delivery.deliveries d ON d.id=s.delivery_id AND d.tenant_id=s.tenant_id LEFT JOIN commerce.orders o ON o.id=d.order_id AND o.tenant_id=d.tenant_id WHERE s.tenant_id=:tenantId AND (:carrierCode IS NULL OR s.carrier_code=:carrierCode) AND (:status IS NULL OR s.status=:status) AND (:search IS NULL OR COALESCE(o.order_number,'') ILIKE '%'||:search||'%' OR COALESCE(s.tracking_code,'') ILIKE '%'||:search||'%')`,{replacements:{tenantId:tenantId.data,carrierCode:query.data.carrierCode??null,status:query.data.status??null,search:query.data.search??null},type:QueryTypes.SELECT,transaction});
   const items=await sequelize.query<any>(`SELECT s.id,s.store_id AS "storeId",s.delivery_id AS "deliveryId",o.order_number AS "orderNumber",s.carrier_code AS "carrierCode",s.status,COALESCE(s.provider_status,'unknown') AS "providerStatus",s.provider_order_id AS "providerOrderId",s.provider_shipment_id AS "providerShipmentId",s.provider_channel_order_id AS "providerChannelOrderId",s.tracking_code AS "trackingCode",s.attempts,s.last_error AS "lastError",s.updated_at AS "updatedAt",s.pickup_requested_at AS "pickupRequestedAt",(SELECT COALESCE(jsonb_agg(jsonb_build_object('id',a.id,'actionCode',a.action_code,'status',a.status,'reason',a.reason,'providerActionId',a.provider_action_id,'createdAt',a.created_at) ORDER BY a.created_at DESC),'[]'::jsonb) FROM delivery.carrier_shipment_actions a WHERE a.tenant_id=s.tenant_id AND a.carrier_shipment_id=s.id) AS actions FROM delivery.carrier_shipments s LEFT JOIN delivery.deliveries d ON d.id=s.delivery_id AND d.tenant_id=s.tenant_id LEFT JOIN commerce.orders o ON o.id=d.order_id AND o.tenant_id=d.tenant_id WHERE s.tenant_id=:tenantId AND (:carrierCode IS NULL OR s.carrier_code=:carrierCode) AND (:status IS NULL OR s.status=:status) AND (:search IS NULL OR COALESCE(o.order_number,'') ILIKE '%'||:search||'%' OR COALESCE(s.tracking_code,'') ILIKE '%'||:search||'%') ORDER BY s.updated_at DESC,s.id DESC LIMIT :limit OFFSET :offset`,{replacements:{tenantId:tenantId.data,carrierCode:query.data.carrierCode??null,status:query.data.status??null,search:query.data.search??null,limit:query.data.perPage,offset:(query.data.page-1)*query.data.perPage},type:QueryTypes.SELECT,transaction});
   return {items,total:count[0]?.total??0,page:query.data.page,perPage:query.data.perPage};
  });
  return res.json({data});
 }catch(e){return next(e);}
});
platformRouter.post("/platform/delivery/carrier-operations/tenants/:tenantId/shipments/:shipmentId/reconcile",requireRecentMfa,requirePlatformPermission("platform.delivery.carriers.manage"),async(req,res,next)=>{
 try{
  const tenantId=z.string().uuid().safeParse(req.params.tenantId),shipmentId=z.string().uuid().safeParse(req.params.shipmentId),body=z.object({reason:z.string().trim().min(10).max(500)}).strict().safeParse(req.body);
  if(!tenantId.success||!shipmentId.success||!body.success)return res.status(400).json({error:"VALIDATION_ERROR"});
  const rows=await sequelize.transaction(async transaction=>{await sequelize.query("SELECT set_config('app.tenant_id',:tenantId,true)",{replacements:{tenantId:tenantId.data},transaction});return sequelize.query<any>("SELECT id,store_id,carrier_code,provider_shipment_id,provider_channel_order_id,status FROM delivery.carrier_shipments WHERE tenant_id=:tenantId AND id=:shipmentId",{replacements:{tenantId:tenantId.data,shipmentId:shipmentId.data},type:QueryTypes.SELECT,transaction});});
  if(!rows.length)return res.status(404).json({error:"CARRIER_SHIPMENT_NOT_FOUND"});
  if(!["shiprocket","delhivery"].includes(rows[0].carrier_code)||(!rows[0].provider_shipment_id&&!rows[0].provider_channel_order_id))return res.status(409).json({error:"PROVIDER_REFERENCE_REQUIRED_FOR_SAFE_RECONCILIATION"});
  const result=await reconcileCarrierShipment(tenantId.data,rows[0].store_id,shipmentId.data);
  await writeAuditEvent({actorUserId:req.auth!.userId,tenantId:tenantId.data,eventType:"platform.delivery.carrier.reconciled",entityType:"carrier_shipment",entityId:shipmentId.data,request:req,metadata:{reason:body.data.reason,status:result.status}});
  return res.json({data:result});
 }catch(e){return next(e);}
});



platformRouter.post('/platform/notifications/delivery/:outboxId/recover', requireRecentMfa, requirePlatformPermission('platform.notifications.delivery.recover'), async (req,res,next)=>{
  const parsed=z.object({tenantId:z.string().uuid(),reason:z.string().trim().min(8).max(500)}).safeParse(req.body);
  if(!parsed.success||!z.string().uuid().safeParse(req.params.outboxId).success)return res.status(400).json({error:'VALIDATION_ERROR'});
  try {
    const data=await sequelize.transaction(async transaction=>{
      await sequelize.query(`SELECT set_config('app.tenant_id',:tenantId,true)`,{replacements:{tenantId:parsed.data.tenantId},transaction});
      const rows=await sequelize.query<any>(`SELECT id,status,attempts,max_attempts,operator_requeue_count,provider_delivery_status,delivery_failure_class FROM identity.notification_outbox
       WHERE id=:outboxId AND tenant_id=:tenantId FOR UPDATE`,{replacements:{outboxId:req.params.outboxId,tenantId:parsed.data.tenantId},type:QueryTypes.SELECT,transaction});
      const row=rows[0];
      if(!row)throw Object.assign(new Error('NOTIFICATION_NOT_FOUND'),{statusCode:404});
      if(row.status!=='dead_letter')throw Object.assign(new Error('NOTIFICATION_NOT_DEAD_LETTER'),{statusCode:409});
      if(['delivered','bounced','complained','permanently_failed'].includes(row.provider_delivery_status)||row.delivery_failure_class==='permanent')throw Object.assign(new Error('NOTIFICATION_PROVIDER_OUTCOME_NOT_RETRYABLE'),{statusCode:409});
      if(['delivered','bounced','complained','permanently_failed'].includes(row.provider_delivery_status)||row.delivery_failure_class==='permanent')throw Object.assign(new Error('NOTIFICATION_PROVIDER_OUTCOME_NOT_RETRYABLE'),{statusCode:409});
      if(Number(row.operator_requeue_count)>=3)throw Object.assign(new Error('NOTIFICATION_RECOVERY_LIMIT_REACHED'),{statusCode:409});
      const nextMax=Math.min(20,Math.max(Number(row.max_attempts),Number(row.attempts))+3);
      if(nextMax<=Number(row.attempts))throw Object.assign(new Error('NOTIFICATION_ATTEMPT_LIMIT_REACHED'),{statusCode:409});
      const updated=await sequelize.query<any>(`UPDATE identity.notification_outbox SET status='pending',max_attempts=:nextMax,
       available_at=now(),lease_expires_at=NULL,last_error_code=NULL,operator_requeue_count=operator_requeue_count+1,updated_at=now()
       WHERE id=:outboxId AND tenant_id=:tenantId AND status='dead_letter'
       RETURNING id,status,attempts,max_attempts,operator_requeue_count`,{replacements:{nextMax,outboxId:req.params.outboxId,tenantId:parsed.data.tenantId},type:QueryTypes.SELECT,transaction});
      await sequelize.query(`INSERT INTO identity.notification_delivery_recovery_events
       (outbox_id,tenant_id,actor_user_id,recovery_number,reason,previous_attempts,previous_max_attempts,new_max_attempts)
       VALUES(:outboxId,:tenantId,:actorUserId,:recoveryNumber,:reason,:attempts,:previousMax,:nextMax)`,
       {replacements:{outboxId:req.params.outboxId,tenantId:parsed.data.tenantId,actorUserId:req.auth!.userId,
        recoveryNumber:Number(row.operator_requeue_count)+1,reason:parsed.data.reason,attempts:Number(row.attempts),previousMax:Number(row.max_attempts),nextMax},transaction});
      return updated[0];
    });
    await writeAuditEvent({actorUserId:req.auth!.userId,tenantId:parsed.data.tenantId,eventType:'platform.notification.delivery.requeued',entityType:'notification_outbox',entityId:req.params.outboxId,request:req,metadata:{reason:parsed.data.reason,recoveryCount:data.operator_requeue_count}});
    return res.json({data});
  } catch(e) { return next(e); }
});

platformRouter.get('/platform/notifications/fallback-policy', requirePlatformPermission('platform.notifications.fallback.read'), async (req,res,next)=>{
  const parsed=z.object({tenantId:z.string().uuid()}).safeParse(req.query);
  if(!parsed.success)return res.status(400).json({error:'VALIDATION_ERROR'});
  try {
    const data=await sequelize.transaction(async transaction=>{
      await sequelize.query(`SELECT set_config('app.tenant_id',:tenantId,true)`,{replacements:{tenantId:parsed.data.tenantId},transaction});
      const rows=await sequelize.query<any>(`SELECT enabled,email_to_sms AS "emailToSms",sms_to_email AS "smsToEmail",
        updated_at AS "updatedAt",updated_by AS "updatedBy" FROM identity.notification_fallback_policies WHERE tenant_id=:tenantId`,
        {replacements:{tenantId:parsed.data.tenantId},type:QueryTypes.SELECT,transaction});
      return rows[0]??{enabled:false,emailToSms:false,smsToEmail:false,updatedAt:null,updatedBy:null};
    });
    return res.json({data});
  } catch(e) { return next(e); }
});

platformRouter.put('/platform/notifications/fallback-policy', requireRecentMfa, requirePlatformPermission('platform.notifications.fallback.manage'), async (req,res,next)=>{
  const parsed=z.object({tenantId:z.string().uuid(),enabled:z.boolean(),emailToSms:z.boolean(),smsToEmail:z.boolean()})
    .refine(v=>!v.enabled||v.emailToSms||v.smsToEmail,{message:'At least one fallback direction is required when enabled'}).safeParse(req.body);
  if(!parsed.success)return res.status(400).json({error:'VALIDATION_ERROR',details:parsed.error.flatten()});
  try {
    const data=await sequelize.transaction(async transaction=>{
      await sequelize.query(`SELECT set_config('app.tenant_id',:tenantId,true)`,{replacements:{tenantId:parsed.data.tenantId},transaction});
      const rows=await sequelize.query<any>(`INSERT INTO identity.notification_fallback_policies
        (tenant_id,enabled,email_to_sms,sms_to_email,updated_by,updated_at)
        VALUES(:tenantId,:enabled,:emailToSms,:smsToEmail,:actor,now())
        ON CONFLICT(tenant_id) DO UPDATE SET enabled=EXCLUDED.enabled,email_to_sms=EXCLUDED.email_to_sms,
          sms_to_email=EXCLUDED.sms_to_email,updated_by=EXCLUDED.updated_by,updated_at=now()
        RETURNING enabled,email_to_sms AS "emailToSms",sms_to_email AS "smsToEmail",updated_at AS "updatedAt",updated_by AS "updatedBy"`,
        {replacements:{...parsed.data,actor:req.auth!.userId},type:QueryTypes.SELECT,transaction});
      return rows[0];
    });
    await writeAuditEvent({actorUserId:req.auth!.userId,tenantId:parsed.data.tenantId,eventType:'platform.notification.fallback_policy.updated',entityType:'notification_fallback_policy',entityId:parsed.data.tenantId,request:req,metadata:{enabled:data.enabled,emailToSms:data.emailToSms,smsToEmail:data.smsToEmail}});
    return res.json({data});
  } catch(e) { return next(e); }
});

platformRouter.get('/platform/notifications/sla', requirePlatformPermission('platform.notifications.delivery.read'), async (req,res,next)=>{
  const parsed=z.object({tenantId:z.string().uuid(),windowHours:z.coerce.number().int().min(1).max(168).default(24),pendingAgeMinutes:z.coerce.number().int().min(5).max(1440).default(30)}).safeParse(req.query);
  if(!parsed.success)return res.status(400).json({error:'VALIDATION_ERROR'});
  try {
    const data=await sequelize.transaction(async transaction=>{
      await sequelize.query(`SELECT set_config('app.tenant_id',:tenantId,true)`,{replacements:{tenantId:parsed.data.tenantId},transaction});
      const metrics=await sequelize.query<any>(`SELECT
        count(*) FILTER(WHERE created_at>=now()-make_interval(hours=>:windowHours))::int AS created,
        count(*) FILTER(WHERE provider_delivery_status='delivered' AND provider_status_at>=now()-make_interval(hours=>:windowHours))::int AS delivered,
        count(*) FILTER(WHERE provider_delivery_status IN ('bounced','complained','permanently_failed') AND provider_status_at>=now()-make_interval(hours=>:windowHours))::int AS provider_failures,
        count(*) FILTER(WHERE status IN ('pending','processing') AND created_at<now()-make_interval(mins=>:pendingAgeMinutes))::int AS pending_over_sla,
        count(*) FILTER(WHERE provider_outcome_unknown_at>=now()-make_interval(hours=>:windowHours))::int AS unknown_outcomes,
        count(*) FILTER(WHERE idempotency_key LIKE 'notification-fallback:%' AND created_at>=now()-make_interval(hours=>:windowHours))::int AS fallback_attempted,
        count(*) FILTER(WHERE idempotency_key LIKE 'notification-fallback:%' AND provider_delivery_status='delivered' AND created_at>=now()-make_interval(hours=>:windowHours) AND provider_status_at>=now()-make_interval(hours=>:windowHours))::int AS fallback_delivered,
        count(*) FILTER(WHERE idempotency_key LIKE 'notification-fallback:%' AND provider_delivery_status IN ('bounced','complained','permanently_failed') AND created_at>=now()-make_interval(hours=>:windowHours) AND provider_status_at>=now()-make_interval(hours=>:windowHours))::int AS fallback_failed
        FROM identity.notification_outbox WHERE tenant_id=:tenantId`,{replacements:{tenantId:parsed.data.tenantId,windowHours:parsed.data.windowHours,pendingAgeMinutes:parsed.data.pendingAgeMinutes},type:QueryTypes.SELECT,transaction});
      const alerts=await sequelize.query(`SELECT id,alert_key,severity,observed_count,threshold_count,window_started_at,window_ended_at,created_at FROM identity.notification_sla_alert_events WHERE tenant_id=:tenantId AND created_at>=now()-interval '7 days' ORDER BY created_at DESC LIMIT 100`,{replacements:{tenantId:parsed.data.tenantId},type:QueryTypes.SELECT,transaction});
      const m=metrics[0]??{};const attempted=Number(m.fallback_attempted??0);const delivered=Number(m.fallback_delivered??0);
      return {windowHours:parsed.data.windowHours,pendingAgeMinutes:parsed.data.pendingAgeMinutes,metrics:m,fallbackEffectiveness:{attempted,delivered,failed:Number(m.fallback_failed??0),deliveryRate:attempted?Math.round(delivered/attempted*10000)/100:0},alerts};
    });
    return res.json({data});
  } catch(e) { return next(e); }
});

platformRouter.get('/platform/notifications/alerts/on-call-capacity-policy', requirePlatformPermission('platform.notifications.delivery.read'), async(req,res,next)=>{
 const parsed=z.object({tenantId:z.string().uuid()}).safeParse(req.query);
 if(!parsed.success)return res.status(400).json({error:'VALIDATION_ERROR'});
 try { const data=await sequelize.transaction(async transaction=>{
  await sequelize.query(`SELECT set_config('app.tenant_id',:tenantId,true)`,{replacements:{tenantId:parsed.data.tenantId},transaction});
  return sequelize.query<any>(`SELECT p.id,p.team_role_id AS "teamRoleId",r.code AS "teamRoleCode",p.max_open_alerts AS "maxOpenAlerts",p.enabled,p.updated_at AS "updatedAt",p.updated_by AS "updatedBy" FROM identity.notification_alert_oncall_capacity_policies p JOIN identity.roles r ON r.id=p.team_role_id WHERE p.tenant_id=:tenantId ORDER BY r.code`,{replacements:{tenantId:parsed.data.tenantId},type:QueryTypes.SELECT,transaction});
 }); return res.json({data}); } catch(e){return next(e);}
});

platformRouter.put('/platform/notifications/alerts/on-call-capacity-policy', requireRecentMfa, requirePlatformPermission('platform.notifications.delivery.manage'), async(req,res,next)=>{
 const parsed=z.object({tenantId:z.string().uuid(),teamRoleId:z.string().uuid(),maxOpenAlerts:z.number().int().min(1).max(100),enabled:z.boolean().default(true)}).safeParse(req.body);
 if(!parsed.success)return res.status(400).json({error:'VALIDATION_ERROR',details:parsed.error.flatten()});
 try { const data=await sequelize.transaction(async transaction=>{
  await sequelize.query(`SELECT set_config('app.tenant_id',:tenantId,true)`,{replacements:{tenantId:parsed.data.tenantId},transaction});
  const rows=await sequelize.query<any>(`INSERT INTO identity.notification_alert_oncall_capacity_policies(tenant_id,team_role_id,max_open_alerts,enabled,updated_by,updated_at)
   VALUES(:tenantId,:teamRoleId,:maxOpenAlerts,:enabled,:actor,now()) ON CONFLICT(tenant_id,team_role_id) DO UPDATE SET max_open_alerts=EXCLUDED.max_open_alerts,enabled=EXCLUDED.enabled,updated_by=EXCLUDED.updated_by,updated_at=now()
   RETURNING id,team_role_id AS "teamRoleId",max_open_alerts AS "maxOpenAlerts",enabled,updated_at AS "updatedAt"`,{replacements:{...parsed.data,actor:req.auth!.userId},type:QueryTypes.SELECT,transaction});
  return rows[0];
 });
 await writeAuditEvent({actorUserId:req.auth!.userId,tenantId:parsed.data.tenantId,eventType:'platform.notification.oncall_capacity_policy.updated',entityType:'notification_alert_oncall_capacity_policy',entityId:data.id,request:req,metadata:{teamRoleId:data.teamRoleId,maxOpenAlerts:data.maxOpenAlerts,enabled:data.enabled}});
 return res.json({data}); } catch(e){return next(e);}
});

platformRouter.get('/platform/notifications/alerts/on-call-coverage-health', requirePlatformPermission('platform.notifications.delivery.read'), async(req,res,next)=>{
 const parsed=z.object({tenantId:z.string().uuid(),includeResolved:z.coerce.boolean().default(false)}).safeParse(req.query);
 if(!parsed.success)return res.status(400).json({error:'VALIDATION_ERROR'});
 try { const data=await sequelize.transaction(async transaction=>{
  await sequelize.query(`SELECT set_config('app.tenant_id',:tenantId,true)`,{replacements:{tenantId:parsed.data.tenantId},transaction});
  const findings=await sequelize.query<any>(`SELECT f.id,f.finding_key AS "findingKey",f.finding_type AS "findingType",f.severity,f.status,f.schedule_id AS "scheduleId",f.workflow_id AS "workflowId",f.operator_user_id AS "operatorUserId",f.title,f.details,f.first_detected_at AS "firstDetectedAt",f.last_detected_at AS "lastDetectedAt",f.resolved_at AS "resolvedAt" FROM identity.notification_alert_oncall_coverage_findings f WHERE f.tenant_id=:tenantId AND (:includeResolved OR f.status='open') ORDER BY CASE f.severity WHEN 'critical' THEN 0 ELSE 1 END,f.last_detected_at DESC LIMIT 300`,{replacements:{tenantId:parsed.data.tenantId,includeResolved:parsed.data.includeResolved},type:QueryTypes.SELECT,transaction});
  const workload=await sequelize.query<any>(`SELECT s.id AS "scheduleId",s.team_role_id AS "teamRoleId",r.code AS "teamRoleCode",s.starts_at AS "startsAt",s.ends_at AS "endsAt",s.timezone,op.id AS "operatorUserId",op.email AS "operatorEmail",CASE WHEN op.id=s.primary_user_id THEN 'primary' ELSE 'backup' END AS "operatorSource",COUNT(w.id) FILTER(WHERE w.status<>'resolved')::int AS "openAlerts",COALESCE(MAX(cp.max_open_alerts) FILTER(WHERE cp.enabled=true),5)::int AS capacity FROM identity.notification_alert_oncall_schedules s JOIN identity.roles r ON r.id=s.team_role_id CROSS JOIN LATERAL (VALUES(s.primary_user_id),(s.backup_user_id)) v(user_id) JOIN identity.users op ON op.id=v.user_id LEFT JOIN identity.notification_alert_oncall_capacity_policies cp ON cp.tenant_id=s.tenant_id AND cp.team_role_id=s.team_role_id LEFT JOIN identity.notification_alert_workflows w ON w.tenant_id=s.tenant_id AND w.owner_user_id=op.id AND w.status<>'resolved' WHERE s.tenant_id=:tenantId AND s.enabled=true AND s.ends_at>now() AND v.user_id IS NOT NULL GROUP BY s.id,s.team_role_id,r.code,s.starts_at,s.ends_at,s.timezone,op.id,op.email,s.primary_user_id ORDER BY s.starts_at,op.email`,{replacements:{tenantId:parsed.data.tenantId},type:QueryTypes.SELECT,transaction});
  const summary=await sequelize.query<any>(`SELECT count(*) FILTER(WHERE status='open')::int AS "openFindings",count(*) FILTER(WHERE status='open' AND severity='critical')::int AS "criticalFindings",count(*) FILTER(WHERE status='open' AND finding_type='upcoming_gap')::int AS "upcomingGaps",count(*) FILTER(WHERE status='open' AND finding_type='uncovered_alert')::int AS "uncoveredAlerts",count(*) FILTER(WHERE status='open' AND finding_type='owner_after_shift')::int AS "expiredOwnerAlerts",count(*) FILTER(WHERE status='open' AND finding_type='operator_overlap')::int AS "operatorConflicts" FROM identity.notification_alert_oncall_coverage_findings WHERE tenant_id=:tenantId`,{replacements:{tenantId:parsed.data.tenantId},type:QueryTypes.SELECT,transaction});
  return {summary:summary[0]??{},findings,workload};
 }); return res.json({data}); } catch(e){return next(e);}
});

platformRouter.get('/platform/notifications/alerts/on-call-handovers', requirePlatformPermission('platform.notifications.delivery.read'), async(req,res,next)=>{
 const parsed=z.object({tenantId:z.string().uuid(),limit:z.coerce.number().int().min(1).max(300).default(100)}).safeParse(req.query);
 if(!parsed.success)return res.status(400).json({error:'VALIDATION_ERROR'});
 try { const data=await sequelize.transaction(async transaction=>{
  await sequelize.query(`SELECT set_config('app.tenant_id',:tenantId,true)`,{replacements:{tenantId:parsed.data.tenantId},transaction});
  return sequelize.query<any>(`SELECT e.id,e.workflow_id AS "workflowId",e.event_type AS "eventType",e.event_key AS "eventKey",e.note,e.metadata,e.occurred_at AS "occurredAt",w.status AS "workflowStatus",w.owner_user_id AS "ownerUserId",a.alert_key AS "alertKey",a.severity
   FROM identity.notification_alert_workflow_events e
   JOIN identity.notification_alert_workflows w ON w.id=e.workflow_id AND w.tenant_id=e.tenant_id
   JOIN identity.notification_sla_alert_events a ON a.id=w.alert_event_id AND a.tenant_id=w.tenant_id
   WHERE e.tenant_id=:tenantId AND e.event_type IN ('handover','handover_uncovered')
   ORDER BY e.occurred_at DESC LIMIT :limit`,{replacements:{tenantId:parsed.data.tenantId,limit:parsed.data.limit},type:QueryTypes.SELECT,transaction});
 }); return res.json({data}); } catch(e){return next(e);}
});

platformRouter.get('/platform/notifications/alerts/on-call-handover-receipts', requirePlatformPermission('platform.notifications.delivery.read'), async(req,res,next)=>{
 const parsed=z.object({tenantId:z.string().uuid(),status:z.enum(['pending','accepted','rejected','superseded']).optional(),limit:z.coerce.number().int().min(1).max(300).default(100)}).safeParse(req.query);
 if(!parsed.success)return res.status(400).json({error:'VALIDATION_ERROR'});
 try { const data=await sequelize.transaction(async transaction=>{
  await sequelize.query(`SELECT set_config('app.tenant_id',:tenantId,true)`,{replacements:{tenantId:parsed.data.tenantId},transaction});
  const receipts=await sequelize.query<any>(`SELECT r.id,r.workflow_id AS "workflowId",r.handover_event_id AS "handoverEventId",r.from_user_id AS "fromUserId",r.to_user_id AS "toUserId",u.email AS "incomingOperatorEmail",r.team_role_id AS "teamRoleId",r.status,r.ack_due_at AS "ackDueAt",r.overdue_at AS "overdueAt",r.response_note AS "responseNote",r.responded_by AS "respondedBy",r.responded_at AS "respondedAt",r.re_escalation_count AS "reEscalationCount",r.created_at AS "createdAt",w.owner_user_id AS "currentOwnerUserId",w.status AS "workflowStatus",a.alert_key AS "alertKey",a.severity
   FROM identity.notification_alert_handover_receipts r JOIN identity.users u ON u.id=r.to_user_id
   JOIN identity.notification_alert_workflows w ON w.id=r.workflow_id AND w.tenant_id=r.tenant_id
   JOIN identity.notification_sla_alert_events a ON a.id=w.alert_event_id AND a.tenant_id=w.tenant_id
   WHERE r.tenant_id=:tenantId AND (:status IS NULL OR r.status=:status)
   ORDER BY CASE WHEN r.status='pending' AND r.ack_due_at<=now() THEN 0 WHEN r.status='pending' THEN 1 ELSE 2 END,r.ack_due_at DESC LIMIT :limit`,
   {replacements:{tenantId:parsed.data.tenantId,status:parsed.data.status??null,limit:parsed.data.limit},type:QueryTypes.SELECT,transaction});
  const events=await sequelize.query<any>(`SELECT e.id,e.receipt_id AS "receiptId",e.event_type AS "eventType",e.event_key AS "eventKey",e.note,e.metadata,e.occurred_at AS "occurredAt" FROM identity.notification_alert_handover_receipt_events e WHERE e.tenant_id=:tenantId ORDER BY e.occurred_at DESC LIMIT 500`,{replacements:{tenantId:parsed.data.tenantId},type:QueryTypes.SELECT,transaction});
  return {receipts,events};
 }); return res.json({data}); } catch(e){return next(e);}
});

platformRouter.get('/platform/notifications/alerts/on-call-handover-analytics', requirePlatformPermission('platform.notifications.delivery.read'), async(req,res,next)=>{
 const parsed=z.object({tenantId:z.string().uuid(),fromDate:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),toDate:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional()}).refine(v=>Boolean(v.fromDate)===Boolean(v.toDate)).safeParse(req.query);
 if(!parsed.success)return res.status(400).json({error:'VALIDATION_ERROR'});
 if(!isValidHandoverAnalyticsRange(parsed.data.fromDate,parsed.data.toDate))return res.status(400).json({error:'INVALID_DATE_RANGE'});
 try { const data=await sequelize.transaction(async transaction=>{
  await sequelize.query(`SELECT set_config('app.tenant_id',:tenantId,true)`,{replacements:{tenantId:parsed.data.tenantId},transaction});
  const replacements={tenantId:parsed.data.tenantId,fromDate:parsed.data.fromDate??null,toDate:parsed.data.toDate??null};
  const base=`FROM identity.notification_alert_handover_receipts r
   JOIN identity.users u ON u.id=r.to_user_id
   JOIN identity.roles team_role ON team_role.id=r.team_role_id
   WHERE r.tenant_id=:tenantId
    AND r.created_at>=COALESCE(CAST(:fromDate AS date),current_date-29)
    AND r.created_at<COALESCE(CAST(:toDate AS date),current_date)+interval '1 day'`;
  const summaryRows=await sequelize.query<any>(`SELECT count(*)::int AS "totalHandovers",
   count(*) FILTER(WHERE r.status='accepted')::int AS accepted,
   count(*) FILTER(WHERE r.status='rejected')::int AS rejected,
   count(*) FILTER(WHERE r.status='pending')::int AS pending,
   count(*) FILTER(WHERE r.status='pending' AND r.ack_due_at<=now())::int AS "overduePending",
   count(*) FILTER(WHERE r.status='superseded')::int AS superseded,
   count(*) FILTER(WHERE r.status='accepted' AND r.responded_at<=r.ack_due_at)::int AS "acceptedWithinSla",
   count(*) FILTER(WHERE r.status='accepted' AND r.responded_at>r.ack_due_at)::int AS "acceptedAfterSla",
   count(*) FILTER(WHERE r.status IN ('accepted','rejected'))::int AS responded,
   round(avg(EXTRACT(EPOCH FROM (r.responded_at-r.created_at))) FILTER(WHERE r.status='accepted')::numeric,1) AS "averageAcceptanceSeconds",
   round((percentile_cont(0.95) WITHIN GROUP(ORDER BY EXTRACT(EPOCH FROM (r.responded_at-r.created_at))) FILTER(WHERE r.status='accepted'))::numeric,1) AS "p95AcceptanceSeconds"
   ${base}`,{replacements,type:QueryTypes.SELECT,transaction});
  const daily=await sequelize.query<any>(`SELECT r.created_at::date::text AS date,count(*)::int AS total,
   count(*) FILTER(WHERE r.status='accepted')::int AS accepted,
   count(*) FILTER(WHERE r.status='rejected')::int AS rejected,
   count(*) FILTER(WHERE r.status='pending')::int AS pending,
   count(*) FILTER(WHERE r.status='pending' AND r.ack_due_at<=now())::int AS overdue
   ${base} GROUP BY r.created_at::date ORDER BY r.created_at::date`,{replacements,type:QueryTypes.SELECT,transaction});
  const operators=await sequelize.query<any>(`SELECT r.to_user_id AS "operatorUserId",u.email AS "operatorEmail",team_role.code AS "teamRoleCode",
   count(*)::int AS total,count(*) FILTER(WHERE r.status='accepted')::int AS accepted,
   count(*) FILTER(WHERE r.status='rejected')::int AS rejected,count(*) FILTER(WHERE r.status='pending')::int AS pending,
   count(*) FILTER(WHERE r.status='pending' AND r.ack_due_at<=now())::int AS overdue,
   count(*) FILTER(WHERE r.status='accepted' AND r.responded_at<=r.ack_due_at)::int AS "acceptedWithinSla",
   round(avg(EXTRACT(EPOCH FROM (r.responded_at-r.created_at))) FILTER(WHERE r.status='accepted')::numeric,1) AS "averageAcceptanceSeconds"
   ${base} GROUP BY r.to_user_id,u.email,team_role.code ORDER BY total DESC,u.email`,{replacements,type:QueryTypes.SELECT,transaction});
  const teams=await sequelize.query<any>(`SELECT r.team_role_id AS "teamRoleId",team_role.code AS "teamRoleCode",count(*)::int AS total,
   count(*) FILTER(WHERE r.status='accepted')::int AS accepted,count(*) FILTER(WHERE r.status='rejected')::int AS rejected,
   count(*) FILTER(WHERE r.status='pending')::int AS pending,count(*) FILTER(WHERE r.status='pending' AND r.ack_due_at<=now())::int AS overdue,
   count(*) FILTER(WHERE r.status='accepted' AND r.responded_at<=r.ack_due_at)::int AS "acceptedWithinSla",
   round(avg(EXTRACT(EPOCH FROM (r.responded_at-r.created_at))) FILTER(WHERE r.status='accepted')::numeric,1) AS "averageAcceptanceSeconds"
   ${base} GROUP BY r.team_role_id,team_role.code ORDER BY total DESC,team_role.code`,{replacements,type:QueryTypes.SELECT,transaction});
  const ageing=await sequelize.query<any>(`SELECT count(*) FILTER(WHERE status='pending' AND ack_due_at>now())::int AS "awaitingWithinDeadline",
   count(*) FILTER(WHERE status='pending' AND ack_due_at<=now() AND now()-ack_due_at<interval '1 hour')::int AS "overdueUnder1Hour",
   count(*) FILTER(WHERE status='pending' AND now()-ack_due_at>=interval '1 hour' AND now()-ack_due_at<interval '4 hours')::int AS "overdue1To4Hours",
   count(*) FILTER(WHERE status='pending' AND now()-ack_due_at>=interval '4 hours' AND now()-ack_due_at<interval '24 hours')::int AS "overdue4To24Hours",
   count(*) FILTER(WHERE status='pending' AND now()-ack_due_at>=interval '24 hours')::int AS "overdueOver24Hours"
   FROM identity.notification_alert_handover_receipts r WHERE r.tenant_id=:tenantId
    AND r.created_at>=COALESCE(CAST(:fromDate AS date),current_date-29)
    AND r.created_at<COALESCE(CAST(:toDate AS date),current_date)+interval '1 day'`,{replacements,type:QueryTypes.SELECT,transaction});
  const events=await sequelize.query<any>(`SELECT e.event_type AS "eventType",count(*)::int AS count FROM identity.notification_alert_handover_receipt_events e
   JOIN identity.notification_alert_handover_receipts r ON r.id=e.receipt_id AND r.tenant_id=e.tenant_id
   WHERE e.tenant_id=:tenantId AND r.created_at>=COALESCE(CAST(:fromDate AS date),current_date-29)
    AND r.created_at<COALESCE(CAST(:toDate AS date),current_date)+interval '1 day'
   GROUP BY e.event_type ORDER BY e.event_type`,{replacements,type:QueryTypes.SELECT,transaction});
  const receipts=await sequelize.query<any>(`SELECT r.id,r.workflow_id AS "workflowId",r.created_at AS "createdAt",r.ack_due_at AS "ackDueAt",r.responded_at AS "respondedAt",r.status,r.overdue_at AS "overdueAt",r.re_escalation_count AS "reEscalationCount",u.email AS "operatorEmail",team_role.code AS "teamRoleCode",r.response_note AS "responseNote"
   ${base} ORDER BY r.created_at DESC LIMIT 1000`,{replacements,type:QueryTypes.SELECT,transaction});
  const m=summaryRows[0]??{};const responded=Number(m.responded??0);const total=Number(m.totalHandovers??0);
  return {range:{fromDate:parsed.data.fromDate??null,toDate:parsed.data.toDate??null,defaultWindowDays:parsed.data.fromDate?null:30},summary:{...m,...buildHandoverAnalyticsRates({totalHandovers:total,responded,accepted:Number(m.accepted??0),acceptedWithinSla:Number(m.acceptedWithinSla??0)})},daily,operators,teams,ageing:ageing[0]??{},events,receipts};
 }); return res.json({data}); } catch(e){return next(e);}
});

platformRouter.post('/platform/notifications/alerts/on-call-handover-receipts/:receiptId/:action', requirePlatformPermission('platform.notifications.delivery.manage'), async(req,res,next)=>{
 const parsed=z.object({tenantId:z.string().uuid(),note:z.string().trim().min(8).max(500)}).safeParse(req.body);
 const action=req.params.action;
 if(!parsed.success||!z.string().uuid().safeParse(req.params.receiptId).success||!['acknowledge','reject'].includes(action))return res.status(400).json({error:'VALIDATION_ERROR'});
 try { const data=await sequelize.transaction(async transaction=>{
  await sequelize.query(`SELECT set_config('app.tenant_id',:tenantId,true)`,{replacements:{tenantId:parsed.data.tenantId},transaction});
  const rows=await sequelize.query<any>(`SELECT r.*,w.owner_user_id,w.status AS workflow_status FROM identity.notification_alert_handover_receipts r JOIN identity.notification_alert_workflows w ON w.id=r.workflow_id AND w.tenant_id=r.tenant_id WHERE r.id=:id AND r.tenant_id=:tenantId FOR UPDATE OF r,w`,{replacements:{id:req.params.receiptId,tenantId:parsed.data.tenantId},type:QueryTypes.SELECT,transaction});
  const receipt=rows[0]; if(!receipt)throw Object.assign(new Error('HANDOVER_RECEIPT_NOT_FOUND'),{statusCode:404});
  if(receipt.status!=='pending')throw Object.assign(new Error('HANDOVER_RECEIPT_ALREADY_FINAL'),{statusCode:409});
  if(receipt.to_user_id!==req.auth!.userId||receipt.owner_user_id!==req.auth!.userId)throw Object.assign(new Error('ONLY_CURRENT_INCOMING_OPERATOR_CAN_RESPOND'),{statusCode:403});
  if(receipt.ack_due_at && new Date(receipt.ack_due_at).getTime()<Date.now())throw Object.assign(new Error('HANDOVER_ACKNOWLEDGEMENT_DEADLINE_EXPIRED'),{statusCode:409});
  if(receipt.workflow_status==='resolved')throw Object.assign(new Error('ALERT_ALREADY_RESOLVED'),{statusCode:409});
  const status=action==='acknowledge'?'accepted':'rejected';
  const updated=await sequelize.query<any>(`UPDATE identity.notification_alert_handover_receipts SET status=:status,response_note=:note,responded_by=:actor,responded_at=now(),updated_at=now() WHERE id=:id AND tenant_id=:tenantId AND status='pending' RETURNING id,status,responded_at AS "respondedAt",response_note AS "responseNote"`,{replacements:{status,note:parsed.data.note,actor:req.auth!.userId,id:req.params.receiptId,tenantId:parsed.data.tenantId},type:QueryTypes.SELECT,transaction});
  if(!updated[0])throw Object.assign(new Error('HANDOVER_RECEIPT_ALREADY_FINAL'),{statusCode:409});
  await sequelize.query(`INSERT INTO identity.notification_alert_handover_receipt_events(tenant_id,receipt_id,actor_user_id,event_type,event_key,note,metadata) VALUES(:tenantId,:id,:actor,:eventType,:eventKey,:note,CAST(:metadata AS jsonb))`,{replacements:{tenantId:parsed.data.tenantId,id:req.params.receiptId,actor:req.auth!.userId,eventType:status,eventKey:`handover-receipt:${req.params.receiptId}:${status}`,note:parsed.data.note,metadata:JSON.stringify({workflowId:receipt.workflow_id})},transaction});
  return updated[0];
 }); await writeAuditEvent({actorUserId:req.auth!.userId,tenantId:parsed.data.tenantId,eventType:`platform.notification.alert.handover_${action}`,entityType:'notification_alert_handover_receipt',entityId:req.params.receiptId,request:req,metadata:{status:data.status}}); return res.json({data}); } catch(e){return next(e);}
});

platformRouter.get('/platform/notifications/alerts/on-call-schedules', requirePlatformPermission('platform.notifications.delivery.read'), async(req,res,next)=>{
 const parsed=z.object({tenantId:z.string().uuid(),from:z.string().datetime().optional(),to:z.string().datetime().optional()}).safeParse(req.query);
 if(!parsed.success)return res.status(400).json({error:'VALIDATION_ERROR'});
 try { const data=await sequelize.transaction(async transaction=>{
  await sequelize.query(`SELECT set_config('app.tenant_id',:tenantId,true)`,{replacements:{tenantId:parsed.data.tenantId},transaction});
  return sequelize.query<any>(`SELECT s.id,s.team_role_id AS "teamRoleId",r.code AS "teamRoleCode",s.primary_user_id AS "primaryUserId",pu.email AS "primaryEmail",s.backup_user_id AS "backupUserId",bu.email AS "backupEmail",s.starts_at AS "startsAt",s.ends_at AS "endsAt",s.timezone,s.enabled,s.created_at AS "createdAt" FROM identity.notification_alert_oncall_schedules s JOIN identity.roles r ON r.id=s.team_role_id JOIN identity.users pu ON pu.id=s.primary_user_id LEFT JOIN identity.users bu ON bu.id=s.backup_user_id WHERE s.tenant_id=:tenantId AND (:from IS NULL OR s.ends_at>=CAST(:from AS timestamptz)) AND (:to IS NULL OR s.starts_at<=CAST(:to AS timestamptz)) ORDER BY s.starts_at DESC LIMIT 200`,{replacements:{tenantId:parsed.data.tenantId,from:parsed.data.from??null,to:parsed.data.to??null},type:QueryTypes.SELECT,transaction});
 }); return res.json({data}); } catch(e){return next(e);}
});

platformRouter.post('/platform/notifications/alerts/on-call-schedules', requireRecentMfa, requirePlatformPermission('platform.notifications.delivery.manage'), async(req,res,next)=>{
 const parsed=z.object({tenantId:z.string().uuid(),teamRoleId:z.string().uuid(),primaryUserId:z.string().uuid(),backupUserId:z.string().uuid().nullable().optional(),startsAt:z.string().datetime(),endsAt:z.string().datetime(),timezone:z.string().min(1).max(64)}).safeParse(req.body);
 if(!parsed.success)return res.status(400).json({error:'VALIDATION_ERROR',details:parsed.error.flatten()});
 if(Date.parse(parsed.data.endsAt)<=Date.parse(parsed.data.startsAt))return res.status(400).json({error:'INVALID_COVERAGE_WINDOW'});
 try { new Intl.DateTimeFormat('en',{timeZone:parsed.data.timezone}).format(new Date(parsed.data.startsAt)); } catch { return res.status(400).json({error:'INVALID_IANA_TIMEZONE'}); }
 try { const data=await sequelize.transaction(async transaction=>{
  await sequelize.query(`SELECT set_config('app.tenant_id',:tenantId,true)`,{replacements:{tenantId:parsed.data.tenantId},transaction});
  const role=await sequelize.query<any>(`SELECT r.id FROM identity.roles r JOIN identity.role_permissions rp ON rp.role_id=r.id JOIN identity.permissions p ON p.id=rp.permission_id AND p.code='platform.notifications.delivery.manage' WHERE r.id=:roleId`,{replacements:{roleId:parsed.data.teamRoleId},type:QueryTypes.SELECT,transaction});
  if(!role[0])throw Object.assign(new Error('ONCALL_ROLE_NOT_AUTHORIZED'),{statusCode:400});
  if(parsed.data.backupUserId===parsed.data.primaryUserId)throw Object.assign(new Error('PRIMARY_AND_BACKUP_MUST_DIFFER'),{statusCode:400});
  const ids=[parsed.data.primaryUserId,...(parsed.data.backupUserId?[parsed.data.backupUserId]:[])];
  const eligible=await sequelize.query<any>(`SELECT u.id FROM identity.users u JOIN identity.user_roles ur ON ur.user_id=u.id AND ur.role_id=:roleId JOIN identity.role_permissions rp ON rp.role_id=ur.role_id JOIN identity.permissions p ON p.id=rp.permission_id AND p.code='platform.notifications.delivery.manage' WHERE u.id=ANY(CAST(:ids AS uuid[])) AND u.status='active'`,{replacements:{roleId:parsed.data.teamRoleId,ids},type:QueryTypes.SELECT,transaction});
  if(eligible.length!==ids.length)throw Object.assign(new Error('ONCALL_OPERATOR_NOT_ACTIVE_OR_AUTHORIZED_FOR_TEAM'),{statusCode:400});
  const conflict=await sequelize.query<any>(`SELECT id FROM identity.notification_alert_oncall_schedules WHERE tenant_id=:tenantId AND enabled=true AND starts_at<CAST(:endsAt AS timestamptz) AND ends_at>CAST(:startsAt AS timestamptz) AND (primary_user_id=ANY(CAST(:ids AS uuid[])) OR backup_user_id=ANY(CAST(:ids AS uuid[]))) LIMIT 1 FOR UPDATE`,{replacements:{tenantId:parsed.data.tenantId,startsAt:parsed.data.startsAt,endsAt:parsed.data.endsAt,ids},type:QueryTypes.SELECT,transaction});
  if(conflict[0])throw Object.assign(new Error('ONCALL_SCHEDULE_CONFLICT'),{statusCode:409});
  const rows=await sequelize.query<any>(`INSERT INTO identity.notification_alert_oncall_schedules(tenant_id,team_role_id,primary_user_id,backup_user_id,starts_at,ends_at,timezone,created_by) VALUES(:tenantId,:teamRoleId,:primaryUserId,:backupUserId,:startsAt,:endsAt,:timezone,:actor) RETURNING id,tenant_id,team_role_id,primary_user_id,backup_user_id,starts_at,ends_at,timezone,enabled,created_at`,{replacements:{...parsed.data,tenantId:parsed.data.tenantId,backupUserId:parsed.data.backupUserId??null,actor:req.auth!.userId},type:QueryTypes.SELECT,transaction});
  const row=rows[0]; await sequelize.query(`INSERT INTO identity.notification_alert_oncall_events(tenant_id,schedule_id,actor_user_id,event_type,event_key,metadata) VALUES(:tenantId,:id,:actor,'created',:eventKey,CAST(:metadata AS jsonb))`,{replacements:{tenantId:parsed.data.tenantId,id:row.id,actor:req.auth!.userId,eventKey:`oncall-created:${row.id}`,metadata:JSON.stringify({timezone:row.timezone,primaryUserId:row.primary_user_id,backupUserId:row.backup_user_id,startsAt:row.starts_at,endsAt:row.ends_at})},transaction});
  return row;
 }); await writeAuditEvent({actorUserId:req.auth!.userId,tenantId:parsed.data.tenantId,eventType:'platform.notification.alert.oncall_schedule.created',entityType:'notification_alert_oncall_schedule',entityId:data.id,request:req,metadata:{timezone:data.timezone}}); return res.status(201).json({data}); } catch(e){return next(e);}
});

platformRouter.post('/platform/notifications/alerts/on-call-schedules/:scheduleId/disable', requireRecentMfa, requirePlatformPermission('platform.notifications.delivery.manage'), async(req,res,next)=>{
 const parsed=z.object({tenantId:z.string().uuid(),reason:z.string().trim().min(8).max(500)}).safeParse(req.body);
 if(!parsed.success||!z.string().uuid().safeParse(req.params.scheduleId).success)return res.status(400).json({error:'VALIDATION_ERROR'});
 try { const data=await sequelize.transaction(async transaction=>{
  await sequelize.query(`SELECT set_config('app.tenant_id',:tenantId,true)`,{replacements:{tenantId:parsed.data.tenantId},transaction});
  const rows=await sequelize.query<any>(`UPDATE identity.notification_alert_oncall_schedules SET enabled=false,updated_at=now() WHERE id=:id AND tenant_id=:tenantId AND enabled=true RETURNING id`,{replacements:{id:req.params.scheduleId,tenantId:parsed.data.tenantId},type:QueryTypes.SELECT,transaction});
  if(!rows[0])throw Object.assign(new Error('ONCALL_SCHEDULE_NOT_FOUND_OR_DISABLED'),{statusCode:404});
  await sequelize.query(`INSERT INTO identity.notification_alert_oncall_events(tenant_id,schedule_id,actor_user_id,event_type,event_key,metadata) VALUES(:tenantId,:id,:actor,'disabled',:eventKey,jsonb_build_object('reason',:reason))`,{replacements:{tenantId:parsed.data.tenantId,id:req.params.scheduleId,actor:req.auth!.userId,eventKey:`oncall-disabled:${req.params.scheduleId}`,reason:parsed.data.reason},transaction});
  return rows[0];
 }); await writeAuditEvent({actorUserId:req.auth!.userId,tenantId:parsed.data.tenantId,eventType:'platform.notification.alert.oncall_schedule.disabled',entityType:'notification_alert_oncall_schedule',entityId:req.params.scheduleId,request:req,metadata:{reason:parsed.data.reason}}); return res.json({data}); } catch(e){return next(e);}
});

platformRouter.post('/platform/notifications/alerts/:workflowId/handover-to-oncall', requireRecentMfa, requirePlatformPermission('platform.notifications.delivery.manage'), async(req,res,next)=>{
 const parsed=z.object({tenantId:z.string().uuid(),note:z.string().trim().min(8).max(500)}).safeParse(req.body);
 if(!parsed.success||!z.string().uuid().safeParse(req.params.workflowId).success)return res.status(400).json({error:'VALIDATION_ERROR'});
 try { const data=await sequelize.transaction(async transaction=>{
  await sequelize.query(`SELECT set_config('app.tenant_id',:tenantId,true)`,{replacements:{tenantId:parsed.data.tenantId},transaction});
  const workflow=await sequelize.query<any>(`SELECT id,status,owner_user_id FROM identity.notification_alert_workflows WHERE id=:id AND tenant_id=:tenantId FOR UPDATE`,{replacements:{id:req.params.workflowId,tenantId:parsed.data.tenantId},type:QueryTypes.SELECT,transaction});
  const current=workflow[0]; if(!current)throw Object.assign(new Error('ALERT_NOT_FOUND'),{statusCode:404}); if(current.status==='resolved')throw Object.assign(new Error('ALERT_ALREADY_RESOLVED'),{statusCode:409});
  const coverage=await sequelize.query<any>(`SELECT s.id AS schedule_id,s.team_role_id,candidate.user_id,candidate.source FROM identity.notification_alert_oncall_schedules s CROSS JOIN LATERAL (VALUES(s.primary_user_id,'primary'::text,1),(s.backup_user_id,'backup'::text,2)) candidate(user_id,source,priority) JOIN identity.users u ON u.id=candidate.user_id AND u.status='active' JOIN identity.user_roles ur ON ur.user_id=u.id AND ur.role_id=s.team_role_id JOIN identity.role_permissions rp ON rp.role_id=ur.role_id JOIN identity.permissions p ON p.id=rp.permission_id AND p.code='platform.notifications.delivery.manage' WHERE s.tenant_id=:tenantId AND s.enabled=true AND s.starts_at<=now() AND s.ends_at>now() AND candidate.user_id IS NOT NULL ORDER BY candidate.priority,s.created_at DESC LIMIT 1 FOR SHARE OF s`,{replacements:{tenantId:parsed.data.tenantId},type:QueryTypes.SELECT,transaction});
  const target=coverage[0]; if(!target)throw Object.assign(new Error('NO_ELIGIBLE_ONCALL_OPERATOR'),{statusCode:409}); if(current.owner_user_id===target.user_id)throw Object.assign(new Error('ALERT_ALREADY_OWNED_BY_ONCALL_OPERATOR'),{statusCode:409});
  const superseded=await sequelize.query<any>(`UPDATE identity.notification_alert_handover_receipts SET status='superseded',updated_at=now() WHERE tenant_id=:tenantId AND workflow_id=:id AND status='pending' RETURNING id`,{replacements:{tenantId:parsed.data.tenantId,id:req.params.workflowId},type:QueryTypes.SELECT,transaction});
  for(const receipt of superseded) await sequelize.query(`INSERT INTO identity.notification_alert_handover_receipt_events(tenant_id,receipt_id,actor_user_id,event_type,event_key,note) VALUES(:tenantId,:receiptId,:actor,'superseded',:eventKey,'A newer manual handover replaced this pending acknowledgement') ON CONFLICT(tenant_id,event_key) DO NOTHING`,{replacements:{tenantId:parsed.data.tenantId,receiptId:receipt.id,actor:req.auth!.userId,eventKey:`handover-receipt:${receipt.id}:superseded:manual:${req.params.workflowId}`},transaction});
  const updated=await sequelize.query<any>(`UPDATE identity.notification_alert_workflows SET owner_user_id=:owner,assignment_role_id=:role,assigned_by_user_id=:actor,assigned_at=now(),updated_at=now() WHERE id=:id AND tenant_id=:tenantId RETURNING id,status,owner_user_id,assignment_role_id,assigned_at`,{replacements:{owner:target.user_id,role:target.team_role_id,actor:req.auth!.userId,id:req.params.workflowId,tenantId:parsed.data.tenantId},type:QueryTypes.SELECT,transaction});
  await sequelize.query(`INSERT INTO identity.notification_alert_workflow_events(tenant_id,workflow_id,actor_user_id,event_type,event_key,note,metadata) VALUES(:tenantId,:id,:actor,'handover',:eventKey,:note,CAST(:metadata AS jsonb))`,{replacements:{tenantId:parsed.data.tenantId,id:req.params.workflowId,actor:req.auth!.userId,eventKey:`oncall-handover:${req.params.workflowId}:${Date.now()}`,note:parsed.data.note,metadata:JSON.stringify({previousOwnerUserId:current.owner_user_id,newOwnerUserId:target.user_id,scheduleId:target.schedule_id,operatorSource:target.source})},transaction});
  return {...updated[0],scheduleId:target.schedule_id,operatorSource:target.source};
 }); await writeAuditEvent({actorUserId:req.auth!.userId,tenantId:parsed.data.tenantId,eventType:'platform.notification.alert.oncall_handover',entityType:'notification_alert_workflow',entityId:req.params.workflowId,request:req,metadata:{ownerUserId:data.owner_user_id,scheduleId:data.scheduleId,operatorSource:data.operatorSource}}); return res.json({data}); } catch(e){return next(e);}
});

platformRouter.get('/platform/notifications/alerts/routing-policy', requirePlatformPermission('platform.notifications.delivery.read'), async(req,res,next)=>{
 const parsed=z.object({tenantId:z.string().uuid()}).safeParse(req.query); if(!parsed.success)return res.status(400).json({error:'VALIDATION_ERROR'});
 try { const data=await sequelize.transaction(async transaction=>{
  await sequelize.query(`SELECT set_config('app.tenant_id',:tenantId,true)`,{replacements:{tenantId:parsed.data.tenantId},transaction});
  const rules=await sequelize.query<any>(`SELECT rr.id,rr.severity,rr.role_id AS "roleId",r.code AS "roleCode",r.name AS "roleName",rr.enabled,rr.updated_at AS "updatedAt" FROM identity.notification_alert_routing_rules rr JOIN identity.roles r ON r.id=rr.role_id WHERE rr.tenant_id=:tenantId ORDER BY rr.severity`,{replacements:{tenantId:parsed.data.tenantId},type:QueryTypes.SELECT,transaction});
  const roles=await sequelize.query<any>(`SELECT DISTINCT r.id,r.code,r.name FROM identity.roles r JOIN identity.role_permissions rp ON rp.role_id=r.id JOIN identity.permissions p ON p.id=rp.permission_id AND p.code='platform.notifications.delivery.manage' ORDER BY r.name`,{type:QueryTypes.SELECT,transaction});
  return {rules,roles};
 }); return res.json({data}); } catch(e){return next(e);}
});

platformRouter.put('/platform/notifications/alerts/routing-policy', requireRecentMfa, requirePlatformPermission('platform.notifications.delivery.manage'), async(req,res,next)=>{
 const parsed=z.object({tenantId:z.string().uuid(),rules:z.array(z.object({severity:z.enum(['warning','critical']),roleId:z.string().uuid(),enabled:z.boolean().default(true)})).max(2)}).safeParse(req.body);
 if(!parsed.success)return res.status(400).json({error:'VALIDATION_ERROR',details:parsed.error.flatten()});
 if(new Set(parsed.data.rules.map(x=>x.severity)).size!==parsed.data.rules.length)return res.status(400).json({error:'DUPLICATE_SEVERITY_RULE'});
 try { const data=await sequelize.transaction(async transaction=>{
  await sequelize.query(`SELECT set_config('app.tenant_id',:tenantId,true)`,{replacements:{tenantId:parsed.data.tenantId},transaction});
  const saved=[];
  for(const rule of parsed.data.rules){
   const valid=await sequelize.query<any>(`SELECT r.id FROM identity.roles r JOIN identity.role_permissions rp ON rp.role_id=r.id JOIN identity.permissions p ON p.id=rp.permission_id AND p.code='platform.notifications.delivery.manage' WHERE r.id=:roleId`,{replacements:{roleId:rule.roleId},type:QueryTypes.SELECT,transaction});
   if(!valid[0])throw Object.assign(new Error('ROUTING_ROLE_NOT_AUTHORIZED'),{statusCode:400});
   const rows=await sequelize.query<any>(`INSERT INTO identity.notification_alert_routing_rules(tenant_id,severity,role_id,enabled,updated_by,updated_at) VALUES(:tenantId,:severity,:roleId,:enabled,:actor,now()) ON CONFLICT(tenant_id,severity) DO UPDATE SET role_id=EXCLUDED.role_id,enabled=EXCLUDED.enabled,updated_by=EXCLUDED.updated_by,updated_at=now() RETURNING id,severity,role_id AS "roleId",enabled,updated_at AS "updatedAt"`,{replacements:{tenantId:parsed.data.tenantId,...rule,actor:req.auth!.userId},type:QueryTypes.SELECT,transaction}); saved.push(rows[0]);
  }
  await sequelize.query(`INSERT INTO identity.notification_alert_workflow_events(tenant_id,workflow_id,actor_user_id,event_type,event_key,note,metadata) SELECT :tenantId,w.id,:actor,'routing_policy_changed','routing-policy:'||gen_random_uuid()::text,'Severity routing policy updated',jsonb_build_object('rules',CAST(:rules AS jsonb)) FROM identity.notification_alert_workflows w WHERE w.tenant_id=:tenantId AND w.status<>'resolved'`,{replacements:{tenantId:parsed.data.tenantId,actor:req.auth!.userId,rules:JSON.stringify(parsed.data.rules)},transaction});
  return saved;
 }); await writeAuditEvent({actorUserId:req.auth!.userId,tenantId:parsed.data.tenantId,eventType:'platform.notification.alert.routing_policy.updated',entityType:'notification_alert_routing_policy',entityId:parsed.data.tenantId,request:req,metadata:{ruleCount:data.length}}); return res.json({data}); } catch(e){return next(e);}
});

platformRouter.post('/platform/notifications/alerts/:workflowId/assign', requireRecentMfa, requirePlatformPermission('platform.notifications.delivery.manage'), async(req,res,next)=>{
 const parsed=z.object({tenantId:z.string().uuid(),ownerUserId:z.string().uuid(),note:z.string().trim().min(4).max(500).optional(),handover:z.boolean().default(false)}).safeParse(req.body);
 if(!parsed.success||!z.string().uuid().safeParse(req.params.workflowId).success)return res.status(400).json({error:'VALIDATION_ERROR'});
 try { const data=await sequelize.transaction(async transaction=>{
  await sequelize.query(`SELECT set_config('app.tenant_id',:tenantId,true)`,{replacements:{tenantId:parsed.data.tenantId},transaction});
  const target=await sequelize.query<any>(`SELECT u.id,ur.role_id FROM identity.users u JOIN identity.user_roles ur ON ur.user_id=u.id JOIN identity.role_permissions rp ON rp.role_id=ur.role_id JOIN identity.permissions p ON p.id=rp.permission_id AND p.code='platform.notifications.delivery.manage' WHERE u.id=:ownerUserId AND u.status='active' ORDER BY ur.role_id LIMIT 1`,{replacements:{ownerUserId:parsed.data.ownerUserId},type:QueryTypes.SELECT,transaction});
  if(!target[0])throw Object.assign(new Error('ASSIGNEE_NOT_ACTIVE_OR_AUTHORIZED'),{statusCode:400});
  const rows=await sequelize.query<any>(`SELECT id,status,owner_user_id,assignment_role_id FROM identity.notification_alert_workflows WHERE id=:id AND tenant_id=:tenantId FOR UPDATE`,{replacements:{id:req.params.workflowId,tenantId:parsed.data.tenantId},type:QueryTypes.SELECT,transaction});
  const current=rows[0]; if(!current)throw Object.assign(new Error('ALERT_NOT_FOUND'),{statusCode:404}); if(current.status==='resolved')throw Object.assign(new Error('ALERT_ALREADY_RESOLVED'),{statusCode:409});
  const ev=current.owner_user_id && current.owner_user_id!==parsed.data.ownerUserId && parsed.data.handover?'handover':current.owner_user_id && current.owner_user_id!==parsed.data.ownerUserId?'reassigned':'assigned';
  const updated=await sequelize.query<any>(`UPDATE identity.notification_alert_workflows SET owner_user_id=:ownerUserId,assignment_role_id=:roleId,assigned_by_user_id=:actor,assigned_at=now(),updated_at=now() WHERE id=:id AND tenant_id=:tenantId RETURNING id,status,owner_user_id,assignment_role_id,assigned_by_user_id,assigned_at`,{replacements:{ownerUserId:parsed.data.ownerUserId,roleId:target[0].role_id,actor:req.auth!.userId,id:req.params.workflowId,tenantId:parsed.data.tenantId},type:QueryTypes.SELECT,transaction});
  await sequelize.query(`INSERT INTO identity.notification_alert_workflow_events(tenant_id,workflow_id,actor_user_id,event_type,event_key,note,metadata) VALUES(:tenantId,:id,:actor,:eventType,:eventKey,:note,jsonb_build_object('previousOwnerUserId',:previousOwner,'newOwnerUserId',:ownerUserId))`,{replacements:{tenantId:parsed.data.tenantId,id:req.params.workflowId,actor:req.auth!.userId,eventType:ev,eventKey:`${ev}:`+req.auth!.userId+':'+Date.now()+':'+parsed.data.ownerUserId,note:parsed.data.note??null,previousOwner:current.owner_user_id,ownerUserId:parsed.data.ownerUserId},transaction});
  return {...updated[0],assignmentEvent:ev};
 }); await writeAuditEvent({actorUserId:req.auth!.userId,tenantId:parsed.data.tenantId,eventType:'platform.notification.alert.'+data.assignmentEvent,entityType:'notification_alert_workflow',entityId:req.params.workflowId,request:req,metadata:{ownerUserId:data.owner_user_id,handover:parsed.data.handover}}); return res.json({data}); } catch(e){return next(e);}
});

platformRouter.get('/platform/notifications/alerts', requirePlatformPermission('platform.notifications.delivery.read'), async (req,res,next)=>{
 const parsed=z.object({tenantId:z.string().uuid(),status:z.enum(['open','acknowledged','resolved','escalated']).optional(),queue:z.enum(['all','unassigned','overdue']).default('all'),limit:z.coerce.number().int().min(1).max(200).default(100)}).safeParse(req.query);
 if(!parsed.success)return res.status(400).json({error:'VALIDATION_ERROR'});
 try { const data=await sequelize.transaction(async transaction=>{
  await sequelize.query(`SELECT set_config('app.tenant_id',:tenantId,true)`,{replacements:{tenantId:parsed.data.tenantId},transaction});
  const rows=await sequelize.query<any>(`SELECT w.id,w.alert_event_id,w.status,w.owner_user_id,w.assignment_role_id,w.assigned_by_user_id,w.assigned_at,w.acknowledged_by,w.acknowledged_at,w.resolved_by,w.resolved_at,w.resolution_note,w.escalation_count,w.next_escalation_at,w.created_at,w.updated_at,a.alert_key,a.severity,a.observed_count,a.threshold_count,a.window_started_at,a.window_ended_at,COALESCE((SELECT jsonb_agg(jsonb_build_object('eventType',e.event_type,'actorUserId',e.actor_user_id,'note',e.note,'occurredAt',e.occurred_at,'metadata',e.metadata) ORDER BY e.occurred_at) FROM identity.notification_alert_workflow_events e WHERE e.workflow_id=w.id AND e.tenant_id=w.tenant_id),'[]'::jsonb) AS history FROM identity.notification_alert_workflows w JOIN identity.notification_sla_alert_events a ON a.id=w.alert_event_id AND a.tenant_id=w.tenant_id WHERE w.tenant_id=:tenantId AND (CAST(:status AS varchar) IS NULL OR w.status=CAST(:status AS varchar)) AND (:queue<>'unassigned' OR (w.owner_user_id IS NULL AND w.status<>'resolved')) AND (:queue<>'overdue' OR (w.status<>'resolved' AND w.next_escalation_at IS NOT NULL AND w.next_escalation_at<=now())) ORDER BY CASE w.status WHEN 'open' THEN 0 WHEN 'escalated' THEN 1 WHEN 'acknowledged' THEN 2 ELSE 3 END,w.created_at DESC LIMIT :limit`,{replacements:{tenantId:parsed.data.tenantId,status:parsed.data.status??null,queue:parsed.data.queue,limit:parsed.data.limit},type:QueryTypes.SELECT,transaction});
  const policy=await sequelize.query<any>(`SELECT enabled,acknowledge_after_minutes AS "acknowledgeAfterMinutes",repeat_after_minutes AS "repeatAfterMinutes",max_escalations AS "maxEscalations",handover_ack_after_minutes AS "handoverAckAfterMinutes",handover_re_escalation_enabled AS "handoverReEscalationEnabled",handover_max_re_escalations AS "handoverMaxReEscalations",updated_at AS "updatedAt" FROM identity.notification_alert_escalation_policies WHERE tenant_id=:tenantId`,{replacements:{tenantId:parsed.data.tenantId},type:QueryTypes.SELECT,transaction});
  return {alerts:rows,escalationPolicy:policy[0]??{enabled:false,acknowledgeAfterMinutes:30,repeatAfterMinutes:60,maxEscalations:3,handoverAckAfterMinutes:15,handoverReEscalationEnabled:false,handoverMaxReEscalations:1}};
 }); return res.json({data}); } catch(e){return next(e);}
});

platformRouter.post('/platform/notifications/alerts/:workflowId/acknowledge', requireRecentMfa, requirePlatformPermission('platform.notifications.delivery.manage'), async(req,res,next)=>{
 const parsed=z.object({tenantId:z.string().uuid(),ownerUserId:z.string().uuid().optional(),note:z.string().trim().max(500).optional()}).safeParse(req.body);
 if(!parsed.success||!z.string().uuid().safeParse(req.params.workflowId).success)return res.status(400).json({error:'VALIDATION_ERROR'});
 try { const data=await sequelize.transaction(async transaction=>{
  await sequelize.query(`SELECT set_config('app.tenant_id',:tenantId,true)`,{replacements:{tenantId:parsed.data.tenantId},transaction});
  const rows=await sequelize.query<any>(`SELECT id,status FROM identity.notification_alert_workflows WHERE id=:id AND tenant_id=:tenantId FOR UPDATE`,{replacements:{id:req.params.workflowId,tenantId:parsed.data.tenantId},type:QueryTypes.SELECT,transaction});
  if(!rows[0])throw Object.assign(new Error('ALERT_NOT_FOUND'),{statusCode:404}); if(rows[0].status==='resolved')throw Object.assign(new Error('ALERT_ALREADY_RESOLVED'),{statusCode:409});
  const updated=await sequelize.query<any>(`UPDATE identity.notification_alert_workflows SET status='acknowledged',owner_user_id=COALESCE(:ownerUserId,owner_user_id,:actor),acknowledged_by=:actor,acknowledged_at=COALESCE(acknowledged_at,now()),updated_at=now() WHERE id=:id AND tenant_id=:tenantId RETURNING *`,{replacements:{ownerUserId:parsed.data.ownerUserId??null,actor:req.auth!.userId,id:req.params.workflowId,tenantId:parsed.data.tenantId},type:QueryTypes.SELECT,transaction});
  await sequelize.query(`INSERT INTO identity.notification_alert_workflow_events(tenant_id,workflow_id,actor_user_id,event_type,event_key,note) VALUES(:tenantId,:id,:actor,'acknowledged','ack:'||gen_random_uuid()::text,:note)`,{replacements:{tenantId:parsed.data.tenantId,id:req.params.workflowId,actor:req.auth!.userId,note:parsed.data.note??null},transaction}); return updated[0];
 }); await writeAuditEvent({actorUserId:req.auth!.userId,tenantId:parsed.data.tenantId,eventType:'platform.notification.alert.acknowledged',entityType:'notification_alert_workflow',entityId:req.params.workflowId,request:req,metadata:{ownerUserId:parsed.data.ownerUserId??null}}); return res.json({data}); } catch(e){return next(e);}
});

platformRouter.post('/platform/notifications/alerts/:workflowId/resolve', requireRecentMfa, requirePlatformPermission('platform.notifications.delivery.manage'), async(req,res,next)=>{
 const parsed=z.object({tenantId:z.string().uuid(),resolutionNote:z.string().trim().min(8).max(2000)}).safeParse(req.body);
 if(!parsed.success||!z.string().uuid().safeParse(req.params.workflowId).success)return res.status(400).json({error:'VALIDATION_ERROR'});
 try { const data=await sequelize.transaction(async transaction=>{
  await sequelize.query(`SELECT set_config('app.tenant_id',:tenantId,true)`,{replacements:{tenantId:parsed.data.tenantId},transaction});
  const rows=await sequelize.query<any>(`SELECT id,status FROM identity.notification_alert_workflows WHERE id=:id AND tenant_id=:tenantId FOR UPDATE`,{replacements:{id:req.params.workflowId,tenantId:parsed.data.tenantId},type:QueryTypes.SELECT,transaction});
  if(!rows[0])throw Object.assign(new Error('ALERT_NOT_FOUND'),{statusCode:404}); if(rows[0].status==='resolved')throw Object.assign(new Error('ALERT_ALREADY_RESOLVED'),{statusCode:409});
  const updated=await sequelize.query<any>(`UPDATE identity.notification_alert_workflows SET status='resolved',resolved_by=:actor,resolved_at=now(),resolution_note=:note,next_escalation_at=NULL,updated_at=now() WHERE id=:id AND tenant_id=:tenantId RETURNING *`,{replacements:{actor:req.auth!.userId,note:parsed.data.resolutionNote,id:req.params.workflowId,tenantId:parsed.data.tenantId},type:QueryTypes.SELECT,transaction});
  const pendingReceipts=await sequelize.query<any>(`UPDATE identity.notification_alert_handover_receipts SET status='superseded',updated_at=now() WHERE tenant_id=:tenantId AND workflow_id=:id AND status='pending' RETURNING id`,{replacements:{tenantId:parsed.data.tenantId,id:req.params.workflowId},type:QueryTypes.SELECT,transaction});
  for(const receipt of pendingReceipts) await sequelize.query(`INSERT INTO identity.notification_alert_handover_receipt_events(tenant_id,receipt_id,actor_user_id,event_type,event_key,note) VALUES(:tenantId,:receiptId,:actor,'superseded',:eventKey,'Alert resolution closed the pending handover acknowledgement') ON CONFLICT(tenant_id,event_key) DO NOTHING`,{replacements:{tenantId:parsed.data.tenantId,receiptId:receipt.id,actor:req.auth!.userId,eventKey:`handover-receipt:${receipt.id}:superseded:resolved:${req.params.workflowId}`},transaction});
  await sequelize.query(`INSERT INTO identity.notification_alert_workflow_events(tenant_id,workflow_id,actor_user_id,event_type,event_key,note) VALUES(:tenantId,:id,:actor,'resolved','resolve:'||gen_random_uuid()::text,:note)`,{replacements:{tenantId:parsed.data.tenantId,id:req.params.workflowId,actor:req.auth!.userId,note:parsed.data.resolutionNote},transaction}); return updated[0];
 }); await writeAuditEvent({actorUserId:req.auth!.userId,tenantId:parsed.data.tenantId,eventType:'platform.notification.alert.resolved',entityType:'notification_alert_workflow',entityId:req.params.workflowId,request:req,metadata:{resolutionNote:parsed.data.resolutionNote}}); return res.json({data}); } catch(e){return next(e);}
});

platformRouter.put('/platform/notifications/alerts/escalation-policy', requireRecentMfa, requirePlatformPermission('platform.notifications.delivery.manage'), async(req,res,next)=>{
 const parsed=z.object({tenantId:z.string().uuid(),enabled:z.boolean(),acknowledgeAfterMinutes:z.number().int().min(5).max(10080),repeatAfterMinutes:z.number().int().min(15).max(10080),maxEscalations:z.number().int().min(1).max(10),handoverAckAfterMinutes:z.number().int().min(1).max(10080).default(15),handoverReEscalationEnabled:z.boolean().default(false),handoverMaxReEscalations:z.number().int().min(0).max(5).default(1)}).safeParse(req.body);
 if(!parsed.success)return res.status(400).json({error:'VALIDATION_ERROR',details:parsed.error.flatten()});
 try {const data=await sequelize.transaction(async transaction=>{await sequelize.query(`SELECT set_config('app.tenant_id',:tenantId,true)`,{replacements:{tenantId:parsed.data.tenantId},transaction});const rows=await sequelize.query<any>(`INSERT INTO identity.notification_alert_escalation_policies(tenant_id,enabled,acknowledge_after_minutes,repeat_after_minutes,max_escalations,handover_ack_after_minutes,handover_re_escalation_enabled,handover_max_re_escalations,updated_by,updated_at) VALUES(:tenantId,:enabled,:acknowledgeAfterMinutes,:repeatAfterMinutes,:maxEscalations,:handoverAckAfterMinutes,:handoverReEscalationEnabled,:handoverMaxReEscalations,:actor,now()) ON CONFLICT(tenant_id) DO UPDATE SET enabled=EXCLUDED.enabled,acknowledge_after_minutes=EXCLUDED.acknowledge_after_minutes,repeat_after_minutes=EXCLUDED.repeat_after_minutes,max_escalations=EXCLUDED.max_escalations,handover_ack_after_minutes=EXCLUDED.handover_ack_after_minutes,handover_re_escalation_enabled=EXCLUDED.handover_re_escalation_enabled,handover_max_re_escalations=EXCLUDED.handover_max_re_escalations,updated_by=EXCLUDED.updated_by,updated_at=now() RETURNING enabled,acknowledge_after_minutes AS "acknowledgeAfterMinutes",repeat_after_minutes AS "repeatAfterMinutes",max_escalations AS "maxEscalations",handover_ack_after_minutes AS "handoverAckAfterMinutes",handover_re_escalation_enabled AS "handoverReEscalationEnabled",handover_max_re_escalations AS "handoverMaxReEscalations"`,{replacements:{...parsed.data,actor:req.auth!.userId},type:QueryTypes.SELECT,transaction});return rows[0];});await writeAuditEvent({actorUserId:req.auth!.userId,tenantId:parsed.data.tenantId,eventType:'platform.notification.alert.escalation_policy.updated',entityType:'notification_alert_escalation_policy',entityId:parsed.data.tenantId,request:req,metadata:data});return res.json({data});}catch(e){return next(e);}
});

platformRouter.get('/platform/notifications/delivery', requirePlatformPermission('platform.notifications.delivery.read'), async (req,res,next)=>{
  const parsed=z.object({tenantId:z.string().uuid(),limit:z.coerce.number().int().min(1).max(200).default(50)}).safeParse(req.query);
  if(!parsed.success)return res.status(400).json({error:'VALIDATION_ERROR'});
  try {
    const data=await sequelize.transaction(async transaction=>{
      await sequelize.query(`SELECT set_config('app.tenant_id',:tenantId,true)`,{replacements:{tenantId:parsed.data.tenantId},transaction});
      const summary=await sequelize.query(`SELECT status,channel,provider_delivery_status,delivery_failure_class,count(*)::int AS count FROM identity.notification_outbox WHERE tenant_id=:tenantId GROUP BY status,channel,provider_delivery_status,delivery_failure_class ORDER BY status,channel,provider_delivery_status`,{replacements:{tenantId:parsed.data.tenantId},type:QueryTypes.SELECT,transaction});
      const events=await sequelize.query(`SELECT a.id,a.outbox_id,a.attempt_number,a.event_type,a.error_code,a.provider_message_id,a.occurred_at,o.template_code,o.channel,o.status AS current_status,o.operator_requeue_count,o.provider_delivery_status,o.delivery_failure_class,o.fallback_channel,o.fallback_dispatched_at,o.fallback_outbox_id FROM identity.notification_delivery_attempts a JOIN identity.notification_outbox o ON o.id=a.outbox_id WHERE a.tenant_id=:tenantId ORDER BY a.occurred_at DESC,a.id DESC LIMIT :limit`,{replacements:{tenantId:parsed.data.tenantId,limit:parsed.data.limit},type:QueryTypes.SELECT,transaction});
      const recoveries=await sequelize.query(`SELECT id,outbox_id,actor_user_id,recovery_number,reason,previous_attempts,previous_max_attempts,new_max_attempts,occurred_at FROM identity.notification_delivery_recovery_events WHERE tenant_id=:tenantId ORDER BY occurred_at DESC LIMIT :limit`,{replacements:{tenantId:parsed.data.tenantId,limit:parsed.data.limit},type:QueryTypes.SELECT,transaction});
      const lifecycles=await sequelize.query(`SELECT parent.id AS parent_outbox_id,parent.template_code,parent.channel AS primary_channel,
        parent.status AS primary_status,parent.provider_delivery_status AS primary_provider_status,parent.provider_outcome_unknown_at AS primary_outcome_unknown_at,parent.fallback_channel,
        parent.fallback_dispatched_at,parent.fallback_outbox_id,child.channel AS fallback_channel_actual,
        child.status AS fallback_status,child.provider_delivery_status AS fallback_provider_status,child.provider_outcome_unknown_at AS fallback_outcome_unknown_at,
        child.sent_at AS fallback_sent_at,child.provider_delivery_status_at AS fallback_provider_status_at,
        CASE WHEN parent.fallback_outbox_id IS NULL THEN 'not_created'
          WHEN child.id IS NULL THEN 'link_inconsistent'
          WHEN child.provider_delivery_status='delivered' THEN 'fallback_delivered'
          WHEN child.provider_delivery_status IN ('bounced','permanently_failed') THEN 'fallback_failed'
          WHEN child.status='cancelled' THEN 'fallback_cancelled'
          WHEN child.status='dead_letter' THEN 'fallback_dead_letter'
          WHEN child.provider_outcome_unknown_at IS NOT NULL THEN 'fallback_outcome_unknown'
          WHEN child.status='sent' THEN 'fallback_sent_unconfirmed'
          ELSE 'fallback_queued' END AS lifecycle_status
        FROM identity.notification_outbox parent LEFT JOIN identity.notification_outbox child
          ON child.id=parent.fallback_outbox_id AND child.tenant_id=parent.tenant_id
        WHERE parent.tenant_id=:tenantId AND (parent.fallback_outbox_id IS NOT NULL OR parent.idempotency_key LIKE 'notification-fallback:%')
        ORDER BY parent.updated_at DESC LIMIT :limit`,{replacements:{tenantId:parsed.data.tenantId,limit:parsed.data.limit},type:QueryTypes.SELECT,transaction});
      const lifecycleRows=lifecycles.map((row:any)=>{
        const aggregate=aggregateNotificationLifecycle({primaryStatus:row.primary_status,primaryProviderStatus:row.primary_provider_status,primaryOutcomeUnknownAt:row.primary_outcome_unknown_at,fallbackOutboxId:row.fallback_outbox_id,fallbackStatus:row.fallback_status,fallbackProviderStatus:row.fallback_provider_status,fallbackOutcomeUnknownAt:row.fallback_outcome_unknown_at});
        return {...row,aggregate_status:aggregate.status,requires_operator_attention:aggregate.requiresOperatorAttention,lifecycle_terminal:aggregate.terminal};
      });
      const lifecycleSummary=lifecycleRows.reduce((acc:any,row:any)=>{acc.total++;acc.byStatus[row.aggregate_status]=(acc.byStatus[row.aggregate_status]??0)+1;if(row.requires_operator_attention)acc.requiresOperatorAttention++;return acc;},{total:0,requiresOperatorAttention:0,byStatus:{}});
      return {summary,events,recoveries,lifecycles:lifecycleRows,lifecycleSummary};
    });
    return res.json({data});
  } catch(e) { return next(e); }
});

const provisionSchema = z.object({
  name: z.string().trim().min(2).max(180),
  slug: z.string().trim().min(3).max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  ownerUserId: z.string().uuid(),
  planCode: z.string().min(2).max(60)
});
platformRouter.get("/platform/tenants", requirePlatformPermission("platform.tenants.read"), async (_req,res,next) => {
  try { return res.json({ data: await listTenants() }); } catch(e) { return next(e); }
});
platformRouter.post("/platform/tenants", requirePlatformPermission("platform.tenants.create"), async (req,res,next) => {
  try {
    const parsed = provisionSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "VALIDATION_ERROR", details: parsed.error.flatten() });
    const data = await provisionTenant({ ...parsed.data, actorUserId: req.auth!.userId, request: req });
    return res.status(201).json({ data });
  } catch(e) { return next(e); }
});
platformRouter.patch("/platform/tenants/:tenantId/status", requirePlatformPermission("platform.tenants.manage"), async (req,res,next) => {
  try {
    const parsed = z.object({ status: z.enum(["active","suspended","closed"]) }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "VALIDATION_ERROR", details: parsed.error.flatten() });
    const data = await setTenantStatus({ tenantId: req.params.tenantId, status: parsed.data.status, actorUserId: req.auth!.userId, request: req });
    return res.json({ data });
  } catch(e) { return next(e); }
});
platformRouter.post("/platform/tenants/:tenantId/subscription", requirePlatformPermission("platform.subscriptions.manage"), async (req,res,next) => {
  try {
    const tenantId=z.string().uuid().safeParse(req.params.tenantId);
    if(!tenantId.success)return res.status(400).json({error:"INVALID_TENANT_ID"});
    const parsed = z.object({ planCode: z.string().min(2).max(60), effective:z.enum(["immediate","period_end"]).optional(),
      idempotencyKey:z.string().min(8).max(160).optional() }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "VALIDATION_ERROR", details: parsed.error.flatten() });
    const data = await changeSubscriptionWithProration({ tenantId: tenantId.data, planCode: parsed.data.planCode,
      effective:parsed.data.effective??"immediate",idempotencyKey:parsed.data.idempotencyKey??randomUUID(),actorUserId: req.auth!.userId });
    return res.json({ data });
  } catch(e) { return next(e); }
});
platformRouter.get("/platform/tenants/:tenantId/subscription/plan-changes",requirePlatformPermission("platform.subscriptions.manage"),async(req,res,next)=>{
 try{const tenantId=z.string().uuid().safeParse(req.params.tenantId);if(!tenantId.success)return res.status(400).json({error:"INVALID_TENANT_ID"});return res.json({data:await getSubscriptionPlanChangeHistory(tenantId.data)});}catch(e){return next(e);}
});

const organizationSchema = z.object({ name: z.string().trim().min(2).max(180), legalName: z.string().max(220).nullable().optional() });
const tenantOrgRouter = Router({ mergeParams: true });
tenantOrgRouter.use(requireAuth, resolveTenantContext);
tenantOrgRouter.post("/organizations", requireTenantPermission("organization.create"), async (req,res,next) => {
  try {
    const parsed=organizationSchema.safeParse(req.body);
    if(!parsed.success) return res.status(400).json({error:"VALIDATION_ERROR",details:parsed.error.flatten()});
    const data=await createOrganization({tenantId:req.tenant!.tenantId,...parsed.data,actorUserId:req.auth!.userId,request:req});
    return res.status(201).json({data});
  } catch(e) { return next(e); }
});
tenantOrgRouter.patch("/organizations/:organizationId", requireTenantPermission("organization.update"), async (req,res,next) => {
  try {
    const parsed=organizationSchema.safeParse(req.body);
    if(!parsed.success) return res.status(400).json({error:"VALIDATION_ERROR",details:parsed.error.flatten()});
    const data=await updateOrganization({tenantId:req.tenant!.tenantId,organizationId:req.params.organizationId,...parsed.data,actorUserId:req.auth!.userId,request:req});
    return res.json({data});
  } catch(e) { return next(e); }
});
platformRouter.use("/tenant/:tenantSlug", tenantOrgRouter);


platformRouter.post('/platform/security/roles', requireRecentMfa, requirePlatformPermission('platform.roles.manage'), async (req,res,next)=>{
  const parsed=z.object({code:z.string().trim().min(3).max(100).regex(/^[a-z][a-z0-9_.-]+$/),name:z.string().trim().min(2).max(150),permissionCodes:z.array(z.string().min(2).max(150)).max(200)}).safeParse(req.body);
  if(!parsed.success)return res.status(400).json({error:'VALIDATION_ERROR'});
  try {const role=await sequelize.transaction(async transaction=>{
    const rows=await sequelize.query<{id:string;code:string;name:string}>(`INSERT INTO identity.roles(code,name) VALUES(:code,:name) RETURNING id,code,name`,{replacements:{code:parsed.data.code,name:parsed.data.name},type:QueryTypes.SELECT,transaction});
    const permissions=await sequelize.query<{id:string;code:string}>(`SELECT id,code FROM identity.permissions WHERE code IN (:codes)`,{replacements:{codes:parsed.data.permissionCodes.length?parsed.data.permissionCodes:['__none__']},type:QueryTypes.SELECT,transaction});
    if(permissions.length!==new Set(parsed.data.permissionCodes).size)throw new Error('UNKNOWN_PERMISSION_CODE');
    for(const permission of permissions)await sequelize.query(`INSERT INTO identity.role_permissions(role_id,permission_id) VALUES(:roleId,:permissionId)`,{replacements:{roleId:rows[0].id,permissionId:permission.id},transaction});return rows[0];
  });await writeAuditEvent({actorUserId:req.auth!.userId,eventType:'platform.role.created',entityType:'role',entityId:role.id,request:req,metadata:{code:role.code}});return res.status(201).json({data:role});
  }catch(e){if(e instanceof Error&&e.message==='UNKNOWN_PERMISSION_CODE')return res.status(400).json({error:e.message});return next(e);}
});
platformRouter.get('/platform/security/events', requirePlatformPermission('platform.security.events.read'), async (req,res,next)=>{
  const parsed=z.object({limit:z.coerce.number().int().min(1).max(200).default(50),before:z.string().datetime().optional(),tenantId:z.string().uuid().optional()}).safeParse(req.query);
  if(!parsed.success)return res.status(400).json({error:'VALIDATION_ERROR'});
  try {const data=await sequelize.query(
    `SELECT id,actor_user_id,tenant_id,event_type,outcome,request_id,ip_address,user_agent,metadata,created_at
       FROM platform.security_events
      WHERE (:before IS NULL OR created_at<:before) AND (:tenantId IS NULL OR tenant_id=:tenantId)
      ORDER BY created_at DESC,id DESC LIMIT :limit`,
    {replacements:{before:parsed.data.before??null,tenantId:parsed.data.tenantId??null,limit:parsed.data.limit},type:QueryTypes.SELECT});return res.json({data});}catch(e){return next(e);}
});
platformRouter.get('/platform/security/roles', requirePlatformPermission('platform.roles.manage'), async (_req,res,next)=>{
  try {const data=await sequelize.query(`SELECT r.id,r.code,r.name,COALESCE(jsonb_agg(p.code) FILTER(WHERE p.code IS NOT NULL),'[]'::jsonb) permissions FROM identity.roles r LEFT JOIN identity.role_permissions rp ON rp.role_id=r.id LEFT JOIN identity.permissions p ON p.id=rp.permission_id GROUP BY r.id ORDER BY r.code`,{type:QueryTypes.SELECT});return res.json({data});}catch(e){return next(e);}
});
platformRouter.put('/platform/security/users/:userId/roles', requireRecentMfa, requirePlatformPermission('platform.roles.manage'), async (req,res,next)=>{
  const parsed=z.object({roleIds:z.array(z.string().uuid()).max(100)}).safeParse(req.body);if(!parsed.success)return res.status(400).json({error:'VALIDATION_ERROR'});
  try {const result=await sequelize.transaction(async transaction=>{
    const user=await sequelize.query<{id:string}>(`SELECT id FROM identity.users WHERE id=:userId AND status='active' FOR UPDATE`,{replacements:{userId:req.params.userId},type:QueryTypes.SELECT,transaction});if(!user.length)throw new Error('USER_NOT_FOUND');
    const roles=await sequelize.query<{id:string}>(`SELECT id FROM identity.roles WHERE id IN (:ids)`,{replacements:{ids:parsed.data.roleIds.length?parsed.data.roleIds:['00000000-0000-0000-0000-000000000000']},type:QueryTypes.SELECT,transaction});if(roles.length!==new Set(parsed.data.roleIds).size)throw new Error('ROLE_NOT_FOUND');
    await sequelize.query(`DELETE FROM platform.platform_roles WHERE user_id=:userId`,{replacements:{userId:req.params.userId},transaction});
    for(const role of roles)await sequelize.query(`INSERT INTO platform.platform_roles(user_id,role_id) VALUES(:userId,:roleId)`,{replacements:{userId:req.params.userId,roleId:role.id},transaction});return roles.length;
  });await writeAuditEvent({actorUserId:req.auth!.userId,eventType:'platform.user.roles.updated',entityType:'user',entityId:req.params.userId,request:req,metadata:{roleCount:result}});return res.json({data:{assignedRoles:result}});
  }catch(e){if(e instanceof Error&&['USER_NOT_FOUND','ROLE_NOT_FOUND'].includes(e.message))return res.status(404).json({error:e.message});return next(e);}
});

// Durable on-call worker history. Run summaries are operational metadata; tenant
// batch and retry rows are read only after setting the requested tenant context
// so forced RLS remains effective for every tenant-scoped query.
platformRouter.get('/platform/notifications/on-call-worker-history', requirePlatformPermission('platform.notifications.delivery.read'), async (req,res,next)=>{
  const parsed=z.object({tenantId:z.string().uuid(),limit:z.coerce.number().int().min(1).max(100).default(25)}).safeParse(req.query);
  if(!parsed.success)return res.status(400).json({error:'VALIDATION_ERROR',details:parsed.error.flatten()});
  try {
    const data=await sequelize.transaction(async transaction=>{
      await sequelize.query(`SELECT set_config('app.tenant_id',:tenantId,true)`,{replacements:{tenantId:parsed.data.tenantId},transaction});
      const runs=await sequelize.query<any>(`SELECT id AS "runId",worker_name AS "workerName",status,
        started_at AS "startedAt",finished_at AS "finishedAt",duration_ms AS "durationMs",metrics,stats
        FROM identity.notification_oncall_worker_runs ORDER BY started_at DESC LIMIT :limit`,
        {replacements:{limit:parsed.data.limit},type:QueryTypes.SELECT,transaction});
      const batches=await sequelize.query<any>(`SELECT id,run_id AS "runId",worker_name AS "workerName",batch_number AS "batchNumber",
        status,started_at AS "startedAt",finished_at AS "finishedAt",duration_ms AS "durationMs",error_code AS "errorCode",error_class AS "errorClass"
        FROM identity.notification_oncall_worker_batches WHERE tenant_id=:tenantId ORDER BY started_at DESC LIMIT :limit`,
        {replacements:{tenantId:parsed.data.tenantId,limit:Math.min(200,parsed.data.limit*4)},type:QueryTypes.SELECT,transaction});
      const events=await sequelize.query<any>(`SELECT id,run_id AS "runId",worker_name AS "workerName",event_type AS "eventType",
        attempt,max_attempts AS "maxAttempts",sqlstate,error_class AS "errorClass",occurred_at AS "occurredAt"
        FROM identity.notification_oncall_worker_events WHERE tenant_id=:tenantId ORDER BY occurred_at DESC LIMIT :limit`,
        {replacements:{tenantId:parsed.data.tenantId,limit:Math.min(200,parsed.data.limit*4)},type:QueryTypes.SELECT,transaction});
      const lastSuccessful=await sequelize.query<any>(`SELECT DISTINCT ON(worker_name) worker_name AS "workerName",finished_at AS "lastSuccessfulRunAt"
        FROM identity.notification_oncall_worker_runs WHERE status='succeeded' ORDER BY worker_name,finished_at DESC`,
        {type:QueryTypes.SELECT,transaction});
      const summary=await sequelize.query<any>(`SELECT count(*)::int AS "totalRuns",
        count(*) FILTER(WHERE status='running')::int AS "runningRuns",
        count(*) FILTER(WHERE status='failed')::int AS "failedRuns",
        count(*) FILTER(WHERE status='interrupted')::int AS "interruptedRuns"
        FROM identity.notification_oncall_worker_runs WHERE started_at>=now()-interval '7 days'`,
        {type:QueryTypes.SELECT,transaction});
      return {summary:summary[0],runs,batches,events,lastSuccessful};
    });
    return res.json({data});
  } catch(e) { return next(e); }
});


// Severity-specific worker-health incident policy. This is platform operational
// configuration and deliberately remains separate from customer notification policy.
platformRouter.get('/platform/notifications/on-call-health-policies', requirePlatformPermission('platform.notifications.delivery.read'), async (_req,res,next)=>{
  try {
    const policies=await sequelize.query<any>(`SELECT severity,enabled,
      acknowledgement_sla_minutes AS "acknowledgementSlaMinutes",
      escalation_interval_minutes AS "escalationIntervalMinutes",max_escalations AS "maxEscalations",
      cooldown_minutes AS "cooldownMinutes",primary_user_id AS "primaryUserId",
      backup_user_id AS "backupUserId",escalation_user_ids AS "escalationUserIds",
      require_oncall_schedule AS "requireOnCallSchedule",updated_at AS "updatedAt"
      FROM identity.notification_oncall_health_escalation_policies ORDER BY CASE severity WHEN 'critical' THEN 0 ELSE 1 END`,
      {type:QueryTypes.SELECT});
    return res.json({data:{policies}});
  } catch(error){return next(error);}
});

platformRouter.put('/platform/notifications/on-call-health-policies', requireRecentMfa, requirePlatformPermission('platform.notifications.delivery.manage'), async (req,res,next)=>{
  const policySchema=z.object({severity:z.enum(['warning','critical']),enabled:z.boolean(),
    acknowledgementSlaMinutes:z.number().int().min(5).max(1440),
    escalationIntervalMinutes:z.number().int().min(5).max(1440),
    maxEscalations:z.number().int().min(0).max(10),cooldownMinutes:z.number().int().min(0).max(10080),
    requireOnCallSchedule:z.boolean().default(false),primaryUserId:z.string().uuid().nullable(),backupUserId:z.string().uuid().nullable(),escalationUserIds:z.array(z.string().uuid()).max(5)})
    .refine(value=>new Set([value.primaryUserId,value.backupUserId,...value.escalationUserIds].filter(Boolean)).size===[value.primaryUserId,value.backupUserId,...value.escalationUserIds].filter(Boolean).length,{message:'Responder IDs must be unique'});
  const parsed=z.object({policies:z.array(policySchema).length(2)}).safeParse(req.body);
  if(!parsed.success||new Set(parsed.data?.policies.map(x=>x.severity)).size!==2)return res.status(400).json({error:'VALIDATION_ERROR'});
  try {
    const saved=await sequelize.transaction(async transaction=>{
      const result=[];
      for(const policy of parsed.data.policies){
        for(const userId of [policy.primaryUserId,policy.backupUserId,...policy.escalationUserIds].filter(Boolean)){
          const users=await sequelize.query<any>(`SELECT u.id FROM identity.users u JOIN platform.platform_roles pr ON pr.user_id=u.id
            JOIN identity.role_permissions rp ON rp.role_id=pr.role_id JOIN identity.permissions pm ON pm.id=rp.permission_id AND pm.code='platform.notifications.delivery.manage'
            WHERE u.id=:userId AND u.status='active' LIMIT 1`,{replacements:{userId},type:QueryTypes.SELECT,transaction});
          if(!users.length)throw Object.assign(new Error('INCIDENT_RESPONDER_NOT_FOUND'),{statusCode:404});
        }
        const before=await sequelize.query<any>(`SELECT severity,enabled,acknowledgement_sla_minutes AS "acknowledgementSlaMinutes",
          escalation_interval_minutes AS "escalationIntervalMinutes",max_escalations AS "maxEscalations",cooldown_minutes AS "cooldownMinutes",
          primary_user_id AS "primaryUserId",backup_user_id AS "backupUserId",escalation_user_ids AS "escalationUserIds",require_oncall_schedule AS "requireOnCallSchedule"
          FROM identity.notification_oncall_health_escalation_policies WHERE severity=:severity FOR UPDATE`,
          {replacements:{severity:policy.severity},type:QueryTypes.SELECT,transaction});
        const after={...policy};
        await sequelize.query(`UPDATE identity.notification_oncall_health_escalation_policies SET enabled=:enabled,
          acknowledgement_sla_minutes=:acknowledgementSlaMinutes,escalation_interval_minutes=:escalationIntervalMinutes,
          max_escalations=:maxEscalations,cooldown_minutes=:cooldownMinutes,require_oncall_schedule=:requireOnCallSchedule,primary_user_id=:primaryUserId,
          backup_user_id=:backupUserId,escalation_user_ids=CAST(:escalationUserIds AS jsonb),updated_by_user_id=:actor,updated_at=now() WHERE severity=:severity`,
          {replacements:{...policy,escalationUserIds:JSON.stringify(policy.escalationUserIds),actor:req.auth!.userId},transaction});
        await sequelize.query(`INSERT INTO identity.notification_oncall_health_policy_events(severity,actor_user_id,before_policy,after_policy)
          VALUES(:severity,:actor,CAST(:before AS jsonb),CAST(:after AS jsonb))`,
          {replacements:{severity:policy.severity,actor:req.auth!.userId,before:JSON.stringify(before[0]??{}),after:JSON.stringify(after)},transaction});
        result.push(after);
      }
      return result;
    });
    await writeAuditEvent({actorUserId:req.auth!.userId,eventType:'platform.notification.oncall_health.policy_updated',entityType:'notification_oncall_health_escalation_policy',entityId:'warning,critical',request:req,metadata:{severities:saved.map(x=>x.severity)}});
    return res.json({data:{policies:saved,updated:true}});
  } catch(error){return next(error);}
});

platformRouter.get('/platform/notifications/on-call-health-responder-schedules', requirePlatformPermission('platform.notifications.delivery.read'), async (_req,res,next)=>{
  try {
    const schedules=await sequelize.query<any>(`SELECT s.id,s.user_id AS "userId",u.email AS "userEmail",
      s.starts_at AS "startsAt",s.ends_at AS "endsAt",s.timezone,s.enabled,s.created_at AS "createdAt"
      FROM identity.notification_oncall_health_responder_schedules s JOIN identity.users u ON u.id=s.user_id
      ORDER BY s.starts_at DESC LIMIT 250`,{type:QueryTypes.SELECT});
    return res.json({data:{schedules}});
  }catch(error){return next(error);}
});

platformRouter.post('/platform/notifications/on-call-health-responder-schedules', requireRecentMfa, requirePlatformPermission('platform.notifications.delivery.manage'), async (req,res,next)=>{
  const parsed=z.object({userId:z.string().uuid(),startsAt:z.string().datetime({offset:true}),endsAt:z.string().datetime({offset:true}),timezone:z.string().trim().min(1).max(80)}).safeParse(req.body);
  if(!parsed.success||new Date(parsed.data?.endsAt??0)<=new Date(parsed.data?.startsAt??0))return res.status(400).json({error:'VALIDATION_ERROR'});
  try { Intl.DateTimeFormat('en-US',{timeZone:parsed.data.timezone}); } catch { return res.status(400).json({error:'INVALID_TIMEZONE'}); }
  try {
    const data=await sequelize.transaction(async transaction=>{
      const users=await sequelize.query<any>(`SELECT u.id FROM identity.users u JOIN platform.platform_roles pr ON pr.user_id=u.id
        JOIN identity.role_permissions rp ON rp.role_id=pr.role_id JOIN identity.permissions pm ON pm.id=rp.permission_id AND pm.code='platform.notifications.delivery.manage'
        WHERE u.id=:userId AND u.status='active' LIMIT 1`,{replacements:{userId:parsed.data.userId},type:QueryTypes.SELECT,transaction});
      if(!users.length)throw Object.assign(new Error('ONCALL_RESPONDER_NOT_ELIGIBLE'),{statusCode:404});
      const rows=await sequelize.query<any>(`INSERT INTO identity.notification_oncall_health_responder_schedules
        (user_id,starts_at,ends_at,timezone,created_by_user_id)
        VALUES(:userId,:startsAt,:endsAt,:timezone,:actor)
        RETURNING id,user_id AS "userId",starts_at AS "startsAt",ends_at AS "endsAt",timezone,enabled`,
        {replacements:{...parsed.data,actor:req.auth!.userId},type:QueryTypes.SELECT,transaction});
      return rows[0];
    });
    await writeAuditEvent({actorUserId:req.auth!.userId,eventType:'platform.notification.oncall_health.schedule_created',entityType:'notification_oncall_health_responder_schedule',entityId:data.id,request:req,metadata:{userId:data.userId,startsAt:data.startsAt,endsAt:data.endsAt,timezone:data.timezone}});
    return res.status(201).json({data:{schedule:data,created:true}});
  }catch(error){return next(error);}
});

platformRouter.post('/platform/notifications/on-call-health-responder-schedules/:scheduleId/disable', requireRecentMfa, requirePlatformPermission('platform.notifications.delivery.manage'), async (req,res,next)=>{
  if(!z.string().uuid().safeParse(req.params.scheduleId).success)return res.status(400).json({error:'VALIDATION_ERROR'});
  try {
    const rows=await sequelize.query<any>(`UPDATE identity.notification_oncall_health_responder_schedules SET enabled=false,updated_at=now()
      WHERE id=:id AND enabled=true RETURNING id,user_id AS "userId"`,{replacements:{id:req.params.scheduleId},type:QueryTypes.SELECT});
    if(!rows.length)return res.status(404).json({error:'ONCALL_RESPONDER_SCHEDULE_NOT_FOUND'});
    await writeAuditEvent({actorUserId:req.auth!.userId,eventType:'platform.notification.oncall_health.schedule_disabled',entityType:'notification_oncall_health_responder_schedule',entityId:req.params.scheduleId,request:req,metadata:{userId:rows[0].userId}});
    return res.json({data:{scheduleId:req.params.scheduleId,disabled:true}});
  }catch(error){return next(error);}
});

platformRouter.get('/platform/notifications/on-call-worker-health-analytics', requirePlatformPermission('platform.notifications.delivery.read'), async (req,res,next)=>{
  const dateQuery=z.object({fromDate:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),toDate:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional()}).safeParse({fromDate:req.query.fromDate,toDate:req.query.toDate});
  if(!dateQuery.success)return res.status(400).json({error:'VALIDATION_ERROR'});
  const {fromDate,toDate}=dateQuery.data;
  if(fromDate&&toDate&&fromDate>toDate)return res.status(400).json({error:'INVALID_DATE_RANGE'});
  try {
    const rows=await sequelize.query<any>(`SELECT count(*)::int AS "totalIncidents",
      count(*) FILTER(WHERE status IN ('open','acknowledged','escalated'))::int AS "activeIncidents",
      count(*) FILTER(WHERE status='resolved')::int AS "resolvedIncidents",
      count(*) FILTER(WHERE status='escalated')::int AS "escalatedIncidents",
      count(*) FILTER(WHERE status IN ('open','escalated') AND acknowledgement_due_at<now())::int AS "overdueAcknowledgements",
      count(*) FILTER(WHERE uncovered_at IS NOT NULL AND recovery_completed_at IS NULL AND status IN ('open','acknowledged','escalated'))::int AS "uncoveredIncidents",
      count(*) FILTER(WHERE recovery_completed_at IS NOT NULL)::int AS "recoveryCompletedIncidents",
      round(avg(extract(epoch FROM (recovery_completed_at-uncovered_at))) FILTER(WHERE recovery_completed_at IS NOT NULL AND uncovered_at IS NOT NULL))::int AS "averageRecoverySeconds",
      round(avg(extract(epoch FROM (acknowledged_at-first_seen_at))) FILTER(WHERE acknowledged_at IS NOT NULL))::int AS "averageAcknowledgementSeconds",
      round(avg(extract(epoch FROM (resolved_at-first_seen_at))) FILTER(WHERE resolved_at IS NOT NULL))::int AS "averageResolutionSeconds"
      FROM identity.notification_oncall_worker_health_findings
      WHERE first_seen_at>=COALESCE(CAST(:fromDate AS date),current_date-29)::timestamptz
        AND first_seen_at<COALESCE(CAST(:toDate AS date),current_date)::timestamptz+interval '1 day'`,
      {replacements:{fromDate:fromDate??null,toDate:toDate??null},type:QueryTypes.SELECT});
    const bySeverity=await sequelize.query<any>(`SELECT severity,count(*)::int AS total,
      count(*) FILTER(WHERE status IN ('open','acknowledged','escalated'))::int AS active,
      count(*) FILTER(WHERE status='resolved')::int AS resolved
      FROM identity.notification_oncall_worker_health_findings
      WHERE first_seen_at>=COALESCE(CAST(:fromDate AS date),current_date-29)::timestamptz
        AND first_seen_at<COALESCE(CAST(:toDate AS date),current_date)::timestamptz+interval '1 day'
      GROUP BY severity ORDER BY severity`,{replacements:{fromDate:fromDate??null,toDate:toDate??null},type:QueryTypes.SELECT});
    return res.json({data:{summary:rows[0],bySeverity,fromDate:fromDate??null,toDate:toDate??null}});
  } catch(error){return next(error);}
});

// Persistent worker liveness and operational findings. The worker allow-list is
// deliberately fixed so an arbitrary query parameter cannot create health records.
platformRouter.get('/platform/notifications/on-call-worker-health', requirePlatformPermission('platform.notifications.delivery.read'), async (req,res,next)=>{
  const workers=['oncall-handover','oncall-handover-ack'];
  const delayedSeconds=Math.max(60,Math.min(3600,Number(process.env.ONCALL_WORKER_DELAYED_SECONDS)||300));
  const staleSeconds=Math.max(delayedSeconds+60,Math.min(86400,Number(process.env.ONCALL_WORKER_STALE_SECONDS)||900));
  const runningStaleSeconds=Math.max(30,Math.min(600,Number(process.env.ONCALL_WORKER_RUNNING_STALE_SECONDS)||60));
  const acknowledgementSlaMinutes=Math.max(5,Math.min(1440,Number(process.env.ONCALL_HEALTH_ACK_SLA_MINUTES)||15));
  try {
    const heartbeats=await sequelize.query<any>(`SELECT worker_name AS "workerName",run_id AS "runId",process_status AS "processStatus",
      heartbeat_at AS "heartbeatAt",started_at AS "startedAt",last_successful_run_at AS "lastSuccessfulRunAt",
      heartbeat_interval_seconds AS "heartbeatIntervalSeconds",GREATEST(0,floor(extract(epoch FROM (now()-heartbeat_at))))::int AS "ageSeconds"
      FROM identity.notification_oncall_worker_heartbeats WHERE worker_name IN (:workers) ORDER BY worker_name`,
      {replacements:{workers},type:QueryTypes.SELECT});
    const byWorker=new Map(heartbeats.map((row:any)=>[row.workerName,row]));
    const health=workers.map(workerName=>{
      const row:any=byWorker.get(workerName);
      if(!row)return {workerName,status:'unknown',findingType:'no_execution',severity:'warning',heartbeatAt:null,ageSeconds:null,lastSuccessfulRunAt:null,runId:null};
      const age=Number(row.ageSeconds)||0;
      let status='healthy',findingType=null,severity=null;
      if(row.processStatus==='failed'){status='failed';findingType='last_execution_failed';severity='critical';}
      else if(row.processStatus==='running'&&age>runningStaleSeconds){status=age>staleSeconds?'stale':'delayed';findingType=status==='stale'?'heartbeat_stale':'heartbeat_delayed';severity=status==='stale'?'critical':'warning';}
      else if(row.processStatus!=='running'&&age>staleSeconds){status='stale';findingType='heartbeat_stale';severity='critical';}
      else if(row.processStatus!=='running'&&age>delayedSeconds){status='delayed';findingType='heartbeat_delayed';severity='warning';}
      return {workerName,status,findingType,severity,heartbeatAt:row.heartbeatAt,ageSeconds:age,lastSuccessfulRunAt:row.lastSuccessfulRunAt,runId:row.runId,processStatus:row.processStatus,heartbeatIntervalSeconds:row.heartbeatIntervalSeconds};
    });
    await sequelize.transaction(async transaction=>{
      for(const item of health){
        if(item.status==='healthy'){
          const resolved=await sequelize.query<any>(`UPDATE identity.notification_oncall_worker_health_findings SET status='resolved',resolved_at=now(),last_seen_at=now(),updated_at=now()
            WHERE worker_name=:workerName AND status IN ('open','acknowledged','escalated') RETURNING id`,{replacements:{workerName:item.workerName},type:QueryTypes.SELECT,transaction});
          for(const finding of resolved)await sequelize.query(`INSERT INTO identity.notification_oncall_worker_health_incident_events(finding_id,event_type,note,metadata) VALUES(:id,'resolved','Worker health returned to healthy',jsonb_build_object('source','health-api-reconciliation'))`,{replacements:{id:finding.id},transaction});
        } else {
          const policyRows=await sequelize.query<any>(`SELECT acknowledgement_sla_minutes AS "sla",primary_user_id AS "primaryUserId",cooldown_minutes AS "cooldownMinutes"
            FROM identity.notification_oncall_health_escalation_policies WHERE severity=:severity`,{replacements:{severity:item.severity},type:QueryTypes.SELECT,transaction});
          const policy=policyRows[0]??{sla:acknowledgementSlaMinutes,primaryUserId:null,cooldownMinutes:30};
          const activePrimaryRows=policy.primaryUserId?await sequelize.query<any>(`SELECT u.id FROM identity.users u JOIN platform.platform_roles pr ON pr.user_id=u.id WHERE u.id=:userId AND u.status='active' LIMIT 1`,{replacements:{userId:policy.primaryUserId},type:QueryTypes.SELECT,transaction}):[];
          const activePrimaryUserId=activePrimaryRows[0]?.id??null;
          const suppressed=await sequelize.query<any>(`SELECT id FROM identity.notification_oncall_worker_health_findings
            WHERE worker_name=:workerName AND status='resolved' AND resolved_at>now()-(:cooldownMinutes * interval '1 minute')
            ORDER BY resolved_at DESC LIMIT 1`,{replacements:{workerName:item.workerName,cooldownMinutes:policy.cooldownMinutes},type:QueryTypes.SELECT,transaction});
          if(suppressed[0]){
            await sequelize.query(`INSERT INTO identity.notification_oncall_worker_health_incident_events(finding_id,event_type,note,metadata)
              VALUES(:id,'suppressed','Repeated worker health finding suppressed during cooldown',jsonb_build_object('severity',:severity,'cooldownMinutes',:cooldownMinutes))`,
              {replacements:{id:suppressed[0].id,severity:item.severity,cooldownMinutes:policy.cooldownMinutes},transaction});
            continue;
          }
          const upserted=await sequelize.query<any>(`INSERT INTO identity.notification_oncall_worker_health_findings
            (worker_name,finding_type,severity,status,acknowledgement_due_at,incident_owner_user_id,details)
            VALUES(:workerName,:findingType,:severity,'open',now()+(COALESCE(:sla,:fallbackSla) * interval '1 minute'),:primaryUserId,jsonb_build_object('healthStatus',:healthStatus,'ageSeconds',:ageSeconds))
            ON CONFLICT(worker_name) WHERE status IN ('open','acknowledged','escalated') DO UPDATE SET finding_type=EXCLUDED.finding_type,severity=EXCLUDED.severity,
              last_seen_at=now(),occurrence_count=identity.notification_oncall_worker_health_findings.occurrence_count+1,updated_at=now(),details=EXCLUDED.details
            RETURNING id,(xmax=0) AS inserted`,
            {replacements:{workerName:item.workerName,findingType:item.findingType,severity:item.severity,healthStatus:item.status,ageSeconds:item.ageSeconds??-1,sla:policy.sla??null,fallbackSla:acknowledgementSlaMinutes,primaryUserId:activePrimaryUserId},type:QueryTypes.SELECT,transaction});
          if(upserted[0]?.inserted){
            await sequelize.query(`INSERT INTO identity.notification_oncall_worker_health_incident_events(finding_id,event_type,note,metadata) VALUES(:id,'created','Worker health finding opened',jsonb_build_object('source','health-api-reconciliation','acknowledgementSlaMinutes',:sla))`,{replacements:{id:upserted[0].id,sla:policy.sla??acknowledgementSlaMinutes},transaction});
            if(activePrimaryUserId)await sequelize.query(`INSERT INTO identity.notification_oncall_worker_health_incident_events(finding_id,event_type,note,metadata) VALUES(:id,'auto_assigned','Automatically assigned to configured primary responder',jsonb_build_object('ownerUserId',:owner))`,{replacements:{id:upserted[0].id,owner:activePrimaryUserId},transaction});
          }
        }
      }
    });
    const statusFilter=['open','acknowledged','escalated','resolved'].includes(String(req.query.status))?String(req.query.status):null;
    const severityFilter=['warning','critical'].includes(String(req.query.severity))?String(req.query.severity):null;
    const workerFilter=['oncall-handover','oncall-handover-ack'].includes(String(req.query.workerName))?String(req.query.workerName):null;
    const page=Math.max(1,Math.min(1000,Number(req.query.page)||1));
    const pageSize=Math.max(1,Math.min(100,Number(req.query.pageSize)||50));
    const filterReplacements={status:statusFilter,severity:severityFilter,workerName:workerFilter,limit:pageSize,offset:(page-1)*pageSize};
    const findings=await sequelize.query<any>(`SELECT id,worker_name AS "workerName",finding_type AS "findingType",severity,status,
      first_seen_at AS "firstSeenAt",last_seen_at AS "lastSeenAt",resolved_at AS "resolvedAt",occurrence_count AS "occurrenceCount",
      acknowledged_at AS "acknowledgedAt",acknowledgement_note AS "acknowledgementNote",
      acknowledgement_due_at AS "acknowledgementDueAt",incident_owner_user_id AS "incidentOwnerUserId",
      escalation_count AS "escalationCount",last_escalated_at AS "lastEscalatedAt",resolution_note AS "resolutionNote",
      attempted_responder_user_ids AS "attemptedResponderUserIds",responder_level AS "responderLevel",
      responder_ack_due_at AS "responderAckDueAt",uncovered_at AS "uncoveredAt",
      recovery_owner_user_id AS "recoveryOwnerUserId",recovery_claimed_at AS "recoveryClaimedAt",recovery_completed_at AS "recoveryCompletedAt",
      GREATEST(0,floor(extract(epoch FROM (COALESCE(resolved_at,now())-first_seen_at))))::int AS "ageingSeconds"
      FROM identity.notification_oncall_worker_health_findings
      WHERE (CAST(:status AS varchar) IS NULL OR status=:status) AND (CAST(:severity AS varchar) IS NULL OR severity=:severity)
        AND (CAST(:workerName AS varchar) IS NULL OR worker_name=:workerName)
      ORDER BY CASE WHEN status IN ('open','escalated') THEN 0 WHEN status='acknowledged' THEN 1 ELSE 2 END,last_seen_at DESC
      LIMIT :limit OFFSET :offset`,{replacements:filterReplacements,type:QueryTypes.SELECT});
    const countRows=await sequelize.query<any>(`SELECT count(*)::int AS total FROM identity.notification_oncall_worker_health_findings
      WHERE (CAST(:status AS varchar) IS NULL OR status=:status) AND (CAST(:severity AS varchar) IS NULL OR severity=:severity)
        AND (CAST(:workerName AS varchar) IS NULL OR worker_name=:workerName)`,{replacements:filterReplacements,type:QueryTypes.SELECT});
    const findingIds=findings.map((finding:any)=>finding.id);
    const incidentEvents=findingIds.length?await sequelize.query<any>(`SELECT finding_id AS "findingId",actor_user_id AS "actorUserId",event_type AS "eventType",note,metadata,occurred_at AS "occurredAt" FROM identity.notification_oncall_worker_health_incident_events WHERE finding_id IN (:findingIds) ORDER BY occurred_at DESC LIMIT 500`,{replacements:{findingIds},type:QueryTypes.SELECT}):[];
    const recoveryQueue=await sequelize.query<any>(`SELECT f.id,f.worker_name AS \"workerName\",f.finding_type AS \"findingType\",f.severity,f.status,
      f.first_seen_at AS \"firstSeenAt\",f.uncovered_at AS \"uncoveredAt\",f.recovery_owner_user_id AS \"recoveryOwnerUserId\",
      f.recovery_claimed_at AS \"recoveryClaimedAt\",f.recovery_note AS \"recoveryNote\",
      COALESCE(rp.warning_after_minutes,30) AS \"recoveryWarningAfterMinutes\",COALESCE(rp.stale_after_minutes,60) AS \"recoveryStaleAfterMinutes\",
      (f.recovery_owner_user_id IS NOT NULL AND f.recovery_claimed_at < now()-(COALESCE(rp.stale_after_minutes,60) * interval '1 minute')) AS \"recoveryClaimStale\",
      (f.recovery_owner_user_id IS NOT NULL AND f.recovery_claimed_at < now()-(COALESCE(rp.warning_after_minutes,30) * interval '1 minute')) AS \"recoveryClaimWarning\",
      CASE WHEN f.recovery_claimed_at IS NOT NULL THEN GREATEST(0,floor(extract(epoch FROM (now()-f.recovery_claimed_at))))::int ELSE NULL END AS \"recoveryClaimAgeSeconds\",
      GREATEST(0,floor(extract(epoch FROM (now()-f.uncovered_at))))::int AS \"uncoveredAgeSeconds\",
      GREATEST(0,floor(extract(epoch FROM (now()-f.first_seen_at))))::int AS \"incidentAgeSeconds\"
      FROM identity.notification_oncall_worker_health_findings f
      LEFT JOIN identity.notification_oncall_recovery_policies rp ON rp.severity=f.severity
      WHERE f.status IN ('open','acknowledged','escalated') AND f.uncovered_at IS NOT NULL AND f.recovery_completed_at IS NULL
      ORDER BY CASE f.severity WHEN 'critical' THEN 0 ELSE 1 END,
        (f.recovery_owner_user_id IS NOT NULL AND f.recovery_claimed_at < now()-(COALESCE(rp.warning_after_minutes,30) * interval '1 minute')) DESC,
        f.uncovered_at ASC,f.first_seen_at ASC LIMIT 200`,
      {type:QueryTypes.SELECT});
    return res.json({data:{health,findings,incidentEvents,recoveryQueue,currentUserId:req.auth!.userId,pagination:{page,pageSize,total:countRows[0]?.total??0},thresholds:{delayedSeconds,staleSeconds,runningStaleSeconds,acknowledgementSlaMinutes:Math.max(5,Math.min(1440,Number(process.env.ONCALL_HEALTH_ACK_SLA_MINUTES)||15))}}});
  } catch(error){return next(error);}
});


platformRouter.post('/platform/notifications/on-call-worker-health-findings/:findingId/recovery/claim', requireRecentMfa, requirePlatformPermission('platform.notifications.delivery.manage'), async (req,res,next)=>{
  const parsed=z.object({note:z.string().trim().min(8).max(500)}).safeParse(req.body);
  if(!parsed.success||!z.string().uuid().safeParse(req.params.findingId).success)return res.status(400).json({error:'VALIDATION_ERROR'});
  try {
    const data=await sequelize.transaction(async transaction=>{
      const rows=await sequelize.query<any>(`SELECT id,worker_name AS "workerName",severity,status,uncovered_at AS "uncoveredAt",
        recovery_owner_user_id AS "recoveryOwnerUserId",recovery_completed_at AS "recoveryCompletedAt"
        FROM identity.notification_oncall_worker_health_findings WHERE id=:findingId FOR UPDATE`,
        {replacements:{findingId:req.params.findingId},type:QueryTypes.SELECT,transaction});
      const finding=rows[0];
      if(!finding)throw Object.assign(new Error('WORKER_HEALTH_FINDING_NOT_FOUND'),{statusCode:404});
      if(!['open','acknowledged','escalated'].includes(finding.status)||!finding.uncoveredAt||finding.recoveryCompletedAt)
        throw Object.assign(new Error('INCIDENT_NOT_IN_RECOVERY_QUEUE'),{statusCode:409});
      if(finding.recoveryOwnerUserId&&finding.recoveryOwnerUserId!==req.auth!.userId)
        throw Object.assign(new Error('RECOVERY_ALREADY_CLAIMED'),{statusCode:409});
      if(finding.recoveryOwnerUserId===req.auth!.userId)return {...finding,alreadyClaimed:true};
      await sequelize.query(`UPDATE identity.notification_oncall_worker_health_findings
        SET recovery_owner_user_id=:actor,recovery_claimed_at=now(),recovery_note=:note,updated_at=now()
        WHERE id=:findingId`,{replacements:{actor:req.auth!.userId,note:parsed.data.note,findingId:req.params.findingId},transaction});
      await sequelize.query(`INSERT INTO identity.notification_oncall_worker_health_incident_events
        (finding_id,actor_user_id,event_type,note,metadata)
        VALUES(:findingId,:actor,'recovery_claimed',:note,jsonb_build_object('recoveryOwnerUserId',:actor))`,
        {replacements:{findingId:req.params.findingId,actor:req.auth!.userId,note:parsed.data.note},transaction});
      return finding;
    });
    if(!data.alreadyClaimed)await writeAuditEvent({actorUserId:req.auth!.userId,eventType:'platform.notification.oncall_worker_health.recovery_claimed',entityType:'notification_oncall_worker_health_finding',entityId:req.params.findingId,request:req,metadata:{workerName:data.workerName,note:parsed.data.note}});
    return res.json({data:{findingId:req.params.findingId,recoveryOwnerUserId:req.auth!.userId,claimed:true,alreadyClaimed:Boolean(data.alreadyClaimed)}});
  }catch(error){return next(error);}
});

platformRouter.post('/platform/notifications/on-call-worker-health-findings/:findingId/recovery/release', requireRecentMfa, requirePlatformPermission('platform.notifications.delivery.manage'), async (req,res,next)=>{
  const parsed=z.object({note:z.string().trim().min(8).max(500)}).safeParse(req.body);
  if(!parsed.success||!z.string().uuid().safeParse(req.params.findingId).success)return res.status(400).json({error:'VALIDATION_ERROR'});
  try {
    await sequelize.transaction(async transaction=>{
      const rows=await sequelize.query<any>(`SELECT recovery_owner_user_id AS "recoveryOwnerUserId",recovery_completed_at AS "recoveryCompletedAt" FROM identity.notification_oncall_worker_health_findings WHERE id=:id FOR UPDATE`,{replacements:{id:req.params.findingId},type:QueryTypes.SELECT,transaction});
      if(!rows[0])throw Object.assign(new Error('WORKER_HEALTH_FINDING_NOT_FOUND'),{statusCode:404});
      if(rows[0].recoveryOwnerUserId!==req.auth!.userId)throw Object.assign(new Error('ONLY_RECOVERY_OWNER_CAN_RELEASE'),{statusCode:403});
      if(rows[0].recoveryCompletedAt)throw Object.assign(new Error('RECOVERY_ALREADY_COMPLETED'),{statusCode:409});
      await sequelize.query(`UPDATE identity.notification_oncall_worker_health_findings SET recovery_owner_user_id=NULL,recovery_claimed_at=NULL,recovery_note=:note,updated_at=now() WHERE id=:id`,{replacements:{id:req.params.findingId,note:parsed.data.note},transaction});
      await sequelize.query(`INSERT INTO identity.notification_oncall_worker_health_incident_events(finding_id,actor_user_id,event_type,note,metadata)
        VALUES(:id,:actor,'recovery_released',:note,jsonb_build_object('previousOwnerUserId',:actor))`,{replacements:{id:req.params.findingId,actor:req.auth!.userId,note:parsed.data.note},transaction});
    });
    await writeAuditEvent({actorUserId:req.auth!.userId,eventType:'platform.notification.oncall_worker_health.recovery_released',entityType:'notification_oncall_worker_health_finding',entityId:req.params.findingId,request:req,metadata:{note:parsed.data.note}});
    return res.json({data:{findingId:req.params.findingId,released:true}});
  }catch(error){return next(error);}
});

platformRouter.post('/platform/notifications/on-call-worker-health-findings/:findingId/recovery/complete', requireRecentMfa, requirePlatformPermission('platform.notifications.delivery.manage'), async (req,res,next)=>{
  const parsed=z.object({note:z.string().trim().min(8).max(500)}).safeParse(req.body);
  if(!parsed.success||!z.string().uuid().safeParse(req.params.findingId).success)return res.status(400).json({error:'VALIDATION_ERROR'});
  try {
    await sequelize.transaction(async transaction=>{
      const rows=await sequelize.query<any>(`SELECT recovery_owner_user_id AS "recoveryOwnerUserId",recovery_completed_at AS "recoveryCompletedAt" FROM identity.notification_oncall_worker_health_findings WHERE id=:id FOR UPDATE`,{replacements:{id:req.params.findingId},type:QueryTypes.SELECT,transaction});
      if(!rows[0])throw Object.assign(new Error('WORKER_HEALTH_FINDING_NOT_FOUND'),{statusCode:404});
      if(rows[0].recoveryOwnerUserId!==req.auth!.userId)throw Object.assign(new Error('ONLY_RECOVERY_OWNER_CAN_COMPLETE'),{statusCode:403});
      if(rows[0].recoveryCompletedAt)throw Object.assign(new Error('RECOVERY_ALREADY_COMPLETED'),{statusCode:409});
      await sequelize.query(`UPDATE identity.notification_oncall_worker_health_findings SET recovery_completed_at=now(),recovery_note=:note,updated_at=now() WHERE id=:id`,{replacements:{id:req.params.findingId,note:parsed.data.note},transaction});
      await sequelize.query(`INSERT INTO identity.notification_oncall_worker_health_incident_events(finding_id,actor_user_id,event_type,note,metadata)
        VALUES(:id,:actor,'recovery_completed',:note,jsonb_build_object('recoveryOwnerUserId',:actor))`,{replacements:{id:req.params.findingId,actor:req.auth!.userId,note:parsed.data.note},transaction});
    });
    await writeAuditEvent({actorUserId:req.auth!.userId,eventType:'platform.notification.oncall_worker_health.recovery_completed',entityType:'notification_oncall_worker_health_finding',entityId:req.params.findingId,request:req,metadata:{note:parsed.data.note}});
    return res.json({data:{findingId:req.params.findingId,recoveryCompleted:true}});
  }catch(error){return next(error);}
});

platformRouter.post('/platform/notifications/on-call-worker-health-findings/:findingId/acknowledge', requireRecentMfa, requirePlatformPermission('platform.notifications.delivery.manage'), async (req,res,next)=>{
  const parsed=z.object({note:z.string().trim().min(8).max(500)}).safeParse(req.body);
  if(!parsed.success||!z.string().uuid().safeParse(req.params.findingId).success)return res.status(400).json({error:'VALIDATION_ERROR'});
  try {
    const data=await sequelize.transaction(async transaction=>{
      const rows=await sequelize.query<any>(`SELECT id,worker_name AS "workerName",finding_type AS "findingType",status
        FROM identity.notification_oncall_worker_health_findings WHERE id=:findingId FOR UPDATE`,
        {replacements:{findingId:req.params.findingId},type:QueryTypes.SELECT,transaction});
      const finding=rows[0];
      if(!finding)throw Object.assign(new Error('WORKER_HEALTH_FINDING_NOT_FOUND'),{statusCode:404});
      if(!['open','escalated'].includes(finding.status))throw Object.assign(new Error('WORKER_HEALTH_FINDING_NOT_ACKNOWLEDGEABLE'),{statusCode:409});
      await sequelize.query(`UPDATE identity.notification_oncall_worker_health_findings SET status='acknowledged',acknowledged_at=now(),
        acknowledged_by_user_id=:userId,acknowledgement_note=:note,acknowledgement_due_at=NULL,updated_at=now() WHERE id=:findingId AND status IN ('open','escalated')`,
        {replacements:{userId:req.auth!.userId,note:parsed.data.note,findingId:req.params.findingId},transaction});
      await sequelize.query(`INSERT INTO identity.notification_oncall_worker_health_incident_events(finding_id,actor_user_id,event_type,note) VALUES(:findingId,:userId,'acknowledged',:note)`,
        {replacements:{findingId:req.params.findingId,userId:req.auth!.userId,note:parsed.data.note},transaction});
      return finding;
    });
    await writeAuditEvent({actorUserId:req.auth!.userId,eventType:'platform.notification.oncall_worker_health.acknowledged',entityType:'notification_oncall_worker_health_finding',entityId:req.params.findingId,request:req,metadata:{workerName:data.workerName,findingType:data.findingType,note:parsed.data.note}});
    return res.json({data:{...data,acknowledged:true}});
  } catch(error){return next(error);}
});


platformRouter.post('/platform/notifications/on-call-worker-health-findings/:findingId/reject', requireRecentMfa, requirePlatformPermission('platform.notifications.delivery.manage'), async (req,res,next)=>{
  const parsed=z.object({note:z.string().trim().min(8).max(500)}).safeParse(req.body);
  if(!parsed.success||!z.string().uuid().safeParse(req.params.findingId).success)return res.status(400).json({error:'VALIDATION_ERROR'});
  try {
    const data=await sequelize.transaction(async transaction=>{
      const rows=await sequelize.query<any>(`SELECT id,worker_name AS "workerName",severity,status,
        incident_owner_user_id AS "incidentOwnerUserId",attempted_responder_user_ids AS "attemptedResponderUserIds",
        responder_level AS "responderLevel"
        FROM identity.notification_oncall_worker_health_findings WHERE id=:findingId FOR UPDATE`,
        {replacements:{findingId:req.params.findingId},type:QueryTypes.SELECT,transaction});
      const finding=rows[0];
      if(!finding)throw Object.assign(new Error('WORKER_HEALTH_FINDING_NOT_FOUND'),{statusCode:404});
      if(!['open','escalated'].includes(finding.status))throw Object.assign(new Error('WORKER_HEALTH_FINDING_NOT_REJECTABLE'),{statusCode:409});
      if(finding.incidentOwnerUserId!==req.auth!.userId)throw Object.assign(new Error('ONLY_CURRENT_INCIDENT_OWNER_CAN_REJECT'),{statusCode:403});
      await sequelize.query(`UPDATE identity.notification_oncall_worker_health_findings
        SET attempted_responder_user_ids=CASE WHEN attempted_responder_user_ids ? CAST(:userId AS text) THEN attempted_responder_user_ids
          ELSE attempted_responder_user_ids || jsonb_build_array(CAST(:userId AS text)) END,
          last_responder_rejection_at=now(),responder_ack_due_at=now(),uncovered_at=NULL,updated_at=now()
        WHERE id=:findingId`,{replacements:{userId:req.auth!.userId,findingId:req.params.findingId},transaction});
      await sequelize.query(`INSERT INTO identity.notification_oncall_worker_health_incident_events
        (finding_id,actor_user_id,event_type,note,metadata,event_key)
        VALUES(:findingId,:actor,'rejected',:note,jsonb_build_object('ownerUserId',:actor,'reason',:note),:eventKey)
        ON CONFLICT(finding_id,event_key) WHERE event_key IS NOT NULL DO NOTHING`,
        {replacements:{findingId:req.params.findingId,actor:req.auth!.userId,note:parsed.data.note,eventKey:`rejected:${Number(finding.responderLevel??0)}:${req.auth!.userId}`},transaction});
      return finding;
    });
    await writeAuditEvent({actorUserId:req.auth!.userId,eventType:'platform.notification.oncall_worker_health.rejected',entityType:'notification_oncall_worker_health_finding',entityId:req.params.findingId,request:req,metadata:{workerName:data.workerName,severity:data.severity,note:parsed.data.note}});
    return res.json({data:{...data,rejected:true,nextEscalationDue:true}});
  }catch(error){return next(error);}
});

platformRouter.post('/platform/notifications/on-call-worker-health-findings/:findingId/assign', requireRecentMfa, requirePlatformPermission('platform.notifications.delivery.manage'), async (req,res,next)=>{
  const parsed=z.object({ownerUserId:z.string().uuid(),note:z.string().trim().min(8).max(500)}).safeParse(req.body);
  if(!parsed.success||!z.string().uuid().safeParse(req.params.findingId).success)return res.status(400).json({error:'VALIDATION_ERROR'});
  try {
    const data=await sequelize.transaction(async transaction=>{
      const finding=await sequelize.query<any>(`SELECT id,worker_name AS "workerName",severity,status FROM identity.notification_oncall_worker_health_findings WHERE id=:findingId FOR UPDATE`,{replacements:{findingId:req.params.findingId},type:QueryTypes.SELECT,transaction});
      if(!finding[0])throw Object.assign(new Error('WORKER_HEALTH_FINDING_NOT_FOUND'),{statusCode:404});
      if(!['open','acknowledged','escalated'].includes(finding[0].status))throw Object.assign(new Error('WORKER_HEALTH_FINDING_NOT_ACTIVE'),{statusCode:409});
      const users=await sequelize.query<any>(`SELECT u.id FROM identity.users u JOIN platform.platform_roles pr ON pr.user_id=u.id JOIN identity.role_permissions rp ON rp.role_id=pr.role_id JOIN identity.permissions pm ON pm.id=rp.permission_id AND pm.code='platform.notifications.delivery.manage'
        WHERE u.id=:ownerUserId AND u.status='active'
          AND (NOT COALESCE((SELECT require_oncall_schedule FROM identity.notification_oncall_health_escalation_policies WHERE severity=:severity),false)
            OR EXISTS (SELECT 1 FROM identity.notification_oncall_health_responder_schedules s WHERE s.user_id=u.id AND s.enabled=true AND s.starts_at<=now() AND s.ends_at>now()))
        LIMIT 1`,{replacements:{ownerUserId:parsed.data.ownerUserId,severity:finding[0].severity},type:QueryTypes.SELECT,transaction});
      if(!users.length)throw Object.assign(new Error('INCIDENT_OWNER_NOT_ELIGIBLE_OR_OFF_SCHEDULE'),{statusCode:404});
      await sequelize.query(`UPDATE identity.notification_oncall_worker_health_findings SET incident_owner_user_id=:ownerUserId,
        attempted_responder_user_ids=CASE WHEN attempted_responder_user_ids ? CAST(:ownerUserId AS text) THEN attempted_responder_user_ids
          ELSE attempted_responder_user_ids || jsonb_build_array(CAST(:ownerUserId AS text)) END,
        responder_ack_due_at=now()+COALESCE((SELECT escalation_interval_minutes FROM identity.notification_oncall_health_escalation_policies WHERE severity=:severity),15)*interval '1 minute',
        uncovered_at=NULL,updated_at=now() WHERE id=:findingId`,{replacements:{ownerUserId:parsed.data.ownerUserId,severity:finding[0].severity,findingId:req.params.findingId},transaction});
      await sequelize.query(`INSERT INTO identity.notification_oncall_worker_health_incident_events(finding_id,actor_user_id,event_type,note,metadata) VALUES(:findingId,:actor,'assigned',:note,jsonb_build_object('ownerUserId',:ownerUserId))`,{replacements:{findingId:req.params.findingId,actor:req.auth!.userId,ownerUserId:parsed.data.ownerUserId,note:parsed.data.note},transaction});
      return finding[0];
    });
    await writeAuditEvent({actorUserId:req.auth!.userId,eventType:'platform.notification.oncall_worker_health.assigned',entityType:'notification_oncall_worker_health_finding',entityId:req.params.findingId,request:req,metadata:{ownerUserId:parsed.data.ownerUserId,note:parsed.data.note}});
    return res.json({data:{...data,ownerUserId:parsed.data.ownerUserId,assigned:true}});
  }catch(error){return next(error);}
});

platformRouter.post('/platform/notifications/on-call-worker-health-findings/:findingId/resolve', requireRecentMfa, requirePlatformPermission('platform.notifications.delivery.manage'), async (req,res,next)=>{
  const parsed=z.object({note:z.string().trim().min(8).max(500)}).safeParse(req.body);
  if(!parsed.success||!z.string().uuid().safeParse(req.params.findingId).success)return res.status(400).json({error:'VALIDATION_ERROR'});
  try {
    const data=await sequelize.transaction(async transaction=>{
      const finding=await sequelize.query<any>(`SELECT id,worker_name AS "workerName",status FROM identity.notification_oncall_worker_health_findings WHERE id=:findingId FOR UPDATE`,{replacements:{findingId:req.params.findingId},type:QueryTypes.SELECT,transaction});
      if(!finding[0])throw Object.assign(new Error('WORKER_HEALTH_FINDING_NOT_FOUND'),{statusCode:404});
      if(!['open','acknowledged','escalated'].includes(finding[0].status))throw Object.assign(new Error('WORKER_HEALTH_FINDING_NOT_ACTIVE'),{statusCode:409});
      await sequelize.query(`UPDATE identity.notification_oncall_worker_health_findings SET status='resolved',resolved_at=now(),resolution_note=:note,updated_at=now() WHERE id=:findingId`,{replacements:{note:parsed.data.note,findingId:req.params.findingId},transaction});
      await sequelize.query(`INSERT INTO identity.notification_oncall_worker_health_incident_events(finding_id,actor_user_id,event_type,note) VALUES(:findingId,:actor,'resolved',:note)`,{replacements:{findingId:req.params.findingId,actor:req.auth!.userId,note:parsed.data.note},transaction});
      return finding[0];
    });
    await writeAuditEvent({actorUserId:req.auth!.userId,eventType:'platform.notification.oncall_worker_health.resolved',entityType:'notification_oncall_worker_health_finding',entityId:req.params.findingId,request:req,metadata:{workerName:data.workerName,note:parsed.data.note}});
    return res.json({data:{...data,resolved:true}});
  }catch(error){return next(error);}
});


// P133 recovery ownership controls: explicit transfer, stale reclaim and policy thresholds.
// P133 recovery queue SLA and operator workload analytics.
platformRouter.get('/platform/notifications/on-call-recovery-analytics', requirePlatformPermission('platform.notifications.delivery.read'), async (_req,res,next)=>{
  try {
    const [summary,byOwner]=await Promise.all([
      sequelize.query<any>(`SELECT count(*) FILTER(WHERE recovery_completed_at IS NULL AND status IN ('open','acknowledged','escalated'))::int AS "openRecoveryItems",
        count(*) FILTER(WHERE recovery_owner_user_id IS NULL AND recovery_completed_at IS NULL AND status IN ('open','acknowledged','escalated'))::int AS "unclaimedItems",
        count(*) FILTER(WHERE recovery_owner_user_id IS NOT NULL AND recovery_completed_at IS NULL AND status IN ('open','acknowledged','escalated') AND recovery_claimed_at < now()-(p.warning_after_minutes * interval '1 minute'))::int AS "warningClaims",
        count(*) FILTER(WHERE recovery_owner_user_id IS NOT NULL AND recovery_completed_at IS NULL AND status IN ('open','acknowledged','escalated') AND recovery_claimed_at < now()-(p.stale_after_minutes * interval '1 minute'))::int AS "staleClaims",
        round(avg(extract(epoch FROM (recovery_completed_at-recovery_claimed_at))) FILTER(WHERE recovery_completed_at IS NOT NULL AND recovery_claimed_at IS NOT NULL))::int AS "averageClaimToCompletionSeconds"
        FROM identity.notification_oncall_worker_health_findings f LEFT JOIN identity.notification_oncall_recovery_policies p ON p.severity=f.severity`,{type:QueryTypes.SELECT}),
      sequelize.query<any>(`SELECT recovery_owner_user_id AS "ownerUserId",count(*) FILTER(WHERE recovery_completed_at IS NULL AND status IN ('open','acknowledged','escalated'))::int AS "activeClaims",
        count(*) FILTER(WHERE recovery_completed_at IS NOT NULL)::int AS "completedRecoveries",
        round(avg(extract(epoch FROM (recovery_completed_at-recovery_claimed_at))) FILTER(WHERE recovery_completed_at IS NOT NULL AND recovery_claimed_at IS NOT NULL))::int AS "averageCompletionSeconds"
        FROM identity.notification_oncall_worker_health_findings WHERE recovery_owner_user_id IS NOT NULL GROUP BY recovery_owner_user_id ORDER BY "activeClaims" DESC,"completedRecoveries" DESC`,{type:QueryTypes.SELECT})
    ]);
    return res.json({data:{summary:summary[0],byOwner}});
  }catch(error){return next(error);}
});

// P134: explicit recovery SLA breach review queue and operator acknowledgement.
platformRouter.get('/platform/notifications/on-call-recovery-breaches', requirePlatformPermission('platform.notifications.delivery.read'), async (_req,res,next)=>{
  try {
    const [summary,breaches]=await Promise.all([
      sequelize.query<any>(`SELECT count(*) FILTER(WHERE recovery_sla_warning_at IS NOT NULL AND recovery_sla_breached_at IS NULL)::int AS "warningCount",
        count(*) FILTER(WHERE recovery_sla_breached_at IS NOT NULL AND recovery_breach_reviewed_at IS NULL)::int AS "unreviewedBreachCount",
        count(*) FILTER(WHERE recovery_sla_breached_at IS NOT NULL AND recovery_breach_reviewed_at IS NOT NULL)::int AS "reviewedBreachCount",
        count(*) FILTER(WHERE recovery_sla_breached_at IS NOT NULL AND severity='critical' AND recovery_breach_reviewed_at IS NULL)::int AS "unreviewedCriticalCount"
        FROM identity.notification_oncall_worker_health_findings WHERE status IN ('open','acknowledged','escalated') AND recovery_completed_at IS NULL`,{type:QueryTypes.SELECT}),
      sequelize.query<any>(`SELECT f.id,f.worker_name AS "workerName",f.finding_type AS "findingType",f.severity,f.status,
        f.uncovered_at AS "uncoveredAt",f.recovery_owner_user_id AS "recoveryOwnerUserId",f.recovery_claimed_at AS "recoveryClaimedAt",
        f.recovery_sla_basis_at AS "slaBasisAt",f.recovery_sla_warning_at AS "warningAt",f.recovery_sla_breached_at AS "breachedAt",
        f.recovery_breach_reviewed_at AS "reviewedAt",f.recovery_breach_reviewed_by AS "reviewedBy",f.recovery_breach_review_note AS "reviewNote",
        GREATEST(0,floor(extract(epoch FROM (now()-COALESCE(f.recovery_claimed_at,f.uncovered_at)))/60))::int AS "ageMinutes",
        p.warning_after_minutes AS "warningAfterMinutes",p.stale_after_minutes AS "staleAfterMinutes"
        FROM identity.notification_oncall_worker_health_findings f
        JOIN identity.notification_oncall_recovery_policies p ON p.severity=f.severity
        WHERE f.status IN ('open','acknowledged','escalated') AND f.recovery_completed_at IS NULL
          AND f.recovery_sla_breached_at IS NOT NULL
        ORDER BY (f.recovery_breach_reviewed_at IS NULL) DESC,CASE f.severity WHEN 'critical' THEN 0 ELSE 1 END,f.recovery_sla_breached_at ASC
        LIMIT 200`,{type:QueryTypes.SELECT})
    ]);
    return res.json({data:{summary:summary[0],breaches}});
  }catch(error){return next(error);}
});

platformRouter.post('/platform/notifications/on-call-worker-health-findings/:findingId/recovery/breach-review', requireRecentMfa, requirePlatformPermission('platform.notifications.delivery.manage'), async (req,res,next)=>{
  const parsed=z.object({note:z.string().trim().min(8).max(500)}).safeParse(req.body);
  if(!parsed.success||!z.string().uuid().safeParse(req.params.findingId).success)return res.status(400).json({error:'VALIDATION_ERROR'});
  try {
    const data=await sequelize.transaction(async transaction=>{
      const rows=await sequelize.query<any>(`SELECT id,severity,status,recovery_sla_basis_at AS "basisAt",recovery_sla_breached_at AS "breachedAt",
        recovery_breach_reviewed_at AS "reviewedAt",recovery_completed_at AS "completedAt"
        FROM identity.notification_oncall_worker_health_findings WHERE id=:id FOR UPDATE`,{replacements:{id:req.params.findingId},type:QueryTypes.SELECT,transaction});
      const finding=rows[0];
      if(!finding)throw Object.assign(new Error('WORKER_HEALTH_FINDING_NOT_FOUND'),{statusCode:404});
      if(finding.completedAt||!['open','acknowledged','escalated'].includes(finding.status))throw Object.assign(new Error('RECOVERY_NOT_ACTIVE'),{statusCode:409});
      if(!finding.breachedAt)throw Object.assign(new Error('RECOVERY_SLA_NOT_BREACHED'),{statusCode:409});
      if(finding.reviewedAt)throw Object.assign(new Error('RECOVERY_BREACH_ALREADY_REVIEWED'),{statusCode:409});
      await sequelize.query(`UPDATE identity.notification_oncall_worker_health_findings
        SET recovery_breach_reviewed_at=now(),recovery_breach_reviewed_by=:actor,recovery_breach_review_note=:note,updated_at=now() WHERE id=:id`,
        {replacements:{actor:req.auth!.userId,note:parsed.data.note,id:req.params.findingId},transaction});
      await sequelize.query(`INSERT INTO identity.notification_oncall_worker_health_incident_events
        (finding_id,actor_user_id,event_type,note,metadata,event_key)
        VALUES(:id,:actor,'recovery_breach_reviewed',:note,jsonb_build_object('severity',:severity,'slaBasisAt',:basisAt,'breachedAt',:breachedAt),:eventKey)
        ON CONFLICT(finding_id,event_key) WHERE event_key IS NOT NULL DO NOTHING`,
        {replacements:{id:req.params.findingId,actor:req.auth!.userId,note:parsed.data.note,severity:finding.severity,basisAt:finding.basisAt,breachedAt:finding.breachedAt,eventKey:`recovery-breach-reviewed:${new Date(finding.basisAt).toISOString().replace(/[-:.TZ]/g,'')}`},transaction});
      return {findingId:req.params.findingId,severity:finding.severity,reviewed:true};
    });
    await writeAuditEvent({actorUserId:req.auth!.userId,eventType:'platform.notification.oncall_worker_health.recovery_breach_reviewed',entityType:'notification_oncall_worker_health_finding',entityId:req.params.findingId,request:req,metadata:{...data,note:parsed.data.note}});
    return res.json({data});
  }catch(error){return next(error);}
});


// P135: recovery breach escalation policy, queue and owner acknowledgement/rejection.
platformRouter.get('/platform/notifications/on-call-recovery-breach-escalations', requirePlatformPermission('platform.notifications.delivery.read'), async (_req,res,next)=>{
 try {
  const rows=await sequelize.query<any>(`SELECT f.id,f.worker_name AS "workerName",f.severity,f.recovery_sla_breached_at AS "breachedAt",f.recovery_breach_escalation_level AS "level",f.recovery_breach_escalation_owner_user_id AS "ownerUserId",f.recovery_breach_escalation_status AS "escalationStatus",f.recovery_breach_escalated_at AS "escalatedAt",f.recovery_breach_escalation_acknowledged_at AS "acknowledgedAt",f.recovery_breach_escalation_ack_due_at AS "acknowledgementDueAt",f.recovery_breach_escalation_exhausted_at AS "exhaustedAt",f.recovery_breach_escalation_note AS "decisionNote",f.recovery_progress_note AS "progressNote",f.recovery_progress_updated_at AS "progressUpdatedAt",f.recovery_progress_due_at AS "progressDueAt",f.recovery_progress_overdue_at AS "progressOverdueAt",f.recovery_owner_user_id AS "recoveryOwnerUserId",f.recovery_handoff_at AS "recoveryHandoffAt",f.recovery_completed_at AS "recoveryCompletedAt",f.recovery_closure_verified_at AS "recoveryClosureVerifiedAt",GREATEST(0,floor(extract(epoch FROM(now()-f.recovery_sla_breached_at))/60))::int AS "breachAgeMinutes" FROM identity.notification_oncall_worker_health_findings f WHERE f.recovery_sla_breached_at IS NOT NULL AND ((f.recovery_completed_at IS NULL AND f.status IN ('open','acknowledged','escalated')) OR (f.recovery_completed_at IS NOT NULL AND f.recovery_closure_verified_at IS NULL)) ORDER BY CASE f.severity WHEN 'critical' THEN 0 ELSE 1 END,f.recovery_sla_breached_at` ,{type:QueryTypes.SELECT});
  return res.json({data:{escalations:rows}});
 }catch(error){return next(error)}
});
platformRouter.get('/platform/notifications/on-call-recovery-breach-escalation-policies', requirePlatformPermission('platform.notifications.delivery.read'), async (_req,res,next)=>{
 try {const policies=await sequelize.query<any>(`SELECT severity,enabled,level_one_after_minutes AS "levelOneAfterMinutes",level_two_after_minutes AS "levelTwoAfterMinutes",level_one_ack_sla_minutes AS "levelOneAckSlaMinutes",level_two_ack_sla_minutes AS "levelTwoAckSlaMinutes",progress_sla_minutes AS "progressSlaMinutes",progress_level_one_after_minutes AS "progressLevelOneAfterMinutes",progress_level_two_after_minutes AS "progressLevelTwoAfterMinutes",progress_level_one_ack_sla_minutes AS "progressLevelOneAckSlaMinutes",progress_level_two_ack_sla_minutes AS "progressLevelTwoAckSlaMinutes",level_one_user_id AS "levelOneUserId",level_two_user_id AS "levelTwoUserId",updated_at AS "updatedAt" FROM identity.notification_oncall_recovery_breach_escalation_policies ORDER BY severity`,{type:QueryTypes.SELECT});return res.json({data:{policies}})}catch(error){return next(error)}
});
platformRouter.put('/platform/notifications/on-call-recovery-breach-escalation-policies/:severity', requireRecentMfa, requirePlatformPermission('platform.notifications.delivery.manage'), async (req,res,next)=>{
 const severity=z.enum(['warning','critical']).safeParse(req.params.severity);const parsed=z.object({enabled:z.boolean(),levelOneAfterMinutes:z.number().int().min(5).max(10080),levelTwoAfterMinutes:z.number().int().min(10).max(20160),levelOneAckSlaMinutes:z.number().int().min(1).max(10080),levelTwoAckSlaMinutes:z.number().int().min(1).max(20160),progressSlaMinutes:z.number().int().min(5).max(20160).optional(),progressLevelOneAfterMinutes:z.number().int().min(1).max(10080).optional(),progressLevelTwoAfterMinutes:z.number().int().min(2).max(20160).optional(),progressLevelOneAckSlaMinutes:z.number().int().min(1).max(10080).optional(),progressLevelTwoAckSlaMinutes:z.number().int().min(1).max(20160).optional(),levelOneUserId:z.string().uuid().nullable(),levelTwoUserId:z.string().uuid().nullable(),changeReason:z.string().trim().min(8).max(500)}).safeParse(req.body);
 if(!severity.success||!parsed.success||parsed.data.levelTwoAfterMinutes<=parsed.data.levelOneAfterMinutes||(parsed.data.progressLevelOneAfterMinutes!==undefined&&parsed.data.progressLevelTwoAfterMinutes!==undefined&&parsed.data.progressLevelTwoAfterMinutes<=parsed.data.progressLevelOneAfterMinutes))return res.status(400).json({error:'VALIDATION_ERROR'});
 try {const row=await sequelize.transaction(async transaction=>{const before=await sequelize.query<any>(`SELECT to_jsonb(p) AS policy FROM identity.notification_oncall_recovery_breach_escalation_policies p WHERE severity=:severity FOR UPDATE`,{replacements:{severity:req.params.severity},type:QueryTypes.SELECT,transaction});const rows=await sequelize.query<any>(`UPDATE identity.notification_oncall_recovery_breach_escalation_policies SET enabled=:enabled,level_one_after_minutes=:l1,level_two_after_minutes=:l2,level_one_ack_sla_minutes=:ack1,level_two_ack_sla_minutes=:ack2,progress_sla_minutes=COALESCE(:progressSla,progress_sla_minutes),progress_level_one_after_minutes=COALESCE(:progressL1,progress_level_one_after_minutes),progress_level_two_after_minutes=COALESCE(:progressL2,progress_level_two_after_minutes),progress_level_one_ack_sla_minutes=COALESCE(:progressAck1,progress_level_one_ack_sla_minutes),progress_level_two_ack_sla_minutes=COALESCE(:progressAck2,progress_level_two_ack_sla_minutes),level_one_user_id=:u1,level_two_user_id=:u2,updated_by_user_id=:actor,updated_at=now() WHERE severity=:severity RETURNING severity,enabled,level_one_after_minutes AS "levelOneAfterMinutes",level_two_after_minutes AS "levelTwoAfterMinutes",level_one_ack_sla_minutes AS "levelOneAckSlaMinutes",level_two_ack_sla_minutes AS "levelTwoAckSlaMinutes",progress_sla_minutes AS "progressSlaMinutes",progress_level_one_after_minutes AS "progressLevelOneAfterMinutes",progress_level_two_after_minutes AS "progressLevelTwoAfterMinutes",progress_level_one_ack_sla_minutes AS "progressLevelOneAckSlaMinutes",progress_level_two_ack_sla_minutes AS "progressLevelTwoAckSlaMinutes",level_one_user_id AS "levelOneUserId",level_two_user_id AS "levelTwoUserId",updated_at AS "updatedAt"`,{replacements:{enabled:parsed.data.enabled,l1:parsed.data.levelOneAfterMinutes,l2:parsed.data.levelTwoAfterMinutes,ack1:parsed.data.levelOneAckSlaMinutes,ack2:parsed.data.levelTwoAckSlaMinutes,progressSla:parsed.data.progressSlaMinutes??null,progressL1:parsed.data.progressLevelOneAfterMinutes??null,progressL2:parsed.data.progressLevelTwoAfterMinutes??null,progressAck1:parsed.data.progressLevelOneAckSlaMinutes??null,progressAck2:parsed.data.progressLevelTwoAckSlaMinutes??null,u1:parsed.data.levelOneUserId,u2:parsed.data.levelTwoUserId,actor:req.auth!.userId,severity:req.params.severity},type:QueryTypes.SELECT,transaction});await sequelize.query(`INSERT INTO identity.notification_oncall_recovery_breach_escalation_policy_history(severity,before_policy,after_policy,changed_by_user_id,change_reason) VALUES(:severity,CAST(:before AS jsonb),CAST(:after AS jsonb),:actor,:reason)`,{replacements:{severity:req.params.severity,before:JSON.stringify(before[0]?.policy??{}),after:JSON.stringify(rows[0]),actor:req.auth!.userId,reason:parsed.data.changeReason},transaction});return rows[0]});await writeAuditEvent({actorUserId:req.auth!.userId,eventType:'platform.notification.oncall_worker_health.recovery_breach_escalation_policy_updated',entityType:'notification_oncall_recovery_breach_escalation_policy',entityId:req.params.severity,request:req,metadata:parsed.data});return res.json({data:row})}catch(error){return next(error)}
});
platformRouter.get('/platform/notifications/on-call-recovery-breach-escalation-analytics', requirePlatformPermission('platform.notifications.delivery.read'), async (_req,res,next)=>{
 try {const bySeverity=await sequelize.query<any>(`SELECT severity,COUNT(*)::int AS "totalIncidents",COUNT(*) FILTER(WHERE recovery_breach_escalation_status='exhausted')::int AS "exhausted",COUNT(*) FILTER(WHERE recovery_breach_escalation_status='pending' AND recovery_breach_escalation_ack_due_at<=now())::int AS "acknowledgementOverdue",COUNT(*) FILTER(WHERE recovery_breach_escalation_status='acknowledged')::int AS "acknowledged",COUNT(*) FILTER(WHERE recovery_progress_due_at<=now() AND recovery_progress_overdue_at=recovery_progress_due_at AND recovery_completed_at IS NULL)::int AS "progressOverdue",ROUND(AVG(extract(epoch FROM(recovery_breach_escalation_acknowledged_at-recovery_sla_breached_at))/60) FILTER(WHERE recovery_breach_escalation_acknowledged_at IS NOT NULL),2) AS "averageBreachToAcknowledgementMinutes",ROUND(AVG(extract(epoch FROM(recovery_completed_at-recovery_sla_breached_at))/60) FILTER(WHERE recovery_completed_at IS NOT NULL),2) AS "averageBreachToRecoveryMinutes" FROM identity.notification_oncall_worker_health_findings WHERE recovery_sla_breached_at IS NOT NULL GROUP BY severity ORDER BY severity`,{type:QueryTypes.SELECT});const byOperator=await sequelize.query<any>(`SELECT recovery_breach_escalation_owner_user_id AS "ownerUserId",COUNT(*)::int AS "activeEscalations",COUNT(*) FILTER(WHERE recovery_breach_escalation_status='pending' AND recovery_breach_escalation_ack_due_at<=now())::int AS "overdueAcknowledgements",COUNT(*) FILTER(WHERE recovery_breach_escalation_status='acknowledged')::int AS "acknowledged" FROM identity.notification_oncall_worker_health_findings WHERE recovery_sla_breached_at IS NOT NULL AND recovery_completed_at IS NULL AND recovery_breach_escalation_owner_user_id IS NOT NULL GROUP BY recovery_breach_escalation_owner_user_id ORDER BY "activeEscalations" DESC`,{type:QueryTypes.SELECT});return res.json({data:{bySeverity,byOperator}})}catch(error){return next(error)}
});

platformRouter.get('/platform/notifications/on-call-recovery-breach-escalation-policy-history', requirePlatformPermission('platform.notifications.delivery.read'), async (req,res,next)=>{
 try {const severity=z.enum(['warning','critical']).optional().safeParse(req.query.severity);if(!severity.success)return res.status(400).json({error:'VALIDATION_ERROR'});const history=await sequelize.query<any>(`SELECT id,severity,before_policy AS "beforePolicy",after_policy AS "afterPolicy",changed_by_user_id AS "changedByUserId",changed_at AS "changedAt",change_reason AS "changeReason" FROM identity.notification_oncall_recovery_breach_escalation_policy_history WHERE (:severity IS NULL OR severity=:severity) ORDER BY changed_at DESC LIMIT 100`,{replacements:{severity:severity.data??null},type:QueryTypes.SELECT});return res.json({data:{history}})}catch(error){return next(error)}
});

platformRouter.post('/platform/notifications/on-call-worker-health-findings/:findingId/recovery/breach-escalation-decision', requireRecentMfa, requirePlatformPermission('platform.notifications.delivery.manage'), async (req,res,next)=>{
 const parsed=z.object({decision:z.enum(['acknowledge','reject']),note:z.string().trim().min(8).max(500)}).safeParse(req.body);if(!parsed.success||!z.string().uuid().safeParse(req.params.findingId).success)return res.status(400).json({error:'VALIDATION_ERROR'});
 try {const data=await sequelize.transaction(async transaction=>{const rows=await sequelize.query<any>(`SELECT id,severity,recovery_sla_basis_at AS "basisAt",recovery_breach_escalation_level AS level,recovery_breach_escalation_owner_user_id AS "ownerUserId",recovery_breach_escalation_status AS status,recovery_breach_escalation_ack_due_at AS "ackDueAt",recovery_completed_at AS "completedAt" FROM identity.notification_oncall_worker_health_findings WHERE id=:id FOR UPDATE`,{replacements:{id:req.params.findingId},type:QueryTypes.SELECT,transaction});const f=rows[0];if(!f)throw Object.assign(new Error('WORKER_HEALTH_FINDING_NOT_FOUND'),{statusCode:404});if(f.completedAt||!f.basisAt||Number(f.level)<1)throw Object.assign(new Error('RECOVERY_BREACH_ESCALATION_NOT_ACTIVE'),{statusCode:409});if(f.ownerUserId!==req.auth!.userId)throw Object.assign(new Error('RECOVERY_BREACH_ESCALATION_OWNER_REQUIRED'),{statusCode:403});if(f.status!=='pending')throw Object.assign(new Error('RECOVERY_BREACH_ESCALATION_ALREADY_DECIDED'),{statusCode:409});const ack=parsed.data.decision==='acknowledge';await sequelize.query(`UPDATE identity.notification_oncall_worker_health_findings SET recovery_breach_escalation_status=:status,recovery_breach_escalation_acknowledged_at=CASE WHEN :ack THEN now() ELSE NULL END,recovery_breach_escalation_ack_due_at=CASE WHEN :ack THEN NULL ELSE recovery_breach_escalation_ack_due_at END,recovery_breach_escalation_note=:note,updated_at=now() WHERE id=:id`,{replacements:{status:ack?'acknowledged':'rejected',ack,note:parsed.data.note,id:req.params.findingId},transaction});const action=ack?'acknowledged':'rejected';const basis=new Date(f.basisAt).toISOString().replace(/[-:.TZ]/g,'');await sequelize.query(`INSERT INTO identity.notification_oncall_worker_health_incident_events(finding_id,actor_user_id,event_type,note,metadata,event_key) VALUES(:id,:actor,:event,:note,jsonb_build_object('level',:level,'severity',:severity),:eventKey) ON CONFLICT(finding_id,event_key) WHERE event_key IS NOT NULL DO NOTHING`,{replacements:{id:req.params.findingId,actor:req.auth!.userId,event:ack?'recovery_breach_escalation_acknowledged':'recovery_breach_escalation_rejected',note:parsed.data.note,level:f.level,severity:f.severity,eventKey:`recovery-breach-${action}:${basis}:L${f.level}`},transaction});return {findingId:req.params.findingId,decision:action,level:f.level}});await writeAuditEvent({actorUserId:req.auth!.userId,eventType:`platform.notification.oncall_worker_health.recovery_breach_escalation_${data.decision}`,entityType:'notification_oncall_worker_health_finding',entityId:req.params.findingId,request:req,metadata:{...data,note:parsed.data.note}});return res.json({data})}catch(error){return next(error)}
});

// P137: acknowledged escalation progress, recovery handoff and verified closure.
platformRouter.get('/platform/notifications/on-call-worker-health-findings/:findingId/recovery/progress-history', requirePlatformPermission('platform.notifications.delivery.read'), async (req,res,next)=>{
 if(!z.string().uuid().safeParse(req.params.findingId).success)return res.status(400).json({error:'VALIDATION_ERROR'});
 try {const history=await sequelize.query<any>(`SELECT id,finding_id AS "findingId",actor_user_id AS "actorUserId",escalation_level AS "escalationLevel",progress_note AS "progressNote",progress_due_at AS "progressDueAt",recorded_at AS "recordedAt" FROM identity.notification_oncall_recovery_progress_history WHERE finding_id=:id ORDER BY recorded_at DESC LIMIT 100`,{replacements:{id:req.params.findingId},type:QueryTypes.SELECT});return res.json({data:{history}})}catch(error){return next(error)}
});

platformRouter.post('/platform/notifications/on-call-worker-health-findings/:findingId/recovery/progress', requireRecentMfa, requirePlatformPermission('platform.notifications.delivery.manage'), async (req,res,next)=>{
 const parsed=z.object({note:z.string().trim().min(8).max(500)}).safeParse(req.body);if(!parsed.success||!z.string().uuid().safeParse(req.params.findingId).success)return res.status(400).json({error:'VALIDATION_ERROR'});
 try {const data=await sequelize.transaction(async transaction=>{const rows=await sequelize.query<any>(`SELECT f.id,f.severity,f.recovery_sla_basis_at AS "basisAt",f.recovery_breach_escalation_level AS level,f.recovery_breach_escalation_owner_user_id AS "escalationOwnerId",f.recovery_breach_escalation_status AS status,f.recovery_completed_at AS "completedAt",p.progress_sla_minutes AS "progressSlaMinutes" FROM identity.notification_oncall_worker_health_findings f JOIN identity.notification_oncall_recovery_breach_escalation_policies p ON p.severity=f.severity WHERE f.id=:id FOR UPDATE OF f`,{replacements:{id:req.params.findingId},type:QueryTypes.SELECT,transaction});const f=rows[0];if(!f)throw Object.assign(new Error('WORKER_HEALTH_FINDING_NOT_FOUND'),{statusCode:404});if(f.completedAt||!f.basisAt||f.status!=='acknowledged'||Number(f.level)<1)throw Object.assign(new Error('ACKNOWLEDGED_ACTIVE_ESCALATION_REQUIRED'),{statusCode:409});if(f.escalationOwnerId!==req.auth!.userId&&f.recoveryOwnerId!==req.auth!.userId)throw Object.assign(new Error('RECOVERY_ESCALATION_OR_RECOVERY_OWNER_REQUIRED'),{statusCode:403});const updated=await sequelize.query<any>(`UPDATE identity.notification_oncall_worker_health_findings SET recovery_progress_cycle_id=gen_random_uuid(),recovery_progress_note=:note,recovery_progress_updated_at=now(),recovery_progress_due_at=now()+(:sla * interval '1 minute'),recovery_progress_overdue_at=NULL,recovery_progress_escalation_level=0,recovery_progress_escalation_owner_user_id=NULL,recovery_progress_escalation_status='not_started',recovery_progress_escalation_ack_due_at=NULL,recovery_progress_escalation_acknowledged_at=NULL,recovery_progress_escalation_exhausted_at=NULL,recovery_progress_escalation_note=NULL,updated_at=now() WHERE id=:id RETURNING recovery_progress_due_at AS "progressDueAt",recovery_progress_updated_at AS "progressUpdatedAt"`,{replacements:{note:parsed.data.note,sla:f.progressSlaMinutes,id:f.id},type:QueryTypes.SELECT,transaction});await sequelize.query(`INSERT INTO identity.notification_oncall_recovery_progress_history(finding_id,actor_user_id,escalation_level,progress_note,progress_due_at) VALUES(:id,:actor,:level,:note,:due)`,{replacements:{id:f.id,actor:req.auth!.userId,level:f.level,note:parsed.data.note,due:updated[0].progressDueAt},transaction});const basis=new Date(f.basisAt).toISOString().replace(/[-:.TZ]/g,'');await sequelize.query(`INSERT INTO identity.notification_oncall_worker_health_incident_events(finding_id,actor_user_id,event_type,note,metadata,event_key) VALUES(:id,:actor,'recovery_progress_updated',:note,jsonb_build_object('level',:level,'progressDueAt',:due),:key) ON CONFLICT(finding_id,event_key) WHERE event_key IS NOT NULL DO NOTHING`,{replacements:{id:f.id,actor:req.auth!.userId,level:f.level,note:parsed.data.note,due:updated[0].progressDueAt,key:`recovery-progress-updated:${basis}:L${f.level}:${Date.now()}`},transaction});return {findingId:f.id,progressDueAt:updated[0].progressDueAt}});await writeAuditEvent({actorUserId:req.auth!.userId,eventType:'platform.notification.oncall_worker_health.recovery_progress_updated',entityType:'notification_oncall_worker_health_finding',entityId:req.params.findingId,request:req,metadata:{...data,note:parsed.data.note}});return res.json({data})}catch(error){return next(error)}
});

platformRouter.post('/platform/notifications/on-call-worker-health-findings/:findingId/recovery/escalation-handoff', requireRecentMfa, requirePlatformPermission('platform.notifications.delivery.manage'), async (req,res,next)=>{
 const parsed=z.object({recoveryOwnerUserId:z.string().uuid(),note:z.string().trim().min(8).max(500)}).safeParse(req.body);if(!parsed.success||!z.string().uuid().safeParse(req.params.findingId).success)return res.status(400).json({error:'VALIDATION_ERROR'});
 try {const data=await sequelize.transaction(async transaction=>{const rows=await sequelize.query<any>(`SELECT id,severity,recovery_sla_basis_at AS "basisAt",recovery_breach_escalation_level AS level,recovery_breach_escalation_owner_user_id AS "escalationOwnerId",recovery_breach_escalation_status AS status,recovery_completed_at AS "completedAt",recovery_owner_user_id AS "previousRecoveryOwnerId" FROM identity.notification_oncall_worker_health_findings WHERE id=:id FOR UPDATE`,{replacements:{id:req.params.findingId},type:QueryTypes.SELECT,transaction});const f=rows[0];if(!f)throw Object.assign(new Error('WORKER_HEALTH_FINDING_NOT_FOUND'),{statusCode:404});if(f.completedAt||!f.basisAt||f.status!=='acknowledged'||Number(f.level)<1)throw Object.assign(new Error('ACKNOWLEDGED_ACTIVE_ESCALATION_REQUIRED'),{statusCode:409});if(f.escalationOwnerId!==req.auth!.userId)throw Object.assign(new Error('RECOVERY_ESCALATION_OWNER_REQUIRED'),{statusCode:403});if(f.previousRecoveryOwnerId===parsed.data.recoveryOwnerUserId)throw Object.assign(new Error('RECOVERY_OWNER_UNCHANGED'),{statusCode:409});const eligible=await sequelize.query<any>(`SELECT u.id FROM identity.users u JOIN platform.platform_roles pr ON pr.user_id=u.id JOIN identity.role_permissions rp ON rp.role_id=pr.role_id JOIN identity.permissions pm ON pm.id=rp.permission_id AND pm.code='platform.notifications.delivery.manage' WHERE u.id=:owner AND u.status='active' LIMIT 1`,{replacements:{owner:parsed.data.recoveryOwnerUserId},type:QueryTypes.SELECT,transaction});if(!eligible.length)throw Object.assign(new Error('RECOVERY_OWNER_NOT_ELIGIBLE'),{statusCode:409});await sequelize.query(`UPDATE identity.notification_oncall_worker_health_findings SET recovery_owner_user_id=:owner,recovery_handoff_at=now(),recovery_handoff_by_user_id=:actor,recovery_handoff_note=:note,updated_at=now() WHERE id=:id`,{replacements:{owner:parsed.data.recoveryOwnerUserId,actor:req.auth!.userId,note:parsed.data.note,id:f.id},transaction});const basis=new Date(f.basisAt).toISOString().replace(/[-:.TZ]/g,'');await sequelize.query(`INSERT INTO identity.notification_oncall_worker_health_incident_events(finding_id,actor_user_id,event_type,note,metadata,event_key) VALUES(:id,:actor,'recovery_escalation_handoff',:note,jsonb_build_object('level',:level,'fromRecoveryOwnerId',:fromOwner,'toRecoveryOwnerId',:toOwner),:key) ON CONFLICT(finding_id,event_key) WHERE event_key IS NOT NULL DO NOTHING`,{replacements:{id:f.id,actor:req.auth!.userId,note:parsed.data.note,level:f.level,fromOwner:f.previousRecoveryOwnerId,toOwner:parsed.data.recoveryOwnerUserId,key:`recovery-escalation-handoff:${basis}:L${f.level}:${Date.now()}`},transaction});return {findingId:f.id,previousRecoveryOwnerId:f.previousRecoveryOwnerId,recoveryOwnerUserId:parsed.data.recoveryOwnerUserId}});await writeAuditEvent({actorUserId:req.auth!.userId,eventType:'platform.notification.oncall_worker_health.recovery_escalation_handoff',entityType:'notification_oncall_worker_health_finding',entityId:req.params.findingId,request:req,metadata:{...data,note:parsed.data.note}});return res.json({data})}catch(error){return next(error)}
});

platformRouter.post('/platform/notifications/on-call-worker-health-findings/:findingId/recovery/verify-closure', requireRecentMfa, requirePlatformPermission('platform.notifications.delivery.manage'), async (req,res,next)=>{
 const parsed=z.object({note:z.string().trim().min(12).max(500)}).safeParse(req.body);if(!parsed.success||!z.string().uuid().safeParse(req.params.findingId).success)return res.status(400).json({error:'VALIDATION_ERROR'});
 try {const data=await sequelize.transaction(async transaction=>{const rows=await sequelize.query<any>(`SELECT id,recovery_owner_user_id AS "recoveryOwnerId",recovery_completed_at AS "completedAt",recovery_closure_verified_at AS "verifiedAt",status FROM identity.notification_oncall_worker_health_findings WHERE id=:id FOR UPDATE`,{replacements:{id:req.params.findingId},type:QueryTypes.SELECT,transaction});const f=rows[0];if(!f)throw Object.assign(new Error('WORKER_HEALTH_FINDING_NOT_FOUND'),{statusCode:404});if(!f.completedAt)throw Object.assign(new Error('RECOVERY_COMPLETION_REQUIRED'),{statusCode:409});if(f.verifiedAt)throw Object.assign(new Error('RECOVERY_CLOSURE_ALREADY_VERIFIED'),{statusCode:409});if(f.recoveryOwnerId!==req.auth!.userId)throw Object.assign(new Error('RECOVERY_OWNER_REQUIRED'),{statusCode:403});const updated=await sequelize.query<any>(`UPDATE identity.notification_oncall_worker_health_findings SET recovery_closure_verified_at=now(),recovery_closure_verified_by_user_id=:actor,recovery_closure_verification_note=:note,updated_at=now() WHERE id=:id RETURNING recovery_closure_verified_at AS "verifiedAt"`,{replacements:{actor:req.auth!.userId,note:parsed.data.note,id:f.id},type:QueryTypes.SELECT,transaction});await sequelize.query(`INSERT INTO identity.notification_oncall_worker_health_incident_events(finding_id,actor_user_id,event_type,note,metadata,event_key) VALUES(:id,:actor,'recovery_closure_verified',:note,jsonb_build_object('incidentStatus',:status),:key) ON CONFLICT(finding_id,event_key) WHERE event_key IS NOT NULL DO NOTHING`,{replacements:{id:f.id,actor:req.auth!.userId,note:parsed.data.note,status:f.status,key:`recovery-closure-verified:${f.id}`},transaction});return {findingId:f.id,verifiedAt:updated[0].verifiedAt,incidentResolved:f.status==='resolved'}});await writeAuditEvent({actorUserId:req.auth!.userId,eventType:'platform.notification.oncall_worker_health.recovery_closure_verified',entityType:'notification_oncall_worker_health_finding',entityId:req.params.findingId,request:req,metadata:{...data,note:parsed.data.note}});return res.json({data})}catch(error){return next(error)}
});

// P138: stalled recovery progress escalation queue and operator decisions.
platformRouter.get('/platform/notifications/on-call-recovery-progress-escalations', requirePlatformPermission('platform.notifications.delivery.read'), async (_req,res,next)=>{
 try {const rows=await sequelize.query<any>(`SELECT f.id,f.worker_name AS "workerName",f.severity,f.recovery_progress_note AS "progressNote",f.recovery_progress_due_at AS "progressDueAt",f.recovery_progress_overdue_at AS "progressOverdueAt",f.recovery_progress_escalation_level AS level,f.recovery_progress_escalation_owner_user_id AS "ownerUserId",f.recovery_progress_escalation_status AS status,f.recovery_progress_escalation_ack_due_at AS "acknowledgementDueAt",f.recovery_progress_escalated_at AS "escalatedAt",f.recovery_progress_escalation_exhausted_at AS "exhaustedAt",f.recovery_owner_user_id AS "recoveryOwnerUserId",GREATEST(0,floor(extract(epoch FROM(now()-f.recovery_progress_overdue_at))/60))::int AS "stalledMinutes" FROM identity.notification_oncall_worker_health_findings f WHERE f.recovery_progress_overdue_at IS NOT NULL AND f.recovery_completed_at IS NULL AND f.recovery_closure_verified_at IS NULL AND f.status IN ('open','acknowledged','escalated') ORDER BY CASE f.severity WHEN 'critical' THEN 0 ELSE 1 END,f.recovery_progress_overdue_at`,{type:QueryTypes.SELECT});return res.json({data:{escalations:rows}})}catch(error){return next(error)}
});
platformRouter.post('/platform/notifications/on-call-worker-health-findings/:findingId/recovery/progress-escalation-decision', requireRecentMfa, requirePlatformPermission('platform.notifications.delivery.manage'), async (req,res,next)=>{
 const parsed=z.object({decision:z.enum(['acknowledge','reject']),note:z.string().trim().min(8).max(500)}).safeParse(req.body);if(!parsed.success||!z.string().uuid().safeParse(req.params.findingId).success)return res.status(400).json({error:'VALIDATION_ERROR'});
 try {const data=await sequelize.transaction(async transaction=>{const rows=await sequelize.query<any>(`SELECT id,severity,recovery_sla_basis_at AS "basisAt",recovery_progress_overdue_at AS "overdueAt",recovery_progress_escalation_level AS level,recovery_progress_escalation_owner_user_id AS "ownerId",recovery_progress_escalation_status AS status,recovery_progress_escalation_ack_due_at AS "ackDueAt",recovery_owner_user_id AS "recoveryOwnerId",recovery_progress_escalation_note AS "decisionNote" FROM identity.notification_oncall_worker_health_findings WHERE id=:id FOR UPDATE`,{replacements:{id:req.params.findingId},type:QueryTypes.SELECT,transaction});const f=rows[0];if(!f)throw Object.assign(new Error('WORKER_HEALTH_FINDING_NOT_FOUND'),{statusCode:404});if(!f.overdueAt)throw Object.assign(new Error('RECOVERY_PROGRESS_NOT_OVERDUE'),{statusCode:409});if(!['pending','unassigned'].includes(f.status))throw Object.assign(new Error('PROGRESS_ESCALATION_NOT_PENDING'),{statusCode:409});if(f.ownerId!==req.auth!.userId&&!(f.ownerId===null&&f.status==='unassigned'))throw Object.assign(new Error('PROGRESS_ESCALATION_OWNER_REQUIRED'),{statusCode:403});if(parsed.data.decision==='acknowledge'){await sequelize.query(`UPDATE identity.notification_oncall_worker_health_findings SET recovery_progress_escalation_status='acknowledged',recovery_progress_escalation_acknowledged_at=now(),recovery_progress_escalation_ack_due_at=NULL,recovery_progress_escalation_note=:note,recovery_owner_user_id=:actor,recovery_handoff_at=now(),recovery_handoff_by_user_id=:actor,recovery_handoff_note=:note,recovery_progress_updated_at=now(),recovery_progress_due_at=now()+(p.progress_sla_minutes*interval '1 minute'),recovery_progress_overdue_at=NULL,updated_at=now() FROM identity.notification_oncall_recovery_breach_escalation_policies p WHERE identity.notification_oncall_worker_health_findings.id=:id AND p.severity=identity.notification_oncall_worker_health_findings.severity`,{replacements:{note:parsed.data.note,actor:req.auth!.userId,id:f.id},transaction});}else{await sequelize.query(`UPDATE identity.notification_oncall_worker_health_findings SET recovery_progress_escalation_owner_user_id=:actor,recovery_progress_escalation_status='rejected',recovery_progress_escalation_note=:note,recovery_progress_escalation_ack_due_at=now(),updated_at=now() WHERE id=:id`,{replacements:{note:parsed.data.note,actor:req.auth!.userId,id:f.id},transaction});}const basis=new Date(f.overdueAt).toISOString().replace(/[-:.TZ]/g,'');const eventType=parsed.data.decision==='acknowledge'?'recovery_progress_escalation_acknowledged':'recovery_progress_escalation_rejected';await sequelize.query(`INSERT INTO identity.notification_oncall_worker_health_incident_events(finding_id,actor_user_id,event_type,note,metadata,event_key) VALUES(:id,:actor,:event,:note,jsonb_build_object('level',:level,'previousRecoveryOwnerId',:previousOwner,'newRecoveryOwnerId',:newOwner),:key) ON CONFLICT(finding_id,event_key) WHERE event_key IS NOT NULL DO NOTHING`,{replacements:{id:f.id,actor:req.auth!.userId,event:eventType,note:parsed.data.note,level:f.level,previousOwner:f.recoveryOwnerId,newOwner:parsed.data.decision==='acknowledge'?req.auth!.userId:null,key:`recovery-progress-decision:${basis}:L${f.level}`},transaction});return {findingId:f.id,decision:parsed.data.decision,level:f.level,recoveryOwnerUserId:parsed.data.decision==='acknowledge'?req.auth!.userId:f.recoveryOwnerId}});await writeAuditEvent({actorUserId:req.auth!.userId,eventType:`platform.notification.oncall_worker_health.recovery_progress_escalation_${parsed.data.decision}`,entityType:'notification_oncall_worker_health_finding',entityId:req.params.findingId,request:req,metadata:{...data,note:parsed.data.note}});return res.json({data})}catch(error){return next(error)}
});
platformRouter.post('/platform/notifications/on-call-worker-health-findings/:findingId/recovery/progress-escalation-recover', requireRecentMfa, requirePlatformPermission('platform.notifications.delivery.manage'), async (req,res,next)=>{
 const parsed=z.object({note:z.string().trim().min(12).max(500)}).safeParse(req.body);if(!parsed.success||!z.string().uuid().safeParse(req.params.findingId).success)return res.status(400).json({error:'VALIDATION_ERROR'});
 try {const data=await sequelize.transaction(async transaction=>{const rows=await sequelize.query<any>(`SELECT f.id,f.severity,f.recovery_progress_overdue_at AS "overdueAt",f.recovery_progress_escalation_level AS level,f.recovery_progress_escalation_status AS status,f.recovery_completed_at AS "completedAt",f.recovery_closure_verified_at AS "verifiedAt",p.progress_sla_minutes AS "progressSlaMinutes" FROM identity.notification_oncall_worker_health_findings f JOIN identity.notification_oncall_recovery_breach_escalation_policies p ON p.severity=f.severity WHERE f.id=:id FOR UPDATE OF f`,{replacements:{id:req.params.findingId},type:QueryTypes.SELECT,transaction});const f=rows[0];if(!f)throw Object.assign(new Error('WORKER_HEALTH_FINDING_NOT_FOUND'),{statusCode:404});if(f.status!=='exhausted'||!f.overdueAt)throw Object.assign(new Error('EXHAUSTED_PROGRESS_ESCALATION_REQUIRED'),{statusCode:409});if(f.completedAt||f.verifiedAt)throw Object.assign(new Error('RECOVERY_ALREADY_COMPLETED_OR_VERIFIED'),{statusCode:409});const active=await sequelize.query<any>(`SELECT id FROM identity.users WHERE id=:actor AND status='active'`,{replacements:{actor:req.auth!.userId},type:QueryTypes.SELECT,transaction});if(!active.length)throw Object.assign(new Error('ACTIVE_PLATFORM_OPERATOR_REQUIRED'),{statusCode:403});const updated=await sequelize.query<any>(`UPDATE identity.notification_oncall_worker_health_findings SET recovery_progress_escalation_owner_user_id=:actor,recovery_progress_escalation_status='acknowledged',recovery_progress_escalation_acknowledged_at=now(),recovery_progress_escalation_ack_due_at=NULL,recovery_progress_escalation_exhausted_at=NULL,recovery_progress_escalation_note=:note,recovery_owner_user_id=:actor,recovery_handoff_at=now(),recovery_handoff_by_user_id=:actor,recovery_handoff_note=:note,recovery_progress_updated_at=now(),recovery_progress_due_at=now()+(:sla*interval '1 minute'),recovery_progress_overdue_at=NULL,updated_at=now() WHERE id=:id RETURNING recovery_progress_due_at AS "progressDueAt"`,{replacements:{actor:req.auth!.userId,note:parsed.data.note,sla:f.progressSlaMinutes,id:f.id},type:QueryTypes.SELECT,transaction});await sequelize.query(`INSERT INTO identity.notification_oncall_worker_health_incident_events(finding_id,actor_user_id,event_type,note,metadata,event_key) VALUES(:id,:actor,'recovery_progress_owner_reassigned',:note,jsonb_build_object('level',:level,'reason','manual_takeover_after_exhaustion','newRecoveryOwnerId',:actor),:key) ON CONFLICT(finding_id,event_key) WHERE event_key IS NOT NULL DO NOTHING`,{replacements:{id:f.id,actor:req.auth!.userId,note:parsed.data.note,level:f.level,key:`recovery-progress-manual-takeover:${f.id}:${Date.now()}`},transaction});return {findingId:f.id,recoveryOwnerUserId:req.auth!.userId,progressDueAt:updated[0].progressDueAt,status:'acknowledged'}});await writeAuditEvent({actorUserId:req.auth!.userId,eventType:'platform.notification.oncall_worker_health.recovery_progress_manual_takeover',entityType:'notification_oncall_worker_health_finding',entityId:req.params.findingId,request:req,metadata:{...data,note:parsed.data.note}});return res.json({data})}catch(error){return next(error)}
});
// P139: bounded effectiveness metrics and searchable immutable progress-escalation history.
platformRouter.get('/platform/notifications/on-call-recovery-progress-effectiveness', requirePlatformPermission('platform.notifications.delivery.read'), async (req,res,next)=>{
 const fromDate=String(req.query.fromDate??'');const toDate=String(req.query.toDate??'');
 if(!isValidRecoveryProgressAnalyticsRange(fromDate,toDate))return res.status(400).json({error:'INVALID_DATE_RANGE'});
 try {
  const replacements={fromTs:`${fromDate}T00:00:00.000Z`,toTs:toDate};
  const [bySeverity,operators,summary,durations]=await Promise.all([
   sequelize.query<any>(`WITH cycle_events AS (
     SELECT cycle_id,finding_id,
       MIN(occurred_at) FILTER(WHERE event_type='recovery_progress_overdue') AS overdue_at,
       MIN(occurred_at) FILTER(WHERE event_type='recovery_progress_escalated') AS first_escalated_at,
       MIN(occurred_at) FILTER(WHERE event_type='recovery_progress_escalation_acknowledged') AS first_ack_at,
       COUNT(*) FILTER(WHERE event_type='recovery_progress_escalated')::int AS escalation_count,
       COUNT(*) FILTER(WHERE event_type='recovery_progress_escalation_rejected')::int AS rejection_count,
       COUNT(*) FILTER(WHERE event_type='recovery_progress_escalation_exhausted')::int AS exhausted_count,
       COUNT(*) FILTER(WHERE event_type='recovery_progress_owner_reassigned')::int AS takeover_count
     FROM identity.notification_oncall_worker_health_incident_events
     WHERE recovery_progress_cycle_id IS NOT NULL AND occurred_at>=:fromTs AND occurred_at<(CAST(:toTs AS date)+INTERVAL '1 day')
       AND event_type IN ('recovery_progress_overdue','recovery_progress_escalated','recovery_progress_escalation_acknowledged','recovery_progress_escalation_rejected','recovery_progress_escalation_exhausted','recovery_progress_owner_reassigned')
     GROUP BY cycle_id,finding_id
   ) SELECT f.severity,COUNT(*)::int AS "cycles",
       COUNT(*) FILTER(WHERE e.first_escalated_at IS NOT NULL)::int AS "escalatedCycles",
       COUNT(*) FILTER(WHERE e.first_ack_at IS NOT NULL)::int AS "acknowledgedCycles",
       SUM(e.escalation_count)::int AS "escalationEvents",SUM(e.rejection_count)::int AS "rejections",
       SUM(e.exhausted_count)::int AS "exhausted",SUM(e.takeover_count)::int AS "manualTakeovers"
     FROM cycle_events e JOIN identity.notification_oncall_worker_health_findings f ON f.id=e.finding_id
     WHERE e.overdue_at IS NOT NULL GROUP BY f.severity ORDER BY f.severity`,{replacements,type:QueryTypes.SELECT}),
   sequelize.query<any>(`SELECT COALESCE(e.actor_user_id::text,e.metadata->>'ownerUserId') AS "operatorUserId",
       COUNT(DISTINCT e.recovery_progress_cycle_id)::int AS "cyclesTouched",
       COUNT(*) FILTER(WHERE e.event_type='recovery_progress_escalation_acknowledged')::int AS "acknowledgements",
       COUNT(*) FILTER(WHERE e.event_type='recovery_progress_escalation_rejected')::int AS "rejections",
       COUNT(*) FILTER(WHERE e.event_type='recovery_progress_owner_reassigned')::int AS "takeovers",
       COUNT(*) FILTER(WHERE e.event_type='recovery_progress_escalated')::int AS "escalationsReceived"
     FROM identity.notification_oncall_worker_health_incident_events e
     WHERE e.recovery_progress_cycle_id IS NOT NULL AND e.occurred_at>=:fromTs AND e.occurred_at<(CAST(:toTs AS date)+INTERVAL '1 day')
       AND e.event_type IN ('recovery_progress_escalation_acknowledged','recovery_progress_escalation_rejected','recovery_progress_owner_reassigned','recovery_progress_escalated')
     GROUP BY COALESCE(e.actor_user_id::text,e.metadata->>'ownerUserId') ORDER BY COUNT(*) DESC,COALESCE(e.actor_user_id::text,e.metadata->>'ownerUserId') LIMIT 100`,{replacements,type:QueryTypes.SELECT}),
   sequelize.query<any>(`SELECT COUNT(DISTINCT recovery_progress_cycle_id)::int AS "progressCycles",
       COUNT(*) FILTER(WHERE event_type='recovery_progress_overdue')::int AS "overdueEvents",
       COUNT(*) FILTER(WHERE event_type='recovery_progress_escalation_acknowledged')::int AS "acknowledgements",
       COUNT(*) FILTER(WHERE event_type='recovery_progress_escalation_rejected')::int AS "rejections",
       COUNT(*) FILTER(WHERE event_type='recovery_progress_escalation_exhausted')::int AS "exhaustions",
       COUNT(*) FILTER(WHERE event_type='recovery_closure_verified')::int AS "verifiedClosures"
     FROM identity.notification_oncall_worker_health_incident_events
     WHERE recovery_progress_cycle_id IS NOT NULL AND occurred_at>=:fromTs AND occurred_at<(CAST(:toTs AS date)+INTERVAL '1 day')`,{replacements,type:QueryTypes.SELECT}),
   sequelize.query<any>(`WITH cycle_events AS (
     SELECT cycle_id,finding_id,MIN(occurred_at) FILTER(WHERE event_type='recovery_progress_overdue') AS overdue_at,
       MIN(occurred_at) FILTER(WHERE event_type='recovery_progress_escalated') AS escalated_at,
       MIN(occurred_at) FILTER(WHERE event_type='recovery_progress_escalation_acknowledged') AS acknowledged_at
     FROM identity.notification_oncall_worker_health_incident_events
     WHERE recovery_progress_cycle_id IS NOT NULL AND occurred_at>=:fromTs AND occurred_at<(CAST(:toTs AS date)+INTERVAL '1 day')
       AND event_type IN ('recovery_progress_overdue','recovery_progress_escalated','recovery_progress_escalation_acknowledged') GROUP BY cycle_id,finding_id
   ) SELECT f.severity,COUNT(*) FILTER(WHERE e.overdue_at IS NOT NULL)::int AS "cycleSamples",
       percentile_cont(0.5) WITHIN GROUP(ORDER BY GREATEST(0,extract(epoch FROM(e.escalated_at-e.overdue_at))/60.0)) FILTER(WHERE e.escalated_at IS NOT NULL AND e.overdue_at IS NOT NULL) AS "escalationP50Minutes",
       percentile_cont(0.95) WITHIN GROUP(ORDER BY GREATEST(0,extract(epoch FROM(e.escalated_at-e.overdue_at))/60.0)) FILTER(WHERE e.escalated_at IS NOT NULL AND e.overdue_at IS NOT NULL) AS "escalationP95Minutes",
       percentile_cont(0.5) WITHIN GROUP(ORDER BY GREATEST(0,extract(epoch FROM(e.acknowledged_at-e.escalated_at))/60.0)) FILTER(WHERE e.acknowledged_at IS NOT NULL AND e.escalated_at IS NOT NULL) AS "acknowledgementP50Minutes",
       percentile_cont(0.95) WITHIN GROUP(ORDER BY GREATEST(0,extract(epoch FROM(e.acknowledged_at-e.escalated_at))/60.0)) FILTER(WHERE e.acknowledged_at IS NOT NULL AND e.escalated_at IS NOT NULL) AS "acknowledgementP95Minutes"
     FROM cycle_events e JOIN identity.notification_oncall_worker_health_findings f ON f.id=e.finding_id
     WHERE e.overdue_at IS NOT NULL GROUP BY f.severity ORDER BY f.severity`,{replacements,type:QueryTypes.SELECT})
  ]);
  return res.json({data:{fromDate,toDate,summary:summary[0]??{},bySeverity,operators,durations,cohortBasis:'recovery_progress_cycle_id'}});
 }catch(error){return next(error)}
});
platformRouter.get('/platform/notifications/on-call-recovery-progress-cycle-outcomes', requirePlatformPermission('platform.notifications.delivery.read'), async (req,res,next)=>{
 const fromDate=String(req.query.from??'');const toDate=String(req.query.to??'');
 if(!isValidRecoveryProgressAnalyticsRange(fromDate,toDate))return res.status(400).json({error:'INVALID_DATE_RANGE'});
 const replacements={fromTs:`${fromDate}T00:00:00.000Z`,toTs:toDate};
 try{
  const [summary,bySeverity,durations,operators]=await Promise.all([
   sequelize.query<any>(`SELECT COUNT(*)::int AS "totalCycles",
     COUNT(*) FILTER(WHERE outcome='in_progress')::int AS "inProgress",
     COUNT(*) FILTER(WHERE outcome='recovered')::int AS "recovered",
     COUNT(*) FILTER(WHERE outcome='verified')::int AS "verified",
     COUNT(*) FILTER(WHERE outcome='exhausted')::int AS "exhausted",
     COUNT(*) FILTER(WHERE outcome='reopened')::int AS "reopened",
     COUNT(*) FILTER(WHERE outcome IN ('recovered','verified'))::int AS "recoveredOrVerified"
    FROM identity.notification_oncall_recovery_progress_cycles
    WHERE started_at>=:fromTs AND started_at<(CAST(:toTs AS date)+INTERVAL '1 day')`,{replacements,type:QueryTypes.SELECT}),
   sequelize.query<any>(`SELECT severity,COUNT(*)::int AS "totalCycles",
     COUNT(*) FILTER(WHERE outcome='in_progress')::int AS "inProgress",
     COUNT(*) FILTER(WHERE outcome='recovered')::int AS "recovered",
     COUNT(*) FILTER(WHERE outcome='verified')::int AS "verified",
     COUNT(*) FILTER(WHERE outcome='exhausted')::int AS "exhausted",
     COUNT(*) FILTER(WHERE outcome='reopened')::int AS "reopened",
     ROUND(100.0*COUNT(*) FILTER(WHERE outcome IN ('recovered','verified'))/NULLIF(COUNT(*),0),2) AS "recoveryRatePercent",
     ROUND(100.0*COUNT(*) FILTER(WHERE outcome='verified')/NULLIF(COUNT(*),0),2) AS "verifiedClosureRatePercent"
    FROM identity.notification_oncall_recovery_progress_cycles
    WHERE started_at>=:fromTs AND started_at<(CAST(:toTs AS date)+INTERVAL '1 day')
    GROUP BY severity ORDER BY severity`,{replacements,type:QueryTypes.SELECT}),
   sequelize.query<any>(`SELECT severity,
     COUNT(*) FILTER(WHERE recovered_at IS NOT NULL)::int AS "recoverySamples",
     percentile_cont(0.5) WITHIN GROUP(ORDER BY GREATEST(0,extract(epoch FROM(recovered_at-started_at))/60.0)) FILTER(WHERE recovered_at IS NOT NULL) AS "timeToRecoveryP50Minutes",
     percentile_cont(0.95) WITHIN GROUP(ORDER BY GREATEST(0,extract(epoch FROM(recovered_at-started_at))/60.0)) FILTER(WHERE recovered_at IS NOT NULL) AS "timeToRecoveryP95Minutes",
     COUNT(*) FILTER(WHERE verified_at IS NOT NULL)::int AS "verifiedSamples",
     percentile_cont(0.5) WITHIN GROUP(ORDER BY GREATEST(0,extract(epoch FROM(verified_at-started_at))/60.0)) FILTER(WHERE verified_at IS NOT NULL) AS "timeToVerifiedClosureP50Minutes",
     percentile_cont(0.95) WITHIN GROUP(ORDER BY GREATEST(0,extract(epoch FROM(verified_at-started_at))/60.0)) FILTER(WHERE verified_at IS NOT NULL) AS "timeToVerifiedClosureP95Minutes"
    FROM identity.notification_oncall_recovery_progress_cycles
    WHERE started_at>=:fromTs AND started_at<(CAST(:toTs AS date)+INTERVAL '1 day')
    GROUP BY severity ORDER BY severity`,{replacements,type:QueryTypes.SELECT}),
   sequelize.query<any>(`SELECT e.actor_user_id AS "operatorUserId",
     COUNT(DISTINCT e.recovery_progress_cycle_id)::int AS "cyclesTouched",
     COUNT(*) FILTER(WHERE e.event_type='recovery_completed')::int AS "recoveriesCompleted",
     COUNT(*) FILTER(WHERE e.event_type='recovery_closure_verified')::int AS "closuresVerified",
     COUNT(*) FILTER(WHERE e.event_type='recovery_progress_escalation_exhausted')::int AS "cyclesExhausted",
     COUNT(*) FILTER(WHERE e.event_type='recovery_progress_owner_reassigned')::int AS "ownershipChanges"
    FROM identity.notification_oncall_worker_health_incident_events e
    JOIN identity.notification_oncall_recovery_progress_cycles c ON c.cycle_id=e.recovery_progress_cycle_id
    WHERE c.started_at>=:fromTs AND c.started_at<(CAST(:toTs AS date)+INTERVAL '1 day')
      AND e.actor_user_id IS NOT NULL
    GROUP BY e.actor_user_id ORDER BY COUNT(DISTINCT e.recovery_progress_cycle_id) DESC,e.actor_user_id LIMIT 100`,{replacements,type:QueryTypes.SELECT})
  ]);
  return res.json({data:{fromDate,toDate,summary:summary[0]??{},bySeverity,durations,operators,outcomeModel:'durable_recovery_progress_cycle',outcomeStates:['in_progress','recovered','verified','exhausted','reopened']}});
 }catch(error){return next(error)}
});

platformRouter.get('/platform/notifications/on-call-recovery-progress-cycle-integrity', requirePlatformPermission('platform.notifications.delivery.read'), async (req,res,next)=>{
 try {
  const [summary,recentRuns,recentEvents,operationsPolicy,operationsRuns,lastSuccessfulRun,operationsAudit,applyApprovals,repairOutcomes,repairReviews,followupQueue,discrepancyCases,discrepancyClosureEvents,verificationAttempts,verificationAttemptEvents]=await Promise.all([
   sequelize.query<any>(`SELECT COUNT(*) FILTER(WHERE action='detected')::int AS "detected",COUNT(*) FILTER(WHERE action='detected' AND before_snapshot IS NULL)::int AS "missingProjections",COUNT(*) FILTER(WHERE action='detected' AND before_snapshot IS NOT NULL)::int AS "driftedProjections",COUNT(*) FILTER(WHERE action='repaired')::int AS "repaired",COUNT(*) FILTER(WHERE action='orphan_projection')::int AS "orphanProjections",COUNT(*) FILTER(WHERE action='identity_collision')::int AS "identityCollisions",COUNT(DISTINCT run_id)::int AS "runs",MAX(created_at) AS "lastAuditAt" FROM identity.notification_oncall_recovery_progress_cycle_reconciliation_audit`,{type:QueryTypes.SELECT}),
   sequelize.query<any>(`SELECT run_id AS "runId",MIN(created_at) AS "startedAt",MAX(created_at) AS "lastAuditAt",COUNT(*) FILTER(WHERE action='detected')::int AS "detected",COUNT(*) FILTER(WHERE action='detected' AND before_snapshot IS NULL)::int AS "missingProjections",COUNT(*) FILTER(WHERE action='detected' AND before_snapshot IS NOT NULL)::int AS "driftedProjections",COUNT(*) FILTER(WHERE action='repaired')::int AS "repaired",COUNT(*) FILTER(WHERE action='orphan_projection')::int AS "orphanProjections",COUNT(*) FILTER(WHERE action='identity_collision')::int AS "identityCollisions" FROM identity.notification_oncall_recovery_progress_cycle_reconciliation_audit GROUP BY run_id ORDER BY MAX(created_at) DESC LIMIT 20`,{type:QueryTypes.SELECT}),
   sequelize.query<any>(`SELECT run_id AS "runId",cycle_id AS "cycleId",finding_id AS "findingId",action,mismatch,before_snapshot AS "beforeSnapshot",expected_snapshot AS "expectedSnapshot",created_at AS "createdAt" FROM identity.notification_oncall_recovery_progress_cycle_reconciliation_audit ORDER BY created_at DESC,id DESC LIMIT 100`,{type:QueryTypes.SELECT}),
   sequelize.query<any>(`SELECT enabled,interval_minutes AS "intervalMinutes",mode,apply_enabled AS "applyEnabled",stale_run_minutes AS "staleRunMinutes",warning_issue_threshold AS "warningIssueThreshold",critical_issue_threshold AS "criticalIssueThreshold",policy_version AS "policyVersion",require_two_person_approval AS "requireTwoPersonApproval",approval_ttl_minutes AS "approvalTtlMinutes",approved_apply_request_id AS "approvedApplyRequestId",manual_requested_at AS "manualRequestedAt",manual_requested_by AS "manualRequestedBy",updated_at AS "updatedAt" FROM identity.notification_oncall_cycle_reconciliation_policy WHERE singleton=true`,{type:QueryTypes.SELECT}),
   sequelize.query<any>(`SELECT run_id AS "runId",status,mode,trigger_source AS "triggerSource",started_at AS "startedAt",finished_at AS "finishedAt",duration_ms AS "durationMs",health_status AS "healthStatus",metrics,error_code AS "errorCode",error_class AS "errorClass" FROM identity.notification_oncall_cycle_reconciliation_runs ORDER BY started_at DESC LIMIT 20`,{type:QueryTypes.SELECT}),
   sequelize.query<any>(`SELECT run_id AS "runId",started_at AS "startedAt",finished_at AS "finishedAt",health_status AS "healthStatus",mode,metrics FROM identity.notification_oncall_cycle_reconciliation_runs WHERE status='succeeded' ORDER BY finished_at DESC LIMIT 1`,{type:QueryTypes.SELECT}),
   sequelize.query<any>(`SELECT id,run_id AS "runId",event_type AS "eventType",details,occurred_at AS "occurredAt" FROM identity.notification_oncall_cycle_reconciliation_operations_audit ORDER BY occurred_at DESC,id DESC LIMIT 100`,{type:QueryTypes.SELECT}),
   sequelize.query<any>(`SELECT a.request_id AS "requestId",a.dry_run_run_id AS "dryRunRunId",a.expected_repair_count AS "expectedRepairCount",a.requested_by AS "requestedBy",a.approved_by AS "approvedBy",a.policy_version AS "policyVersion",a.status,a.request_note AS "requestNote",a.approval_note AS "approvalNote",a.created_at AS "createdAt",a.expires_at AS "expiresAt",a.approved_at AS "approvedAt",a.consumed_at AS "consumedAt" FROM identity.notification_oncall_cycle_reconciliation_apply_approvals a ORDER BY a.created_at DESC LIMIT 50`,{type:QueryTypes.SELECT}),
   sequelize.query<any>(`SELECT o.apply_run_id AS "applyRunId",o.approval_request_id AS "approvalRequestId",o.verification_run_id AS "verificationRunId",o.outcome,o.approved_repair_count AS "approvedRepairCount",o.repaired_count AS "repairedCount",o.residual_missing_count AS "residualMissingCount",o.residual_drifted_count AS "residualDriftedCount",o.residual_orphan_count AS "residualOrphanCount",o.residual_identity_collision_count AS "residualIdentityCollisionCount",o.approved_findings_fingerprint AS "approvedFindingsFingerprint",o.post_verification_fingerprint AS "postVerificationFingerprint",o.apply_metrics AS "applyMetrics",o.verification_metrics AS "verificationMetrics",o.error_code AS "errorCode",o.verified_at AS "verifiedAt" FROM identity.notification_oncall_cycle_reconciliation_repair_outcomes o ORDER BY o.verified_at DESC LIMIT 50`,{type:QueryTypes.SELECT}),
   sequelize.query<any>(`SELECT id,apply_run_id AS "applyRunId",actor_user_id AS "actorUserId",action,note,created_at AS "createdAt" FROM identity.notification_oncall_cycle_reconciliation_repair_reviews ORDER BY created_at DESC,id DESC LIMIT 100`,{type:QueryTypes.SELECT}),
   sequelize.query<any>(`SELECT q.id,q.apply_run_id AS "applyRunId",q.review_id AS "reviewId",q.requested_by AS "requestedBy",q.status,q.queued_at AS "queuedAt",q.started_at AS "startedAt",q.completed_at AS "completedAt",q.scheduler_run_id AS "schedulerRunId",q.error_code AS "errorCode" FROM identity.notification_oncall_reconciliation_followup_queue q ORDER BY q.queued_at DESC LIMIT 100`,{type:QueryTypes.SELECT}),
   sequelize.query<any>(`SELECT c.id,c.apply_run_id AS "applyRunId",c.verification_run_id AS "verificationRunId",c.discrepancy_type AS "discrepancyType",c.detected_count AS "detectedCount",c.status,c.opened_at AS "openedAt",c.closed_at AS "closedAt",c.closed_by AS "closedBy",c.closure_note AS "closureNote" FROM identity.notification_oncall_reconciliation_discrepancy_cases c ORDER BY (c.status='open') DESC,c.opened_at DESC LIMIT 200`,{type:QueryTypes.SELECT}),
   sequelize.query<any>(`SELECT id,discrepancy_case_id AS "discrepancyCaseId",actor_user_id AS "actorUserId",action,note,created_at AS "createdAt" FROM identity.notification_oncall_reconciliation_discrepancy_closure_events ORDER BY created_at DESC,id DESC LIMIT 200`,{type:QueryTypes.SELECT}),
   sequelize.query<any>(`SELECT a.id,a.apply_run_id AS "applyRunId",a.approval_request_id AS "approvalRequestId",a.scheduler_run_id AS "schedulerRunId",a.verification_run_id AS "verificationRunId",a.attempt_number AS "attemptNumber",a.status,a.retry_requested_at AS "retryRequestedAt",a.approved_findings_fingerprint AS "approvedFindingsFingerprint",a.verification_findings_fingerprint AS "verificationFindingsFingerprint",a.evidence_sha256 AS "evidenceSha256",a.error_code AS "errorCode",a.started_at AS "startedAt",a.completed_at AS "completedAt" FROM identity.notification_oncall_reconciliation_verification_attempts a ORDER BY a.created_at DESC LIMIT 100`,{type:QueryTypes.SELECT}),
   sequelize.query<any>(`SELECT id,attempt_id AS "attemptId",apply_run_id AS "applyRunId",event_type AS "eventType",actor_user_id AS "actorUserId",details,created_at AS "createdAt" FROM identity.notification_oncall_reconciliation_verification_attempt_events ORDER BY created_at DESC,id DESC LIMIT 200`,{type:QueryTypes.SELECT})
  ]);
  return res.json({data:{currentUserId:req.auth!.userId,summary:summary[0]??{},recentRuns,recentEvents,operationsPolicy:operationsPolicy[0]??{},operationsRuns,lastSuccessfulRun:lastSuccessfulRun[0]??null,operationsAudit,applyApprovals,repairOutcomes,repairReviews,followupQueue,discrepancyCases,discrepancyClosureEvents,verificationAttempts,verificationAttemptEvents,repairMode:'apply requires two-person approval bound to an unchanged dry-run fingerprint plus policy and environment gates'}});
 }catch(error){return next(error)}
});


platformRouter.post('/platform/notifications/on-call-recovery-progress-cycle-integrity/repair-outcomes/:applyRunId/review', requireRecentMfa, requirePlatformPermission('platform.notifications.delivery.manage'), async (req,res,next)=>{
 if(!z.string().uuid().safeParse(req.params.applyRunId).success)return res.status(400).json({error:'INVALID_APPLY_RUN_ID'});
 const parsed=z.object({action:z.enum(['acknowledge','request_followup_dry_run','manual_repair_required']),note:z.string().trim().min(8).max(500)}).safeParse(req.body);
 if(!parsed.success)return res.status(400).json({error:'VALIDATION_ERROR',details:parsed.error.flatten()});
 try{
  const result=await sequelize.transaction(async transaction=>{
   const outcomes=await sequelize.query<any>(`SELECT apply_run_id AS "applyRunId",outcome FROM identity.notification_oncall_cycle_reconciliation_repair_outcomes WHERE apply_run_id=:runId FOR SHARE`,{replacements:{runId:req.params.applyRunId},type:QueryTypes.SELECT,transaction});
   const outcome=outcomes[0];if(!outcome)throw Object.assign(new Error('REPAIR_OUTCOME_NOT_FOUND'),{statusCode:404});
   if(outcome.outcome==='verified')throw Object.assign(new Error('VERIFIED_REPAIR_OUTCOME_NEEDS_NO_RECOVERY'),{statusCode:409});
   let followupQueued=false;
   if(parsed.data.action==='request_followup_dry_run'){
    const policy=await sequelize.query<any>(`SELECT enabled,manual_requested_at AS "manualRequestedAt" FROM identity.notification_oncall_cycle_reconciliation_policy WHERE singleton=true FOR UPDATE`,{type:QueryTypes.SELECT,transaction});
    if(!policy[0]?.enabled)throw Object.assign(new Error('RECONCILIATION_SCHEDULER_DISABLED'),{statusCode:409});
    if(policy[0].manualRequestedAt)throw Object.assign(new Error('RECONCILIATION_RUN_ALREADY_QUEUED'),{statusCode:409});
    const active=await sequelize.query<any>(`SELECT id FROM identity.notification_oncall_reconciliation_followup_queue WHERE apply_run_id=:runId AND status IN ('queued','processing') FOR UPDATE`,{replacements:{runId:req.params.applyRunId},type:QueryTypes.SELECT,transaction});
    if(active[0])throw Object.assign(new Error('FOLLOWUP_ALREADY_QUEUED'),{statusCode:409});
   }
   const rows=await sequelize.query<any>(`INSERT INTO identity.notification_oncall_cycle_reconciliation_repair_reviews(apply_run_id,actor_user_id,action,note) VALUES(:runId,:actor,:action,:note) RETURNING id,apply_run_id AS "applyRunId",actor_user_id AS "actorUserId",action,note,created_at AS "createdAt"`,{replacements:{runId:req.params.applyRunId,actor:req.auth!.userId,action:parsed.data.action,note:parsed.data.note},type:QueryTypes.SELECT,transaction});
   if(parsed.data.action==='request_followup_dry_run'){
    await sequelize.query(`INSERT INTO identity.notification_oncall_reconciliation_followup_queue(apply_run_id,review_id,requested_by) VALUES(:runId,:reviewId,:actor)`,{replacements:{runId:req.params.applyRunId,reviewId:rows[0].id,actor:req.auth!.userId},transaction});
    await sequelize.query(`UPDATE identity.notification_oncall_cycle_reconciliation_policy SET manual_requested_at=now(),manual_requested_by=:actor,updated_at=now() WHERE singleton=true`,{replacements:{actor:req.auth!.userId},transaction});
    followupQueued=true;
    await sequelize.query(`INSERT INTO identity.notification_oncall_cycle_reconciliation_operations_audit(run_id,event_type,details) VALUES(:runId,'followup_queued',:details::jsonb)`,{replacements:{runId:req.params.applyRunId,details:JSON.stringify({queueReviewId:rows[0].id,actorUserId:req.auth!.userId})},transaction});
   }
   await sequelize.query(`INSERT INTO identity.notification_oncall_cycle_reconciliation_operations_audit(run_id,event_type,details) VALUES(:runId,'repair_outcome_reviewed',:details::jsonb)`,{replacements:{runId:req.params.applyRunId,details:JSON.stringify({actorUserId:req.auth!.userId,action:parsed.data.action,note:parsed.data.note,followupQueued})},transaction});
   return {...rows[0],followupQueued};
  });
  await writeAuditEvent({actorUserId:req.auth!.userId,eventType:'platform.notification.oncall_cycle_reconciliation.repair_outcome_reviewed',entityType:'notification_oncall_cycle_reconciliation_repair_outcome',entityId:req.params.applyRunId,request:req,metadata:result});
  return res.status(201).json({data:result});
 }catch(error){return next(error)}
});

platformRouter.post('/platform/notifications/on-call-recovery-progress-cycle-integrity/verification-attempts/:attemptId/retry', requireRecentMfa, requirePlatformPermission('platform.notifications.delivery.manage'), async (req,res,next)=>{
 if(!z.string().uuid().safeParse(req.params.attemptId).success)return res.status(400).json({error:'INVALID_VERIFICATION_ATTEMPT_ID'});
 const parsed=z.object({note:z.string().trim().min(8).max(500)}).safeParse(req.body);
 if(!parsed.success)return res.status(400).json({error:'VALIDATION_ERROR',details:parsed.error.flatten()});
 try{
  const result=await sequelize.transaction(async transaction=>{
   const policy=await sequelize.query<any>(`SELECT enabled FROM identity.notification_oncall_cycle_reconciliation_policy WHERE singleton=true FOR UPDATE`,{type:QueryTypes.SELECT,transaction});
   const attempts=await sequelize.query<any>(`SELECT id,status FROM identity.notification_oncall_reconciliation_verification_attempts WHERE id=:attemptId FOR UPDATE`,{replacements:{attemptId:req.params.attemptId},type:QueryTypes.SELECT,transaction});
   if(!attempts[0])throw Object.assign(new Error('VERIFICATION_ATTEMPT_NOT_FOUND'),{statusCode:404});
   const active=await sequelize.query<any>(`SELECT id FROM identity.notification_oncall_reconciliation_verification_attempts WHERE apply_run_id=(SELECT apply_run_id FROM identity.notification_oncall_reconciliation_verification_attempts WHERE id=:attemptId) AND status='running'`,{replacements:{attemptId:req.params.attemptId},type:QueryTypes.SELECT,transaction});
   const decision=canRequestVerificationRetry({status:attempts[0].status,activeAttempt:Boolean(active[0]),schedulerEnabled:Boolean(policy[0]?.enabled)});
   if(!decision.allowed)throw Object.assign(new Error(decision.reason.toUpperCase()),{statusCode:409});
   const rows=await sequelize.query<any>(`UPDATE identity.notification_oncall_reconciliation_verification_attempts SET retry_requested_at=now(),retry_requested_by=:actor WHERE id=:attemptId AND status IN ('failed','interrupted') AND retry_requested_at IS NULL RETURNING id,apply_run_id AS "applyRunId",status,retry_requested_at AS "retryRequestedAt"`,{replacements:{attemptId:req.params.attemptId,actor:req.auth!.userId},type:QueryTypes.SELECT,transaction});
   if(!rows[0])throw Object.assign(new Error('VERIFICATION_RETRY_ALREADY_REQUESTED'),{statusCode:409});
   await sequelize.query(`INSERT INTO identity.notification_oncall_reconciliation_verification_attempt_events(attempt_id,apply_run_id,event_type,actor_user_id,details) VALUES(:attemptId,:applyRunId,'retry_requested',:actor,:details::jsonb)`,{replacements:{attemptId:req.params.attemptId,applyRunId:rows[0].applyRunId,actor:req.auth!.userId,details:JSON.stringify({note:parsed.data.note})},transaction});
   await sequelize.query(`INSERT INTO identity.notification_oncall_cycle_reconciliation_operations_audit(run_id,event_type,details) VALUES(:runId,'verification_retry_requested',:details::jsonb)`,{replacements:{runId:rows[0].applyRunId,details:JSON.stringify({attemptId:req.params.attemptId,actorUserId:req.auth!.userId,note:parsed.data.note})},transaction});
   return rows[0];
  });
  await writeAuditEvent({actorUserId:req.auth!.userId,eventType:'platform.notification.oncall_cycle_reconciliation.verification_retry_requested',entityType:'notification_oncall_reconciliation_verification_attempt',entityId:req.params.attemptId,request:req,metadata:result});
  return res.status(202).json({data:result});
 }catch(error){return next(error)}
});


// P148 manual repair governance: MFA + platform permission for every mutation.
const p148RepairBase='/platform/notifications/on-call-recovery-progress-cycle-integrity/manual-repairs';
// P154 provider readiness: configuration stores only an external secret reference.
// No network requests are made until a reviewed provider adapter is registered.
platformRouter.get(`${p148RepairBase}/evidence-provider`, requirePlatformPermission('platform.notifications.delivery.read'), async(req,res,next)=>{
 try{
  const [configs,health]=await Promise.all([
   sequelize.query<any>(`SELECT id,provider_code AS "providerCode",provider_type AS "providerType",endpoint,bucket_or_container AS "bucketOrContainer",region,enabled,configuration_status AS "configurationStatus",updated_at AS "updatedAt",note FROM identity.notification_oncall_manual_repair_evidence_provider_config ORDER BY updated_at DESC LIMIT 5`,{type:QueryTypes.SELECT}),
   sequelize.query<any>(`SELECT h.status,h.error_code AS "errorCode",h.provider_request_id AS "providerRequestId",h.checked_at AS "checkedAt"
    FROM identity.notification_oncall_manual_repair_evidence_provider_health_events h ORDER BY h.checked_at DESC,h.id DESC LIMIT 10`,{type:QueryTypes.SELECT})
  ]);
  return res.json({data:{configurations:configs,healthHistory:health,activeProvider:configs.find((x:any)=>x.enabled)??null,
    adapter:{registered:false,status:'not_configured',healthCheck:false,retrieval:false,deletion:false},
    contractTests:buildEvidenceProviderContractTestMatrix()}});
 }catch(error){return next(error)}
});
platformRouter.put(`${p148RepairBase}/evidence-provider`, requireRecentMfa, requirePlatformPermission('platform.notifications.delivery.manage'), async(req,res,next)=>{
 const parsed=z.object({providerCode:z.string(),providerType:z.enum(['s3_compatible','https_gateway','azure_blob','gcs']),endpoint:z.string(),credentialReference:z.string(),bucketOrContainer:z.string(),region:z.string().max(80).default(''),enabled:z.boolean().default(false),note:z.string().trim().min(8).max(500)}).safeParse(req.body);
 if(!parsed.success)return res.status(400).json({error:'VALIDATION_ERROR',details:parsed.error.flatten()});
 const validation=validateEvidenceProviderConfiguration(parsed.data);
 if(!validation.valid)return res.status(400).json({error:'INVALID_EVIDENCE_PROVIDER_CONFIGURATION',details:validation.errors});
 try{
  const result=await sequelize.transaction(async transaction=>{
   if(parsed.data.enabled)await sequelize.query(`UPDATE identity.notification_oncall_manual_repair_evidence_provider_config SET enabled=false,configuration_status='disabled',updated_at=now() WHERE enabled=true`,{transaction});
   const rows=await sequelize.query<any>(`INSERT INTO identity.notification_oncall_manual_repair_evidence_provider_config
    (provider_code,provider_type,endpoint,credential_reference,bucket_or_container,region,enabled,configuration_status,configured_by,updated_by,note)
    VALUES(:code,:type,:endpoint,:credentialReference,:bucket,:region,:enabled,:status,:actor,:actor,:note)
    ON CONFLICT(provider_code) DO UPDATE SET provider_type=EXCLUDED.provider_type,endpoint=EXCLUDED.endpoint,
     credential_reference=EXCLUDED.credential_reference,bucket_or_container=EXCLUDED.bucket_or_container,region=EXCLUDED.region,
     enabled=EXCLUDED.enabled,configuration_status=EXCLUDED.configuration_status,updated_by=EXCLUDED.updated_by,note=EXCLUDED.note,updated_at=now()
    RETURNING id,provider_code AS "providerCode",provider_type AS "providerType",endpoint,bucket_or_container AS "bucketOrContainer",
     region,enabled,configuration_status AS "configurationStatus",updated_at AS "updatedAt",note`,
    {replacements:{code:parsed.data.providerCode,type:parsed.data.providerType,endpoint:parsed.data.endpoint,credentialReference:parsed.data.credentialReference,bucket:parsed.data.bucketOrContainer,region:parsed.data.region,enabled:parsed.data.enabled,status:parsed.data.enabled?'valid':'draft',actor:req.auth!.userId,note:parsed.data.note},type:QueryTypes.SELECT,transaction});
   return rows[0];
  });
  await writeAuditEvent({actorUserId:req.auth!.userId,eventType:'platform.notification.manual_repair_evidence.provider_configuration_updated',entityType:'manual_repair_evidence_provider_config',entityId:String(result.id),request:req,metadata:{providerCode:result.providerCode,providerType:result.providerType,enabled:result.enabled}});
  return res.status(201).json({data:{...result,adapterRegistered:false,secretMaterialStored:false}});
 }catch(error){return next(error)}
});
platformRouter.post(`${p148RepairBase}/evidence-provider/health-check`, requireRecentMfa, requirePlatformPermission('platform.notifications.delivery.manage'), async(req,res,next)=>{
 try{
  const configs=await sequelize.query<any>(`SELECT id,provider_code AS "providerCode",enabled,configuration_status AS "configurationStatus"
   FROM identity.notification_oncall_manual_repair_evidence_provider_config WHERE enabled=true ORDER BY updated_at DESC LIMIT 1`,{type:QueryTypes.SELECT});
  const config=configs[0];
  if(!config)return res.status(409).json({error:'EVIDENCE_PROVIDER_NOT_CONFIGURED'});
  const health=await runEvidenceProviderHealthCheck(null);
  const inserted=await sequelize.query<any>(`INSERT INTO identity.notification_oncall_manual_repair_evidence_provider_health_events
   (provider_config_id,status,error_code,provider_request_id,checked_by,details)
   VALUES(:id,:status,:errorCode,:requestId,:actor,:details::jsonb)
   RETURNING id,status,error_code AS "errorCode",provider_request_id AS "providerRequestId",checked_at AS "checkedAt"`,
   {replacements:{id:config.id,status:health.status,errorCode:health.errorCode,requestId:health.requestId,actor:req.auth!.userId,details:JSON.stringify({adapterRegistered:false,networkRequestMade:false})},type:QueryTypes.SELECT});
  await writeAuditEvent({actorUserId:req.auth!.userId,eventType:'platform.notification.manual_repair_evidence.provider_health_check',entityType:'manual_repair_evidence_provider_config',entityId:String(config.id),request:req,metadata:{status:health.status,networkRequestMade:false}});
  return res.status(202).json({data:{...inserted[0],adapterRegistered:false,networkRequestMade:false}});
 }catch(error){return next(error)}
});

platformRouter.get(p148RepairBase, requirePlatformPermission('platform.notifications.delivery.read'), async(req,res,next)=>{
 try{
  const rows=await sequelize.query<any>(`SELECT t.id,t.discrepancy_case_id AS "discrepancyCaseId",t.status,t.priority,t.summary,t.remediation_plan AS "remediationPlan",t.assigned_to AS "assignedTo",t.due_at AS "dueAt",t.created_at AS "createdAt",t.updated_at AS "updatedAt",t.verified_by AS "verifiedBy",(t.status IN ('queued','assigned','in_progress','pending_verification') AND t.due_at<now()) AS overdue,c.apply_run_id AS "applyRunId",c.discrepancy_type AS "discrepancyType",c.detected_count AS "detectedCount" FROM identity.notification_oncall_manual_repair_tasks t JOIN identity.notification_oncall_reconciliation_discrepancy_cases c ON c.id=t.discrepancy_case_id ORDER BY CASE t.priority WHEN 'critical' THEN 0 WHEN 'high' THEN 1 WHEN 'normal' THEN 2 ELSE 3 END,t.due_at,t.created_at DESC LIMIT 250`,{type:QueryTypes.SELECT});
  const [summary]=await sequelize.query<any>(`SELECT COUNT(*)::int AS total,COUNT(*) FILTER(WHERE status='queued')::int AS queued,COUNT(*) FILTER(WHERE status='assigned')::int AS assigned,COUNT(*) FILTER(WHERE status='in_progress')::int AS "inProgress",COUNT(*) FILTER(WHERE status='pending_verification')::int AS "pendingVerification",COUNT(*) FILTER(WHERE status='verified')::int AS verified,COUNT(*) FILTER(WHERE status IN ('queued','assigned','in_progress','pending_verification') AND due_at<now())::int AS overdue FROM identity.notification_oncall_manual_repair_tasks`,{type:QueryTypes.SELECT});
  const taskIds=rows.map((task:any)=>task.id);
  const [evidence,events,slaEscalations,slaNotifications,slaAcknowledgements,evidenceLifecycleEvents]=taskIds.length?await Promise.all([
   sequelize.query<any>(`SELECT id,task_id AS "taskId",added_by AS "addedBy",evidence_type AS "evidenceType",title,description,reference_uri AS "referenceUri",content_sha256 AS "contentSha256",object_key AS "objectKey",content_type AS "contentType",size_bytes AS "sizeBytes",storage_verified_at AS "storageVerifiedAt",created_at AS "createdAt" FROM identity.notification_oncall_manual_repair_evidence WHERE task_id IN (:taskIds) ORDER BY created_at DESC LIMIT 500`,{replacements:{taskIds},type:QueryTypes.SELECT}),
   sequelize.query<any>(`SELECT id,task_id AS "taskId",actor_user_id AS "actorUserId",event_type AS "eventType",from_status AS "fromStatus",to_status AS "toStatus",note,details,created_at AS "createdAt" FROM identity.notification_oncall_manual_repair_events WHERE task_id IN (:taskIds) ORDER BY created_at DESC,id DESC LIMIT 1000`,{replacements:{taskIds},type:QueryTypes.SELECT}),
   sequelize.query<any>(`SELECT e.id,e.task_id AS "taskId",e.due_at_snapshot AS "dueAtSnapshot",e.escalation_type AS "escalationType",e.priority_snapshot AS "prioritySnapshot",e.assigned_to AS "assignedAtDetection",t.assigned_to AS "currentOwner",u.display_name AS "currentOwnerName",e.detected_at AS "detectedAt" FROM identity.notification_oncall_manual_repair_sla_escalations e JOIN identity.notification_oncall_manual_repair_tasks t ON t.id=e.task_id LEFT JOIN identity.users u ON u.id=t.assigned_to WHERE e.task_id IN (:taskIds) ORDER BY e.detected_at DESC,e.id DESC LIMIT 500`,{replacements:{taskIds},type:QueryTypes.SELECT}),
   sequelize.query<any>(`SELECT d.id AS "dispatchId",e.id AS "escalationId",e.task_id AS "taskId",d.recipient_user_id AS "recipientUserId",d.channel,d.dispatch_status AS "dispatchStatus",d.no_recipient_reason AS "noRecipientReason",d.created_at AS "queuedAt",o.id AS "outboxId",o.status AS "outboxStatus",o.attempts,o.max_attempts AS "maxAttempts",o.operator_requeue_count AS "operatorRequeueCount",o.last_error_code AS "lastErrorCode",o.delivery_failure_class AS "deliveryFailureClass",o.provider_delivery_status AS "providerDeliveryStatus",o.provider_message_id AS "providerMessageId",o.sent_at AS "sentAt",o.provider_status_at AS "providerStatusAt",COALESCE(json_agg(json_build_object('attemptNumber',a.attempt_number,'eventType',a.event_type,'errorCode',a.error_code,'occurredAt',a.occurred_at) ORDER BY a.occurred_at DESC) FILTER(WHERE a.id IS NOT NULL),'[]'::json) AS attemptsHistory FROM identity.notification_oncall_manual_repair_sla_dispatches d JOIN identity.notification_oncall_manual_repair_sla_escalations e ON e.id=d.escalation_id LEFT JOIN identity.notification_outbox o ON o.id=d.outbox_id LEFT JOIN identity.notification_delivery_attempts a ON a.outbox_id=o.id WHERE e.task_id IN (:taskIds) GROUP BY d.id,e.id,o.id ORDER BY d.created_at DESC LIMIT 500`,{replacements:{taskIds},type:QueryTypes.SELECT}),
   sequelize.query<any>(`SELECT a.id,a.escalation_id AS "escalationId",e.task_id AS "taskId",a.actor_user_id AS "acknowledgedBy",a.event_type AS "eventType",a.note,a.created_at AS "acknowledgedAt",t.assigned_to AS "currentOwner",u.display_name AS "currentOwnerName" FROM identity.notification_oncall_manual_repair_sla_ack_events a JOIN identity.notification_oncall_manual_repair_sla_escalations e ON e.id=a.escalation_id JOIN identity.notification_oncall_manual_repair_tasks t ON t.id=e.task_id LEFT JOIN identity.users u ON u.id=t.assigned_to WHERE e.task_id IN (:taskIds) ORDER BY a.created_at DESC,a.id DESC LIMIT 500`,{replacements:{taskIds},type:QueryTypes.SELECT}),
   sequelize.query<any>(`SELECT id,evidence_id AS "evidenceId",task_id AS "taskId",actor_user_id AS "actorUserId",event_type AS "eventType",retention_until AS "retentionUntil",legal_hold AS "legalHold",outcome,note,details,created_at AS "createdAt" FROM identity.notification_oncall_manual_repair_evidence_lifecycle_events WHERE task_id IN (:taskIds) ORDER BY created_at DESC,id DESC LIMIT 500`,{replacements:{taskIds},type:QueryTypes.SELECT})
  ]):[[],[],[],[],[],[]];
  return res.json({data:{tasks:rows,summary:summary??{},evidence,events,slaEscalations,slaNotifications,slaAcknowledgements,evidenceLifecycleEvents}});
 }catch(error){return next(error)}
});
platformRouter.post(`${p148RepairBase}/sla-escalations/run`, requireRecentMfa, requirePlatformPermission('platform.notifications.delivery.manage'), async(req,res,next)=>{
 try{
  const rows=await sequelize.query<any>(`SELECT * FROM identity.run_oncall_manual_repair_sla_escalations()`,{type:QueryTypes.SELECT});
  const dispatches=await sequelize.query<any>(`SELECT * FROM identity.run_oncall_manual_repair_sla_notification_dispatch()`,{type:QueryTypes.SELECT});
  await writeAuditEvent({actorUserId:req.auth!.userId,eventType:'platform.notification.oncall_cycle_reconciliation.manual_repair_sla_escalations_run',entityType:'notification_oncall_manual_repair_sla_escalation',request:req,metadata:{detected:rows.length,dispatchesQueued:dispatches.filter((x:any)=>x.dispatch_status==='queued').length,noRecipient:dispatches.filter((x:any)=>x.dispatch_status==='no_recipient').length}});
  return res.json({data:{detected:rows.length,escalations:rows,dispatches,delivery:'outbox-queued-provider-delivery-pending'}});
 }catch(error){return next(error)}
});
platformRouter.post(`${p148RepairBase}/sla-escalations/:escalationId/acknowledge`, requireRecentMfa, requirePlatformPermission('platform.notifications.delivery.manage'), async(req,res,next)=>{
 const escalationId=Number(req.params.escalationId);
 if(!Number.isSafeInteger(escalationId)||escalationId<=0)return res.status(400).json({error:'INVALID_SLA_ESCALATION_ID'});
 const parsed=z.object({note:z.string().trim().min(8).max(500)}).safeParse(req.body);
 if(!parsed.success)return res.status(400).json({error:'VALIDATION_ERROR',details:parsed.error.flatten()});
 try{
  const result=await sequelize.transaction(async transaction=>{
   const rows=await sequelize.query<any>(`SELECT e.id,e.task_id,t.status,t.assigned_to AS "assignedTo",u.status AS "userStatus"
    FROM identity.notification_oncall_manual_repair_sla_escalations e
    JOIN identity.notification_oncall_manual_repair_tasks t ON t.id=e.task_id
    LEFT JOIN identity.users u ON u.id=t.assigned_to
    WHERE e.id=:id FOR UPDATE OF t`,{replacements:{id:escalationId},type:QueryTypes.SELECT,transaction});
   const row=rows[0];if(!row)throw Object.assign(new Error('MANUAL_REPAIR_SLA_ESCALATION_NOT_FOUND'),{statusCode:404});
   if(!['queued','assigned','in_progress','pending_verification'].includes(row.status))throw Object.assign(new Error('MANUAL_REPAIR_TASK_NO_LONGER_ACTIVE'),{statusCode:409});
   if(row.assignedTo!==req.auth!.userId||row.userStatus!=='active')throw Object.assign(new Error('CURRENT_ACTIVE_ASSIGNEE_REQUIRED_TO_ACKNOWLEDGE'),{statusCode:403});
   const inserted=await sequelize.query<any>(`INSERT INTO identity.notification_oncall_manual_repair_sla_ack_events(escalation_id,actor_user_id,note)
    VALUES(:id,:actor,:note) ON CONFLICT(escalation_id) DO NOTHING
    RETURNING id,escalation_id AS "escalationId",actor_user_id AS "acknowledgedBy",event_type AS "eventType",note,created_at AS "acknowledgedAt"`,
    {replacements:{id:escalationId,actor:req.auth!.userId,note:parsed.data.note},type:QueryTypes.SELECT,transaction});
   if(!inserted.length)throw Object.assign(new Error('SLA_ESCALATION_ALREADY_ACKNOWLEDGED'),{statusCode:409});
   return inserted[0];
  });
  await writeAuditEvent({actorUserId:req.auth!.userId,eventType:'platform.notification.oncall_cycle_reconciliation.manual_repair_sla_acknowledged',entityType:'notification_oncall_manual_repair_sla_escalation',entityId:null,request:req,metadata:result});
  return res.status(201).json({data:result});
 }catch(error){return next(error)}
});
platformRouter.post(`${p148RepairBase}/sla-notifications/:outboxId/recover`, requireRecentMfa, requirePlatformPermission('platform.notifications.delivery.recover'), async(req,res,next)=>{
 if(!z.string().uuid().safeParse(req.params.outboxId).success)return res.status(400).json({error:'INVALID_NOTIFICATION_ID'});
 const parsed=z.object({reason:z.string().trim().min(8).max(500)}).safeParse(req.body);
 if(!parsed.success)return res.status(400).json({error:'VALIDATION_ERROR',details:parsed.error.flatten()});
 try{
  const result=await sequelize.transaction(async transaction=>{
   const rows=await sequelize.query<any>(`SELECT o.id,o.status,o.attempts,o.max_attempts,o.operator_requeue_count,o.provider_delivery_status,o.delivery_failure_class
    FROM identity.notification_outbox o JOIN identity.notification_oncall_manual_repair_sla_dispatches d ON d.outbox_id=o.id
    WHERE o.id=:id AND o.tenant_id IS NULL FOR UPDATE OF o`,{replacements:{id:req.params.outboxId},type:QueryTypes.SELECT,transaction});
   const row=rows[0];
   if(!row)throw Object.assign(new Error('MANUAL_REPAIR_SLA_NOTIFICATION_NOT_FOUND'),{statusCode:404});
   if(row.status!=='dead_letter')throw Object.assign(new Error('NOTIFICATION_NOT_DEAD_LETTER'),{statusCode:409});
   if(row.provider_delivery_status!=='pending'||row.delivery_failure_class==='permanent')throw Object.assign(new Error('NOTIFICATION_PROVIDER_OUTCOME_NOT_RETRYABLE'),{statusCode:409});
   if(Number(row.operator_requeue_count)>=3)throw Object.assign(new Error('NOTIFICATION_RECOVERY_LIMIT_REACHED'),{statusCode:409});
   const nextMax=Math.min(20,Math.max(Number(row.max_attempts),Number(row.attempts))+3);
   if(nextMax<=Number(row.attempts))throw Object.assign(new Error('NOTIFICATION_ATTEMPT_LIMIT_REACHED'),{statusCode:409});
   const updated=await sequelize.query<any>(`UPDATE identity.notification_outbox SET status='pending',max_attempts=:nextMax,
    available_at=now(),lease_expires_at=NULL,last_error_code=NULL,operator_requeue_count=operator_requeue_count+1,updated_at=now()
    WHERE id=:id AND tenant_id IS NULL AND status='dead_letter'
    RETURNING id,status,attempts,max_attempts,operator_requeue_count`,{replacements:{id:req.params.outboxId,nextMax},type:QueryTypes.SELECT,transaction});
   await sequelize.query(`INSERT INTO identity.notification_delivery_recovery_events(outbox_id,tenant_id,actor_user_id,recovery_number,reason,previous_attempts,previous_max_attempts,new_max_attempts)
    VALUES(:id,NULL,:actor,:recovery,:reason,:attempts,:previousMax,:nextMax)`,{replacements:{id:req.params.outboxId,actor:req.auth!.userId,recovery:Number(row.operator_requeue_count)+1,reason:parsed.data.reason,attempts:Number(row.attempts),previousMax:Number(row.max_attempts),nextMax},transaction});
   return updated[0];
  });
  await writeAuditEvent({actorUserId:req.auth!.userId,eventType:'platform.notification.oncall_cycle_reconciliation.manual_repair_sla_notification_recovered',entityType:'notification_outbox',entityId:req.params.outboxId,request:req,metadata:{reason:parsed.data.reason,operatorRequeueCount:result.operator_requeue_count}});
  return res.json({data:result});
 }catch(error){return next(error)}
});
platformRouter.post(p148RepairBase, requireRecentMfa, requirePlatformPermission('platform.notifications.delivery.manage'), async(req,res,next)=>{
 const parsed=z.object({discrepancyCaseId:z.string().uuid(),summary:z.string().trim().min(8).max(500),remediationPlan:z.string().trim().min(8).max(4000),priority:z.enum(['low','normal','high','critical']).default('normal'),dueAt:z.string().datetime()}).safeParse(req.body);
 if(!parsed.success)return res.status(400).json({error:'VALIDATION_ERROR',details:parsed.error.flatten()});
 try{
  const result=await sequelize.transaction(async transaction=>{
   const cases=await sequelize.query<any>(`SELECT id,apply_run_id AS "applyRunId",status FROM identity.notification_oncall_reconciliation_discrepancy_cases WHERE id=:id FOR UPDATE`,{replacements:{id:parsed.data.discrepancyCaseId},type:QueryTypes.SELECT,transaction});
   if(!cases[0]||cases[0].status!=='open')throw Object.assign(new Error('DISCREPANCY_CASE_NOT_OPEN'),{statusCode:409});
   const rows=await sequelize.query<any>(`INSERT INTO identity.notification_oncall_manual_repair_tasks(discrepancy_case_id,summary,remediation_plan,priority,due_at,created_by) VALUES(:caseId,:summary,:plan,:priority,:dueAt,:actor) RETURNING *`,{replacements:{caseId:parsed.data.discrepancyCaseId,summary:parsed.data.summary,plan:parsed.data.remediationPlan,priority:parsed.data.priority,dueAt:parsed.data.dueAt,actor:req.auth!.userId},type:QueryTypes.SELECT,transaction});
   await sequelize.query(`INSERT INTO identity.notification_oncall_manual_repair_events(task_id,actor_user_id,event_type,to_status,details) VALUES(:id,:actor,'created','queued',:details::jsonb)`,{replacements:{id:rows[0].id,actor:req.auth!.userId,details:JSON.stringify({discrepancyCaseId:parsed.data.discrepancyCaseId})},transaction});
   await sequelize.query(`INSERT INTO identity.notification_oncall_cycle_reconciliation_operations_audit(run_id,event_type,details) VALUES(:runId,'manual_repair_created',:details::jsonb)`,{replacements:{runId:cases[0].applyRunId,details:JSON.stringify({taskId:rows[0].id,actorUserId:req.auth!.userId})},transaction});
   return rows[0];
  });
  await writeAuditEvent({actorUserId:req.auth!.userId,eventType:'platform.notification.oncall_cycle_reconciliation.manual_repair_created',entityType:'notification_oncall_manual_repair_task',entityId:result.id,request:req,metadata:{discrepancyCaseId:parsed.data.discrepancyCaseId}});
  return res.status(201).json({data:result});
 }catch(error){return next(error)}
});
platformRouter.put(`${p148RepairBase}/:taskId/assignment`, requireRecentMfa, requirePlatformPermission('platform.notifications.delivery.manage'), async(req,res,next)=>{
 if(!z.string().uuid().safeParse(req.params.taskId).success)return res.status(400).json({error:'INVALID_MANUAL_REPAIR_ID'});
 const parsed=z.object({assigneeId:z.string().uuid(),note:z.string().trim().min(8).max(500)}).safeParse(req.body);
 if(!parsed.success)return res.status(400).json({error:'VALIDATION_ERROR',details:parsed.error.flatten()});
 try{
  const result=await sequelize.transaction(async transaction=>{
   const tasks=await sequelize.query<any>(`SELECT id,status,assigned_to AS "assignedTo",discrepancy_case_id AS "caseId" FROM identity.notification_oncall_manual_repair_tasks WHERE id=:id FOR UPDATE`,{replacements:{id:req.params.taskId},type:QueryTypes.SELECT,transaction});
   if(!tasks[0]||!['queued','assigned','rejected'].includes(tasks[0].status))throw Object.assign(new Error('MANUAL_REPAIR_NOT_ASSIGNABLE'),{statusCode:409});
   const eligible=await sequelize.query<any>(`SELECT u.id FROM identity.users u
     WHERE u.id=:assignee AND u.status='active'
       AND EXISTS (SELECT 1 FROM platform.platform_roles pr JOIN identity.role_permissions rp ON rp.role_id=pr.role_id
         JOIN identity.permissions p ON p.id=rp.permission_id
         WHERE pr.user_id=u.id AND p.code='platform.notifications.delivery.manage')
     FOR SHARE OF u`,{replacements:{assignee:parsed.data.assigneeId},type:QueryTypes.SELECT,transaction});
   if(!eligible.length)throw Object.assign(new Error('MANUAL_REPAIR_ASSIGNEE_NOT_ACTIVE_OR_AUTHORIZED'),{statusCode:422});
   const rows=await sequelize.query<any>(`UPDATE identity.notification_oncall_manual_repair_tasks SET status='assigned',assigned_to=:assignee,assigned_by=:actor,assigned_at=now(),updated_at=now() WHERE id=:id RETURNING id,status,assigned_to AS "assignedTo",assigned_by AS "assignedBy",assigned_at AS "assignedAt",due_at AS "dueAt"`,{replacements:{id:req.params.taskId,assignee:parsed.data.assigneeId,actor:req.auth!.userId},type:QueryTypes.SELECT,transaction});
   await sequelize.query(`INSERT INTO identity.notification_oncall_manual_repair_events(task_id,actor_user_id,event_type,from_status,to_status,note,details) VALUES(:id,:actor,:event,:from,'assigned',:note,:details::jsonb)`,{replacements:{id:req.params.taskId,actor:req.auth!.userId,event:tasks[0].assignedTo?'reassigned':'assigned',from:tasks[0].status,note:parsed.data.note,details:JSON.stringify({assigneeId:parsed.data.assigneeId})},transaction});
   return rows[0];
  });
  await writeAuditEvent({actorUserId:req.auth!.userId,eventType:'platform.notification.oncall_cycle_reconciliation.manual_repair_assigned',entityType:'notification_oncall_manual_repair_task',entityId:req.params.taskId,request:req,metadata:result});
  return res.json({data:result});
 }catch(error){return next(error)}
});
platformRouter.post(`${p148RepairBase}/:taskId/transition`, requireRecentMfa, requirePlatformPermission('platform.notifications.delivery.manage'), async(req,res,next)=>{
 if(!z.string().uuid().safeParse(req.params.taskId).success)return res.status(400).json({error:'INVALID_MANUAL_REPAIR_ID'});
 const parsed=z.object({to:z.enum(['in_progress','pending_verification','verified','rejected','cancelled']),note:z.string().trim().min(8).max(500)}).safeParse(req.body);
 if(!parsed.success)return res.status(400).json({error:'VALIDATION_ERROR',details:parsed.error.flatten()});
 try{
  const result=await sequelize.transaction(async transaction=>{
   const rows=await sequelize.query<any>(`SELECT id,status,assigned_to AS "assignedTo",discrepancy_case_id AS "caseId" FROM identity.notification_oncall_manual_repair_tasks WHERE id=:id FOR UPDATE`,{replacements:{id:req.params.taskId},type:QueryTypes.SELECT,transaction});
   const task=rows[0];if(!task)throw Object.assign(new Error('MANUAL_REPAIR_NOT_FOUND'),{statusCode:404});
   if(parsed.data.to==='in_progress'&&task.assignedTo!==req.auth!.userId)throw Object.assign(new Error('ASSIGNEE_REQUIRED'),{statusCode:403});
   if(['verified','rejected'].includes(parsed.data.to)&&task.assignedTo===req.auth!.userId)throw Object.assign(new Error('INDEPENDENT_REVIEWER_REQUIRED'),{statusCode:403});
   if(parsed.data.to==='pending_verification'){
    const evidence=await sequelize.query<any>(`SELECT id FROM identity.notification_oncall_manual_repair_evidence WHERE task_id=:id LIMIT 1`,{replacements:{id:req.params.taskId},type:QueryTypes.SELECT,transaction});
    if(!evidence.length)throw Object.assign(new Error('REPAIR_EVIDENCE_REQUIRED'),{statusCode:409});
   }
   const allowed=({queued:[],assigned:['in_progress','cancelled'],in_progress:['pending_verification','cancelled'],pending_verification:['in_progress','verified','rejected'],rejected:['cancelled'],verified:[],cancelled:[]})[task.status]??[];
   if(!allowed.includes(parsed.data.to))throw Object.assign(new Error('INVALID_MANUAL_REPAIR_TRANSITION'),{statusCode:409});
   const updates=parsed.data.to==='verified'?`,verified_at=now(),verified_by=:actor`:parsed.data.to==='rejected' ? `,rejected_at=now(),rejected_by=:actor` : parsed.data.to==='in_progress'?`,started_at=COALESCE(started_at,now())`:'';
   const updated=await sequelize.query<any>(`UPDATE identity.notification_oncall_manual_repair_tasks SET status=:to,review_note=:note,updated_at=now()${updates} WHERE id=:id RETURNING id,status,assigned_to AS "assignedTo",verified_by AS "verifiedBy",verified_at AS "verifiedAt",due_at AS "dueAt"`,{replacements:{id:req.params.taskId,to:parsed.data.to,note:parsed.data.note,actor:req.auth!.userId},type:QueryTypes.SELECT,transaction});
   await sequelize.query(`INSERT INTO identity.notification_oncall_manual_repair_events(task_id,actor_user_id,event_type,from_status,to_status,note) VALUES(:id,:actor,:event,:from,:to,:note)`,{replacements:{id:req.params.taskId,actor:req.auth!.userId,event:parsed.data.to,from:task.status,to:parsed.data.to,note:parsed.data.note},transaction});
   return updated[0];
  });
  await writeAuditEvent({actorUserId:req.auth!.userId,eventType:'platform.notification.oncall_cycle_reconciliation.manual_repair_transitioned',entityType:'notification_oncall_manual_repair_task',entityId:req.params.taskId,request:req,metadata:result});
  return res.json({data:result});
 }catch(error){return next(error)}
});
platformRouter.post(`${p148RepairBase}/:taskId/evidence`, requireRecentMfa, requirePlatformPermission('platform.notifications.delivery.manage'), async(req,res,next)=>{
 if(!z.string().uuid().safeParse(req.params.taskId).success)return res.status(400).json({error:'INVALID_MANUAL_REPAIR_ID'});
 const parsed=z.object({evidenceType:z.enum(['note','log_reference','file_reference','change_reference','verification_reference']),title:z.string().trim().min(3).max(200),description:z.string().trim().min(8).max(2000),referenceUri:z.string().max(2048).optional(),contentSha256:z.string().regex(/^[a-f0-9]{64}$/).optional(),fileName:z.string().max(160).optional(),contentType:z.enum(['application/pdf','image/jpeg','image/png']).optional(),contentBase64:z.string().max(900000).optional()}).safeParse(req.body);
 if(!parsed.success)return res.status(400).json({error:'VALIDATION_ERROR',details:parsed.error.flatten()});
 try{
  const exists=await sequelize.query<any>(`SELECT id,status FROM identity.notification_oncall_manual_repair_tasks WHERE id=:id`,{replacements:{id:req.params.taskId},type:QueryTypes.SELECT});
  if(!exists.length)throw Object.assign(new Error('MANUAL_REPAIR_NOT_FOUND'),{statusCode:404});
  if(['verified','cancelled'].includes(exists[0].status))throw Object.assign(new Error('TERMINAL_MANUAL_REPAIR_CANNOT_ACCEPT_EVIDENCE'),{statusCode:409});
  let stored:any=null;
  if(parsed.data.contentBase64!==undefined){
   if(!parsed.data.fileName||!parsed.data.contentType)throw Object.assign(new Error('MANUAL_REPAIR_EVIDENCE_FILE_METADATA_REQUIRED'),{statusCode:400});
   stored=await storeManualRepairEvidence(req.params.taskId,{fileName:parsed.data.fileName,contentType:parsed.data.contentType,contentBase64:parsed.data.contentBase64});
  }else if(parsed.data.evidenceType==='file_reference'&&!parsed.data.referenceUri){
   throw Object.assign(new Error('MANUAL_REPAIR_FILE_UPLOAD_OR_REFERENCE_REQUIRED'),{statusCode:400});
  }
  const result=await sequelize.transaction(async transaction=>{
   const tasks=await sequelize.query<any>(`SELECT id,status FROM identity.notification_oncall_manual_repair_tasks WHERE id=:id FOR UPDATE`,{replacements:{id:req.params.taskId},type:QueryTypes.SELECT,transaction});
   if(!tasks[0])throw Object.assign(new Error('MANUAL_REPAIR_NOT_FOUND'),{statusCode:404});
   if(['verified','cancelled'].includes(tasks[0].status))throw Object.assign(new Error('TERMINAL_MANUAL_REPAIR_CANNOT_ACCEPT_EVIDENCE'),{statusCode:409});
   const rows=await sequelize.query<any>(`INSERT INTO identity.notification_oncall_manual_repair_evidence(task_id,added_by,evidence_type,title,description,reference_uri,content_sha256,object_key,content_type,size_bytes,storage_verified_at) VALUES(:id,:actor,:type,:title,:description,:uri,:digest,:objectKey,:contentType,:sizeBytes,CASE WHEN :objectKey IS NULL THEN NULL ELSE now() END) RETURNING id,task_id AS "taskId",evidence_type AS "evidenceType",title,description,reference_uri AS "referenceUri",content_sha256 AS "contentSha256",object_key AS "objectKey",content_type AS "contentType",size_bytes AS "sizeBytes",storage_verified_at AS "storageVerifiedAt",created_at AS "createdAt"`,{replacements:{id:req.params.taskId,actor:req.auth!.userId,type:parsed.data.evidenceType,title:parsed.data.title,description:parsed.data.description,uri:stored?.objectKey??parsed.data.referenceUri??null,digest:stored?.sha256??parsed.data.contentSha256??null,objectKey:stored?.objectKey??null,contentType:stored?.contentType??null,sizeBytes:stored?.sizeBytes??null},type:QueryTypes.SELECT,transaction});
   await sequelize.query(`INSERT INTO identity.notification_oncall_manual_repair_events(task_id,actor_user_id,event_type,details) VALUES(:id,:actor,'evidence_added',:details::jsonb)`,{replacements:{id:req.params.taskId,actor:req.auth!.userId,details:JSON.stringify({evidenceId:rows[0].id,evidenceType:parsed.data.evidenceType,serverComputedSha256:Boolean(stored)})},transaction});
   return rows[0];
  });
  await writeAuditEvent({actorUserId:req.auth!.userId,eventType:'platform.notification.oncall_cycle_reconciliation.manual_repair_evidence_added',entityType:'notification_oncall_manual_repair_task',entityId:req.params.taskId,request:req,metadata:{evidenceId:result.id,serverStored:Boolean(stored)}});
  return res.status(201).json({data:result});
 }catch(error){return next(error)}
});


// P153 evidence lifecycle operations. Provider retrieval/deletion remain unconfigured until
// an approved storage adapter is registered; API responses never imply object access.
platformRouter.get(`${p148RepairBase}/evidence-lifecycle`, requirePlatformPermission('platform.notifications.delivery.read'), async(req,res,next)=>{
 try{
  const rows=await sequelize.query<any>(`SELECT e.id AS "evidenceId",e.task_id AS "taskId",t.summary AS "taskSummary",
    e.title,e.object_key AS "objectKey",e.content_type AS "contentType",e.size_bytes AS "sizeBytes",
    e.content_sha256 AS "contentSha256",e.storage_verified_at AS "storageVerifiedAt",
    life.retention_until AS "retentionUntil",(life.hold_event='legal_hold_applied') AS "legalHold",
    vr.status AS "latestVerificationStatus",vr.checked_at AS "lastVerifiedAt",
    dr.id AS "deletionRequestId",dr.status AS "deletionStatus",dr.created_at AS "deletionRequestedAt"
   FROM identity.notification_oncall_manual_repair_evidence e
   JOIN identity.notification_oncall_manual_repair_tasks t ON t.id=e.task_id
   LEFT JOIN LATERAL (
    SELECT
      (SELECT event_type FROM identity.notification_oncall_manual_repair_evidence_lifecycle_events
        WHERE evidence_id=e.id AND event_type IN ('legal_hold_applied','legal_hold_released') ORDER BY created_at DESC,id DESC LIMIT 1) AS hold_event,
      (SELECT retention_until FROM identity.notification_oncall_manual_repair_evidence_lifecycle_events
        WHERE evidence_id=e.id AND retention_until IS NOT NULL ORDER BY created_at DESC,id DESC LIMIT 1) AS retention_until
   ) life ON true
   LEFT JOIN LATERAL (SELECT status,checked_at FROM identity.notification_oncall_manual_repair_evidence_verification_runs
    WHERE evidence_id=e.id ORDER BY checked_at DESC,id DESC LIMIT 1) vr ON true
   LEFT JOIN LATERAL (SELECT id,status,created_at FROM identity.notification_oncall_manual_repair_evidence_deletion_requests
    WHERE evidence_id=e.id ORDER BY created_at DESC,id DESC LIMIT 1) dr ON true
   ORDER BY e.created_at DESC LIMIT 500`,{type:QueryTypes.SELECT});
  const policies=await sequelize.query<any>(`SELECT id,policy_code AS "policyCode",retention_days AS "retentionDays",effective_from AS "effectiveFrom",active,note FROM identity.notification_oncall_manual_repair_evidence_retention_policies WHERE active=true ORDER BY effective_from DESC LIMIT 1`,{type:QueryTypes.SELECT});
  return res.json({data:{evidence:rows,activeRetentionPolicy:policies[0]??null,providerCapabilities:{retrieval:false,deletion:false,status:'not_configured'}}});
 }catch(error){return next(error)}
});
platformRouter.put(`${p148RepairBase}/evidence-lifecycle/retention-policy`, requireRecentMfa, requirePlatformPermission('platform.notifications.delivery.manage'), async(req,res,next)=>{
 const parsed=z.object({policyCode:z.string().trim().min(3).max(80).regex(/^[a-zA-Z0-9._-]+$/),retentionDays:z.number().int().min(1).max(36500),note:z.string().trim().min(8).max(500)}).safeParse(req.body);
 if(!parsed.success)return res.status(400).json({error:'VALIDATION_ERROR',details:parsed.error.flatten()});
 try{
  const result=await sequelize.transaction(async transaction=>{
   await sequelize.query(`UPDATE identity.notification_oncall_manual_repair_evidence_retention_policies SET active=false WHERE active=true`,{transaction});
   const rows=await sequelize.query<any>(`INSERT INTO identity.notification_oncall_manual_repair_evidence_retention_policies(policy_code,retention_days,active,actor_user_id,note)
    VALUES(:code,:days,true,:actor,:note) RETURNING id,policy_code AS "policyCode",retention_days AS "retentionDays",effective_from AS "effectiveFrom",active,note`,
    {replacements:{code:parsed.data.policyCode,days:parsed.data.retentionDays,actor:req.auth!.userId,note:parsed.data.note},type:QueryTypes.SELECT,transaction});
   return rows[0];
  });
  await writeAuditEvent({actorUserId:req.auth!.userId,eventType:'platform.notification.manual_repair_evidence.retention_policy_updated',entityType:'manual_repair_evidence_retention_policy',entityId:String(result.id),request:req,metadata:{policyCode:result.policyCode,retentionDays:result.retentionDays}});
  return res.status(201).json({data:result});
 }catch(error){return next(error)}
});
platformRouter.post(`${p148RepairBase}/:taskId/evidence/:evidenceId/verify-retrieval`, requireRecentMfa, requirePlatformPermission('platform.notifications.delivery.manage'), async(req,res,next)=>{
 if(!z.string().uuid().safeParse(req.params.taskId).success||!z.string().uuid().safeParse(req.params.evidenceId).success)return res.status(400).json({error:'INVALID_MANUAL_REPAIR_EVIDENCE_ID'});
 try{
  const result=await sequelize.transaction(async transaction=>{
   const rows=await sequelize.query<any>(`SELECT id,task_id,content_sha256,size_bytes FROM identity.notification_oncall_manual_repair_evidence WHERE id=:evidenceId AND task_id=:taskId FOR UPDATE`,
    {replacements:{evidenceId:req.params.evidenceId,taskId:req.params.taskId},type:QueryTypes.SELECT,transaction});
   const evidence=rows[0];if(!evidence)throw Object.assign(new Error('MANUAL_REPAIR_EVIDENCE_NOT_FOUND'),{statusCode:404});
   const valid=/^[a-f0-9]{64}$/.test(evidence.content_sha256??'')&&Number(evidence.size_bytes)>0;
   const status=valid?'not_configured':'unavailable';
   const attempts=await sequelize.query<any>(`INSERT INTO identity.notification_oncall_manual_repair_evidence_verification_runs
    (evidence_id,task_id,status,expected_sha256,actual_sha256,actual_size_bytes,error_code,checked_by)
    VALUES(:evidenceId,:taskId,:status,:digest,NULL,NULL,:error,:actor)
    RETURNING id,status,expected_sha256 AS "expectedSha256",actual_sha256 AS "actualSha256",actual_size_bytes AS "actualSizeBytes",error_code AS "errorCode",checked_at AS "checkedAt"`,
    {replacements:{evidenceId:req.params.evidenceId,taskId:req.params.taskId,status,digest:valid?evidence.content_sha256:'0'.repeat(64),error:valid?'PROVIDER_RETRIEVAL_ADAPTER_NOT_CONFIGURED':'EVIDENCE_METADATA_INVALID',actor:req.auth!.userId},type:QueryTypes.SELECT,transaction});
   return attempts[0];
  });
  await writeAuditEvent({actorUserId:req.auth!.userId,eventType:'platform.notification.manual_repair_evidence.retrieval_verification_requested',entityType:'manual_repair_evidence',entityId:req.params.evidenceId,request:req,metadata:{status:result.status,errorCode:result.errorCode}});
  return res.status(202).json({data:{...result,providerConfigured:false,verified:false}});
 }catch(error){return next(error)}
});
platformRouter.post(`${p148RepairBase}/:taskId/evidence/:evidenceId/deletion-requests`, requireRecentMfa, requirePlatformPermission('platform.notifications.delivery.manage'), async(req,res,next)=>{
 if(!z.string().uuid().safeParse(req.params.taskId).success||!z.string().uuid().safeParse(req.params.evidenceId).success)return res.status(400).json({error:'INVALID_MANUAL_REPAIR_EVIDENCE_ID'});
 const parsed=z.object({reason:z.string().trim().min(12).max(1000)}).safeParse(req.body);
 if(!parsed.success)return res.status(400).json({error:'VALIDATION_ERROR',details:parsed.error.flatten()});
 try{
  const result=await sequelize.transaction(async transaction=>{
   const rows=await sequelize.query<any>(`SELECT id,task_id FROM identity.notification_oncall_manual_repair_evidence WHERE id=:evidenceId AND task_id=:taskId FOR UPDATE`,
    {replacements:{evidenceId:req.params.evidenceId,taskId:req.params.taskId},type:QueryTypes.SELECT,transaction});
   if(!rows[0])throw Object.assign(new Error('MANUAL_REPAIR_EVIDENCE_NOT_FOUND'),{statusCode:404});
   const history=await sequelize.query<any>(`SELECT
    (SELECT event_type FROM identity.notification_oncall_manual_repair_evidence_lifecycle_events
      WHERE evidence_id=:id AND event_type IN ('legal_hold_applied','legal_hold_released') ORDER BY created_at DESC,id DESC LIMIT 1) AS hold_event,
    (SELECT retention_until FROM identity.notification_oncall_manual_repair_evidence_lifecycle_events
      WHERE evidence_id=:id AND retention_until IS NOT NULL ORDER BY created_at DESC,id DESC LIMIT 1) AS retention_until`,
    {replacements:{id:req.params.evidenceId},type:QueryTypes.SELECT,transaction});
   const held=history[0]?.hold_event==='legal_hold_applied';
   if(held)throw Object.assign(new Error('EVIDENCE_ON_LEGAL_HOLD'),{statusCode:409});
   if(!history[0]?.retention_until||new Date(history[0].retention_until).getTime()>Date.now())throw Object.assign(new Error('EVIDENCE_RETENTION_NOT_EXPIRED'),{statusCode:409});
   const prior=await sequelize.query<any>(`SELECT id,status FROM identity.notification_oncall_manual_repair_evidence_deletion_requests
    WHERE evidence_id=:id AND status IN ('pending_approval','approved','awaiting_provider') LIMIT 1 FOR UPDATE`,{replacements:{id:req.params.evidenceId},type:QueryTypes.SELECT,transaction});
   if(prior[0])throw Object.assign(new Error('EVIDENCE_DELETION_REQUEST_ALREADY_ACTIVE'),{statusCode:409});
   const created=await sequelize.query<any>(`INSERT INTO identity.notification_oncall_manual_repair_evidence_deletion_requests
    (evidence_id,task_id,requested_by,reason,status) VALUES(:evidenceId,:taskId,:actor,:reason,'pending_approval')
    RETURNING id,evidence_id AS "evidenceId",task_id AS "taskId",status,created_at AS "createdAt"`,
    {replacements:{evidenceId:req.params.evidenceId,taskId:req.params.taskId,actor:req.auth!.userId,reason:parsed.data.reason},type:QueryTypes.SELECT,transaction});
   await sequelize.query(`INSERT INTO identity.notification_oncall_manual_repair_evidence_deletion_events(request_id,evidence_id,actor_user_id,event_type,details)
    VALUES(:id,:evidenceId,:actor,'requested',:details::jsonb)`,{replacements:{id:created[0].id,evidenceId:req.params.evidenceId,actor:req.auth!.userId,details:JSON.stringify({reason:parsed.data.reason})},transaction});
   return created[0];
  });
  await writeAuditEvent({actorUserId:req.auth!.userId,eventType:'platform.notification.manual_repair_evidence.deletion_requested',entityType:'manual_repair_evidence_deletion_request',entityId:String(result.id),request:req,metadata:{evidenceId:req.params.evidenceId}});
  return res.status(201).json({data:result});
 }catch(error){return next(error)}
});
platformRouter.post(`${p148RepairBase}/evidence-deletion-requests/:requestId/approve`, requireRecentMfa, requirePlatformPermission('platform.notifications.delivery.manage'), async(req,res,next)=>{
 const parsed=z.object({note:z.string().trim().min(8).max(500)}).safeParse(req.body);
 if(!parsed.success||!/^\\d+$/.test(req.params.requestId))return res.status(400).json({error:'VALIDATION_ERROR'});
 try{
  const result=await sequelize.transaction(async transaction=>{
   const rows=await sequelize.query<any>(`SELECT d.*,e.id AS evidence_id FROM identity.notification_oncall_manual_repair_evidence_deletion_requests d
    JOIN identity.notification_oncall_manual_repair_evidence e ON e.id=d.evidence_id WHERE d.id=:id FOR UPDATE OF d,e`,
    {replacements:{id:req.params.requestId},type:QueryTypes.SELECT,transaction});
   const d=rows[0];if(!d)throw Object.assign(new Error('EVIDENCE_DELETION_REQUEST_NOT_FOUND'),{statusCode:404});
   if(d.status!=='pending_approval')throw Object.assign(new Error('EVIDENCE_DELETION_REQUEST_NOT_PENDING'),{statusCode:409});
   if(d.requested_by===req.auth!.userId||d.approved_by===req.auth!.userId)throw Object.assign(new Error('DISTINCT_APPROVER_REQUIRED'),{statusCode:403});
   const history=await sequelize.query<any>(`SELECT
    (SELECT event_type FROM identity.notification_oncall_manual_repair_evidence_lifecycle_events
      WHERE evidence_id=:id AND event_type IN ('legal_hold_applied','legal_hold_released') ORDER BY created_at DESC,id DESC LIMIT 1) AS hold_event,
    (SELECT retention_until FROM identity.notification_oncall_manual_repair_evidence_lifecycle_events
      WHERE evidence_id=:id AND retention_until IS NOT NULL ORDER BY created_at DESC,id DESC LIMIT 1) AS retention_until`,
    {replacements:{id:d.evidence_id},type:QueryTypes.SELECT,transaction});
   if(history[0]?.hold_event==='legal_hold_applied')throw Object.assign(new Error('EVIDENCE_ON_LEGAL_HOLD'),{statusCode:409});
   if(!history[0]?.retention_until||new Date(history[0].retention_until).getTime()>Date.now())throw Object.assign(new Error('EVIDENCE_RETENTION_NOT_EXPIRED'),{statusCode:409});
   let updated;
   if(!d.approved_by){
    updated=(await sequelize.query<any>(`UPDATE identity.notification_oncall_manual_repair_evidence_deletion_requests SET approved_by=:actor WHERE id=:id RETURNING id,status,approved_by AS "approvedBy",second_approved_by AS "secondApprovedBy"`,
     {replacements:{actor:req.auth!.userId,id:d.id},type:QueryTypes.SELECT,transaction}))[0];
    await sequelize.query(`INSERT INTO identity.notification_oncall_manual_repair_evidence_deletion_events(request_id,evidence_id,actor_user_id,event_type,details) VALUES(:id,:evidence,:actor,'approved',:details::jsonb)`,
     {replacements:{id:d.id,evidence:d.evidence_id,actor:req.auth!.userId,details:JSON.stringify({note:parsed.data.note,approvalNumber:1})},transaction});
   }else{
    updated=(await sequelize.query<any>(`UPDATE identity.notification_oncall_manual_repair_evidence_deletion_requests SET second_approved_by=:actor,status='approved' WHERE id=:id RETURNING id,status,approved_by AS "approvedBy",second_approved_by AS "secondApprovedBy"`,
     {replacements:{actor:req.auth!.userId,id:d.id},type:QueryTypes.SELECT,transaction}))[0];
    await sequelize.query(`INSERT INTO identity.notification_oncall_manual_repair_evidence_deletion_events(request_id,evidence_id,actor_user_id,event_type,details) VALUES(:id,:evidence,:actor,'second_approved',:details::jsonb)`,
     {replacements:{id:d.id,evidence:d.evidence_id,actor:req.auth!.userId,details:JSON.stringify({note:parsed.data.note,approvalNumber:2})},transaction});
   }
   return updated;
  });
  await writeAuditEvent({actorUserId:req.auth!.userId,eventType:'platform.notification.manual_repair_evidence.deletion_approved',entityType:'manual_repair_evidence_deletion_request',entityId:req.params.requestId,request:req,metadata:result});
  return res.json({data:result});
 }catch(error){return next(error)}
});
platformRouter.post(`${p148RepairBase}/evidence-deletion-requests/:requestId/execute`, requireRecentMfa, requirePlatformPermission('platform.notifications.delivery.manage'), async(req,res,next)=>{
 if(!/^\\d+$/.test(req.params.requestId))return res.status(400).json({error:'INVALID_DELETION_REQUEST_ID'});
 try{
  const result=await sequelize.transaction(async transaction=>{
   const rows=await sequelize.query<any>(`SELECT * FROM identity.notification_oncall_manual_repair_evidence_deletion_requests WHERE id=:id FOR UPDATE`,
    {replacements:{id:req.params.requestId},type:QueryTypes.SELECT,transaction});
   const d=rows[0];if(!d)throw Object.assign(new Error('EVIDENCE_DELETION_REQUEST_NOT_FOUND'),{statusCode:404});
   if(d.status!=='approved'||!d.approved_by||!d.second_approved_by)throw Object.assign(new Error('TWO_PERSON_APPROVAL_REQUIRED'),{statusCode:409});
   const history=await sequelize.query<any>(`SELECT
    (SELECT event_type FROM identity.notification_oncall_manual_repair_evidence_lifecycle_events
      WHERE evidence_id=:id AND event_type IN ('legal_hold_applied','legal_hold_released') ORDER BY created_at DESC,id DESC LIMIT 1) AS hold_event,
    (SELECT retention_until FROM identity.notification_oncall_manual_repair_evidence_lifecycle_events
      WHERE evidence_id=:id AND retention_until IS NOT NULL ORDER BY created_at DESC,id DESC LIMIT 1) AS retention_until`,
    {replacements:{id:d.evidence_id},type:QueryTypes.SELECT,transaction});
   if(history[0]?.hold_event==='legal_hold_applied')throw Object.assign(new Error('EVIDENCE_ON_LEGAL_HOLD'),{statusCode:409});
   if(!history[0]?.retention_until||new Date(history[0].retention_until).getTime()>Date.now())throw Object.assign(new Error('EVIDENCE_RETENTION_NOT_EXPIRED'),{statusCode:409});
   const updated=(await sequelize.query<any>(`UPDATE identity.notification_oncall_manual_repair_evidence_deletion_requests SET status='awaiting_provider',provider_result_code='PROVIDER_DELETE_ADAPTER_NOT_CONFIGURED',resolved_at=now() WHERE id=:id RETURNING id,status,provider_result_code AS "providerResultCode",resolved_at AS "resolvedAt"`,
    {replacements:{id:d.id},type:QueryTypes.SELECT,transaction}))[0];
   await sequelize.query(`INSERT INTO identity.notification_oncall_manual_repair_evidence_deletion_events(request_id,evidence_id,actor_user_id,event_type,details)
    VALUES(:id,:evidence,:actor,'provider_unconfigured',:details::jsonb)`,{replacements:{id:d.id,evidence:d.evidence_id,actor:req.auth!.userId,details:JSON.stringify({providerDeletionExecuted:false})},transaction});
   return updated;
  });
  await writeAuditEvent({actorUserId:req.auth!.userId,eventType:'platform.notification.manual_repair_evidence.deletion_execution_deferred',entityType:'manual_repair_evidence_deletion_request',entityId:req.params.requestId,request:req,metadata:result});
  return res.status(202).json({data:{...result,providerConfigured:false,objectDeleted:false}});
 }catch(error){return next(error)}
});

platformRouter.post(`${p148RepairBase}/:taskId/evidence/:evidenceId/lifecycle`, requireRecentMfa, requirePlatformPermission('platform.notifications.delivery.manage'), async(req,res,next)=>{
 if(!z.string().uuid().safeParse(req.params.taskId).success||!z.string().uuid().safeParse(req.params.evidenceId).success)return res.status(400).json({error:'INVALID_MANUAL_REPAIR_EVIDENCE_ID'});
 const parsed=z.object({action:z.enum(['set_retention','apply_legal_hold','release_legal_hold','check_metadata_integrity']),retentionUntil:z.string().datetime().optional(),note:z.string().trim().min(8).max(500)}).safeParse(req.body);
 if(!parsed.success)return res.status(400).json({error:'VALIDATION_ERROR',details:parsed.error.flatten()});
 if(parsed.data.action==='set_retention'&&!parsed.data.retentionUntil)return res.status(400).json({error:'RETENTION_UNTIL_REQUIRED'});
 try{
  const result=await sequelize.transaction(async transaction=>{
   const rows=await sequelize.query<any>(`SELECT id,task_id,object_key,content_type,size_bytes,content_sha256,storage_verified_at,created_at
    FROM identity.notification_oncall_manual_repair_evidence WHERE id=:evidenceId AND task_id=:taskId FOR UPDATE`,
    {replacements:{evidenceId:req.params.evidenceId,taskId:req.params.taskId},type:QueryTypes.SELECT,transaction});
   const evidence=rows[0];if(!evidence)throw Object.assign(new Error('MANUAL_REPAIR_EVIDENCE_NOT_FOUND'),{statusCode:404});
   if(parsed.data.action==='set_retention'&&new Date(parsed.data.retentionUntil!).getTime()<=new Date(evidence.created_at).getTime())
    throw Object.assign(new Error('RETENTION_UNTIL_MUST_FOLLOW_EVIDENCE_CREATION'),{statusCode:400});
   if(['apply_legal_hold','release_legal_hold'].includes(parsed.data.action)){
    const history=await sequelize.query<any>(`SELECT event_type FROM identity.notification_oncall_manual_repair_evidence_lifecycle_events WHERE evidence_id=:id AND event_type IN ('legal_hold_applied','legal_hold_released') ORDER BY created_at DESC,id DESC LIMIT 1`,{replacements:{id:req.params.evidenceId},type:QueryTypes.SELECT,transaction});
    const held=history[0]?.hold_event==='legal_hold_applied';
    if(parsed.data.action==='apply_legal_hold'&&held)throw Object.assign(new Error('EVIDENCE_ALREADY_ON_LEGAL_HOLD'),{statusCode:409});
    if(parsed.data.action==='release_legal_hold'&&!held)throw Object.assign(new Error('EVIDENCE_NOT_ON_LEGAL_HOLD'),{statusCode:409});
   }
   let eventType:string;let retentionUntil:string|null=null;let legalHold:boolean|null=null;let outcome:string|null=null;
   if(parsed.data.action==='set_retention'){eventType='retention_policy_set';retentionUntil=parsed.data.retentionUntil;}
   else if(parsed.data.action==='apply_legal_hold'){eventType='legal_hold_applied';legalHold=true;}
   else if(parsed.data.action==='release_legal_hold'){eventType='legal_hold_released';legalHold=false;}
   else {
    const valid=Boolean(evidence.object_key&&['application/pdf','image/jpeg','image/png'].includes(evidence.content_type)&&Number(evidence.size_bytes)>0&&Number(evidence.size_bytes)<=655360&&/^[a-f0-9]{64}$/.test(evidence.content_sha256??'')&&evidence.storage_verified_at);
    outcome=valid?'passed':'failed';eventType=valid?'metadata_integrity_passed':'metadata_integrity_failed';
   }
   const inserted=await sequelize.query<any>(`INSERT INTO identity.notification_oncall_manual_repair_evidence_lifecycle_events
    (evidence_id,task_id,actor_user_id,event_type,retention_until,legal_hold,outcome,note,details)
    VALUES(:evidenceId,:taskId,:actor,:eventType,:retentionUntil,:legalHold,:outcome,:note,:details::jsonb)
    RETURNING id,evidence_id AS "evidenceId",event_type AS "eventType",retention_until AS "retentionUntil",legal_hold AS "legalHold",outcome,note,created_at AS "createdAt"`,
    {replacements:{evidenceId:req.params.evidenceId,taskId:req.params.taskId,actor:req.auth!.userId,eventType,retentionUntil,legalHold,outcome,note:parsed.data.note,details:JSON.stringify({metadataOnly:parsed.data.action==='check_metadata_integrity',storageBytesReFetched:false})},type:QueryTypes.SELECT,transaction});
   return inserted[0];
  });
  await writeAuditEvent({actorUserId:req.auth!.userId,eventType:'platform.notification.oncall_cycle_reconciliation.manual_repair_evidence_lifecycle_recorded',entityType:'notification_oncall_manual_repair_evidence',entityId:req.params.evidenceId,request:req,metadata:result});
  return res.status(201).json({data:result});
 }catch(error){return next(error)}
});
platformRouter.post('/platform/notifications/on-call-recovery-progress-cycle-integrity/discrepancy-cases/:caseId/close', requireRecentMfa, requirePlatformPermission('platform.notifications.delivery.manage'), async (req,res,next)=>{
 if(!z.string().uuid().safeParse(req.params.caseId).success)return res.status(400).json({error:'INVALID_DISCREPANCY_CASE_ID'});
 const parsed=z.object({note:z.string().trim().min(8).max(500)}).safeParse(req.body);
 if(!parsed.success)return res.status(400).json({error:'VALIDATION_ERROR',details:parsed.error.flatten()});
 try{
  const result=await sequelize.transaction(async transaction=>{
   const caseLock=await sequelize.query<any>(`SELECT id,status FROM identity.notification_oncall_reconciliation_discrepancy_cases WHERE id=:caseId FOR UPDATE`,{replacements:{caseId:req.params.caseId},type:QueryTypes.SELECT,transaction});
   if(!caseLock[0]||caseLock[0].status!=='open')throw Object.assign(new Error('DISCREPANCY_CASE_NOT_FOUND_OR_ALREADY_CLOSED'),{statusCode:409});
   const linkedTasks=await sequelize.query<any>(`SELECT id,status FROM identity.notification_oncall_manual_repair_tasks WHERE discrepancy_case_id=:caseId ORDER BY created_at DESC LIMIT 1 FOR UPDATE`,{replacements:{caseId:req.params.caseId},type:QueryTypes.SELECT,transaction});
   if(linkedTasks[0]&&linkedTasks[0].status!=='verified')throw Object.assign(new Error('MANUAL_REPAIR_MUST_BE_INDEPENDENTLY_VERIFIED_BEFORE_CASE_CLOSURE'),{statusCode:409});
   const rows=await sequelize.query<any>(`UPDATE identity.notification_oncall_reconciliation_discrepancy_cases SET status='closed',closed_at=now(),closed_by=:actor,closure_note=:note WHERE id=:caseId AND status='open' RETURNING id,apply_run_id AS "applyRunId",discrepancy_type AS "discrepancyType",detected_count AS "detectedCount",status,closed_at AS "closedAt",closed_by AS "closedBy",closure_note AS "closureNote"`,{replacements:{caseId:req.params.caseId,actor:req.auth!.userId,note:parsed.data.note},type:QueryTypes.SELECT,transaction});
   if(!rows[0])throw Object.assign(new Error('DISCREPANCY_CASE_NOT_FOUND_OR_ALREADY_CLOSED'),{statusCode:409});
   await sequelize.query(`INSERT INTO identity.notification_oncall_reconciliation_discrepancy_closure_events(discrepancy_case_id,actor_user_id,action,note) VALUES(:caseId,:actor,'closed',:note)`,{replacements:{caseId:req.params.caseId,actor:req.auth!.userId,note:parsed.data.note},transaction});
   await sequelize.query(`INSERT INTO identity.notification_oncall_cycle_reconciliation_operations_audit(run_id,event_type,details) VALUES(:runId,'discrepancy_case_closed',:details::jsonb)`,{replacements:{runId:rows[0].applyRunId,details:JSON.stringify({caseId:req.params.caseId,actorUserId:req.auth!.userId,discrepancyType:rows[0].discrepancyType,note:parsed.data.note})},transaction});
   return rows[0];
  });
  await writeAuditEvent({actorUserId:req.auth!.userId,eventType:'platform.notification.oncall_cycle_reconciliation.discrepancy_case_closed',entityType:'notification_oncall_reconciliation_discrepancy_case',entityId:req.params.caseId,request:req,metadata:result});
  return res.json({data:result});
 }catch(error){return next(error)}
});

platformRouter.put('/platform/notifications/on-call-recovery-progress-cycle-integrity/policy', requireRecentMfa, requirePlatformPermission('platform.notifications.delivery.manage'), async (req,res,next)=>{
 const parsed=z.object({enabled:z.boolean(),intervalMinutes:z.number().int().min(5).max(1440),mode:z.enum(['dry_run','apply']),applyEnabled:z.boolean(),staleRunMinutes:z.number().int().min(10).max(10080),warningIssueThreshold:z.number().int().min(1).max(100000),criticalIssueThreshold:z.number().int().min(1).max(100000),requireTwoPersonApproval:z.boolean(),approvalTtlMinutes:z.number().int().min(5).max(1440),note:z.string().trim().min(8).max(500)}).safeParse(req.body);
 if(!parsed.success)return res.status(400).json({error:'VALIDATION_ERROR',details:parsed.error.flatten()});
 if(parsed.data.criticalIssueThreshold<parsed.data.warningIssueThreshold||parsed.data.applyEnabled&&parsed.data.mode!=='apply')return res.status(400).json({error:'INVALID_RECONCILIATION_POLICY'});
 try{
  const policy=await sequelize.transaction(async transaction=>{
   await sequelize.query(`SELECT pg_advisory_xact_lock(hashtext('oncall-cycle-reconciliation-policy'),144)`,{type:QueryTypes.SELECT,transaction});
   const {note:_policyNote,...policyInput}=parsed.data;
   const rows=await sequelize.query<any>(`UPDATE identity.notification_oncall_cycle_reconciliation_policy SET enabled=:enabled,interval_minutes=:intervalMinutes,mode=:mode,apply_enabled=:applyEnabled,stale_run_minutes=:staleRunMinutes,warning_issue_threshold=:warningIssueThreshold,critical_issue_threshold=:criticalIssueThreshold,require_two_person_approval=:requireTwoPersonApproval,approval_ttl_minutes=:approvalTtlMinutes,policy_version=policy_version+1,approved_apply_request_id=NULL,updated_at=now() WHERE singleton=true RETURNING policy_version AS "policyVersion",enabled,interval_minutes AS "intervalMinutes",mode,apply_enabled AS "applyEnabled",require_two_person_approval AS "requireTwoPersonApproval",approval_ttl_minutes AS "approvalTtlMinutes"`,{replacements:policyInput,type:QueryTypes.SELECT,transaction});
   await sequelize.query(`UPDATE identity.notification_oncall_cycle_reconciliation_apply_approvals SET status='stale' WHERE status IN ('pending','approved')`,{type:QueryTypes.UPDATE,transaction});
   return rows[0];
  });
  await writeAuditEvent({actorUserId:req.auth!.userId,eventType:'platform.notification.oncall_cycle_reconciliation.policy_updated',entityType:'notification_oncall_cycle_reconciliation_policy',entityId:'singleton',request:req,metadata:{...policy,note:parsed.data.note}});
  return res.json({data:policy});
 }catch(error){return next(error)}
});

platformRouter.post('/platform/notifications/on-call-recovery-progress-cycle-integrity/approvals', requireRecentMfa, requirePlatformPermission('platform.notifications.delivery.manage'), async (req,res,next)=>{
 const parsed=z.object({dryRunRunId:z.string().uuid(),note:z.string().trim().min(8).max(500)}).safeParse(req.body);
 if(!parsed.success)return res.status(400).json({error:'VALIDATION_ERROR',details:parsed.error.flatten()});
 try{
  const approval=await sequelize.transaction(async transaction=>{
   await sequelize.query(`SELECT pg_advisory_xact_lock(hashtext('oncall-cycle-reconciliation-policy'),144)`,{type:QueryTypes.SELECT,transaction});
   const policies=await sequelize.query<any>(`SELECT policy_version AS "policyVersion",approval_ttl_minutes AS "approvalTtlMinutes",require_two_person_approval AS "requireTwoPersonApproval",mode,apply_enabled AS "applyEnabled" FROM identity.notification_oncall_cycle_reconciliation_policy WHERE singleton=true FOR UPDATE`,{type:QueryTypes.SELECT,transaction});
   const policy=policies[0];if(!policy)throw Object.assign(new Error('RECONCILIATION_POLICY_NOT_FOUND'),{statusCode:404});
   if(policy.mode!=='apply'||!policy.applyEnabled)throw Object.assign(new Error('APPLY_POLICY_NOT_READY'),{statusCode:409});
   const runs=await sequelize.query<any>(`SELECT run_id AS "runId",status,mode,metrics,(COALESCE((metrics->>'missing')::int,0)+COALESCE((metrics->>'drifted')::int,0))::int AS "expectedRepairCount" FROM identity.notification_oncall_cycle_reconciliation_runs WHERE run_id=:runId FOR UPDATE`,{replacements:{runId:parsed.data.dryRunRunId},type:QueryTypes.SELECT,transaction});
   const run=runs[0];if(!run)throw Object.assign(new Error('DRY_RUN_NOT_FOUND'),{statusCode:404});
   if(run.status!=='succeeded'||run.mode!=='dry_run')throw Object.assign(new Error('APPROVAL_REQUIRES_SUCCESSFUL_DRY_RUN'),{statusCode:409});
   if(Number(run.expectedRepairCount)<1)throw Object.assign(new Error('NO_REPAIRS_TO_APPROVE'),{statusCode:409});
   const requestId=randomUUID();
   const fingerprint=fingerprintCycleReconciliationFindings(run.metrics??{});
   const expectedRepairCount=cycleReconciliationExpectedRepairCount(run.metrics??{});
   if(expectedRepairCount!==Number(run.expectedRepairCount))throw Object.assign(new Error('DRY_RUN_METRICS_INVALID'),{statusCode:409});
   const rows=await sequelize.query<any>(`INSERT INTO identity.notification_oncall_cycle_reconciliation_apply_approvals(request_id,dry_run_run_id,findings_fingerprint,expected_repair_count,requested_by,policy_version,status,request_note,expires_at) VALUES(:requestId,:runId,:fingerprint,:expectedRepairCount,:actor,:policyVersion,'pending',:note,now()+(CAST(:ttl AS integer)*INTERVAL '1 minute')) RETURNING request_id AS "requestId",dry_run_run_id AS "dryRunRunId",expected_repair_count AS "expectedRepairCount",status,expires_at AS "expiresAt"`,{replacements:{requestId,runId:run.runId,fingerprint,expectedRepairCount,actor:req.auth!.userId,policyVersion:policy.policyVersion,note:parsed.data.note,ttl:policy.approvalTtlMinutes},type:QueryTypes.SELECT,transaction});
   return rows[0];
  });
  await writeAuditEvent({actorUserId:req.auth!.userId,eventType:'platform.notification.oncall_cycle_reconciliation.approval_requested',entityType:'notification_oncall_cycle_reconciliation_apply_approval',entityId:approval.requestId,request:req,metadata:approval});
  return res.status(201).json({data:approval});
 }catch(error){return next(error)}
});

platformRouter.post('/platform/notifications/on-call-recovery-progress-cycle-integrity/approvals/:requestId/decision', requireRecentMfa, requirePlatformPermission('platform.notifications.delivery.manage'), async (req,res,next)=>{
 if(!z.string().uuid().safeParse(req.params.requestId).success)return res.status(400).json({error:'INVALID_APPROVAL_ID'});
 const parsed=z.object({decision:z.enum(['approve','reject','cancel']),note:z.string().trim().min(8).max(500)}).safeParse(req.body);
 if(!parsed.success)return res.status(400).json({error:'VALIDATION_ERROR',details:parsed.error.flatten()});
 try{
  const result=await sequelize.transaction(async transaction=>{
   await sequelize.query(`SELECT pg_advisory_xact_lock(hashtext('oncall-cycle-reconciliation-policy'),144)`,{type:QueryTypes.SELECT,transaction});
   const rows=await sequelize.query<any>(`SELECT a.*,p.policy_version AS current_policy_version,p.approved_apply_request_id,p.require_two_person_approval,(a.expires_at>now()) AS not_expired FROM identity.notification_oncall_cycle_reconciliation_apply_approvals a CROSS JOIN identity.notification_oncall_cycle_reconciliation_policy p WHERE a.request_id=:requestId AND p.singleton=true FOR UPDATE OF a,p`,{replacements:{requestId:req.params.requestId},type:QueryTypes.SELECT,transaction});
   const row=rows[0];if(!row)throw Object.assign(new Error('APPROVAL_NOT_FOUND'),{statusCode:404});
   if(row.status!=='pending')throw Object.assign(new Error('APPROVAL_NOT_PENDING'),{statusCode:409});
   if(!row.not_expired)throw Object.assign(new Error('APPROVAL_EXPIRED'),{statusCode:409});
   let status=parsed.data.decision==='approve'?'approved':parsed.data.decision==='reject'?'rejected':'cancelled';
   if(status==='cancelled'&&row.requested_by!==req.auth!.userId)throw Object.assign(new Error('ONLY_REQUESTER_CAN_CANCEL'),{statusCode:403});
   if(status!=='cancelled'&&row.requested_by===req.auth!.userId&&row.require_two_person_approval)throw Object.assign(new Error('TWO_PERSON_APPROVAL_REQUIRED'),{statusCode:409});
   if(Number(row.policy_version)!==Number(row.current_policy_version))throw Object.assign(new Error('APPROVAL_POLICY_VERSION_STALE'),{statusCode:409});
   if(status==='approved'&&row.approved_apply_request_id&&row.approved_apply_request_id!==req.params.requestId)throw Object.assign(new Error('ANOTHER_APPLY_APPROVAL_IS_ACTIVE'),{statusCode:409});
   const updated=await sequelize.query<any>(`UPDATE identity.notification_oncall_cycle_reconciliation_apply_approvals SET status=:status,approved_by=CASE WHEN :status='approved' THEN :actor ELSE approved_by END,approved_at=CASE WHEN :status='approved' THEN now() ELSE approved_at END,approval_note=:note WHERE request_id=:id RETURNING request_id AS "requestId",status,approved_by AS "approvedBy",approved_at AS "approvedAt",expires_at AS "expiresAt"`,{replacements:{status,actor:req.auth!.userId,note:parsed.data.note,id:req.params.requestId},type:QueryTypes.SELECT,transaction});
   if(status==='approved'){const policyUpdate=await sequelize.query<any>(`UPDATE identity.notification_oncall_cycle_reconciliation_policy SET approved_apply_request_id=:id,updated_at=now() WHERE singleton=true AND (approved_apply_request_id IS NULL OR approved_apply_request_id=:id) RETURNING singleton`,{replacements:{id:req.params.requestId},type:QueryTypes.SELECT,transaction});if(!policyUpdate.length)throw Object.assign(new Error('ANOTHER_APPLY_APPROVAL_IS_ACTIVE'),{statusCode:409});}
   return updated[0];
  });
  await writeAuditEvent({actorUserId:req.auth!.userId,eventType:`platform.notification.oncall_cycle_reconciliation.approval_${result.status}`,entityType:'notification_oncall_cycle_reconciliation_apply_approval',entityId:result.requestId,request:req,metadata:{...result,note:parsed.data.note}});
  return res.json({data:result});
 }catch(error){return next(error)}
});

platformRouter.post('/platform/notifications/on-call-recovery-progress-cycle-integrity/run', requireRecentMfa, requirePlatformPermission('platform.notifications.delivery.manage'), async (req,res,next)=>{
 const parsed=z.object({note:z.string().trim().min(8).max(500)}).safeParse(req.body);
 if(!parsed.success)return res.status(400).json({error:'VALIDATION_ERROR',details:parsed.error.flatten()});
 try {
  const queued=await sequelize.transaction(async transaction=>{
   const policyRows=await sequelize.query<any>(`SELECT enabled,manual_requested_at AS "manualRequestedAt" FROM identity.notification_oncall_cycle_reconciliation_policy WHERE singleton=true FOR UPDATE`,{type:QueryTypes.SELECT,transaction});
   const policy=policyRows[0];
   if(!policy)throw Object.assign(new Error('RECONCILIATION_POLICY_NOT_FOUND'),{statusCode:404});
   if(!policy.enabled)throw Object.assign(new Error('RECONCILIATION_SCHEDULER_DISABLED'),{statusCode:409});
   if(policy.manualRequestedAt)throw Object.assign(new Error('RECONCILIATION_RUN_ALREADY_QUEUED'),{statusCode:409});
   const rows=await sequelize.query<any>(`UPDATE identity.notification_oncall_cycle_reconciliation_policy SET manual_requested_at=now(),manual_requested_by=:actor,updated_at=now() WHERE singleton=true RETURNING manual_requested_at AS "requestedAt"`,{replacements:{actor:req.auth!.userId},type:QueryTypes.SELECT,transaction});
   return rows[0];
  });
  await writeAuditEvent({actorUserId:req.auth!.userId,eventType:'platform.notification.oncall_cycle_reconciliation.manual_run_requested',entityType:'notification_oncall_cycle_reconciliation_policy',entityId:'singleton',request:req,metadata:{requestedAt:queued.requestedAt,mode:'dry_run',note:parsed.data.note}});
  return res.status(202).json({data:{queued:true,requestedAt:queued.requestedAt,executionMode:'dry_run',message:'Manual reconciliation queued; the scheduler will execute it on its next invocation.'}});
 }catch(error){return next(error);}
});

platformRouter.get('/platform/notifications/on-call-recovery-progress-events', requirePlatformPermission('platform.notifications.delivery.read'), async (req,res,next)=>{
 const page=Math.max(1,Math.min(10000,Number(req.query.page??1)||1));const pageSize=Math.max(1,Math.min(100,Number(req.query.pageSize??50)||50));
 const findingId=req.query.findingId?String(req.query.findingId):null;const cycleId=req.query.cycleId?String(req.query.cycleId):null;const eventType=req.query.eventType?String(req.query.eventType):null;
 if(findingId&&!z.string().uuid().safeParse(findingId).success)return res.status(400).json({error:'INVALID_FINDING_ID'});
 if(cycleId&&!z.string().uuid().safeParse(cycleId).success)return res.status(400).json({error:'INVALID_CYCLE_ID'});
 const allowed=['recovery_progress_overdue','recovery_progress_escalated','recovery_progress_escalation_acknowledged','recovery_progress_escalation_rejected','recovery_progress_escalation_ack_overdue','recovery_progress_escalation_unassigned','recovery_progress_escalation_exhausted','recovery_progress_owner_reassigned','recovery_progress_updated','recovery_closure_verified','recovery_completed'];
 if(eventType&&!allowed.includes(eventType))return res.status(400).json({error:'INVALID_EVENT_TYPE'});
 try{const rows=await sequelize.query<any>(`SELECT e.id,e.finding_id AS "findingId",e.recovery_progress_cycle_id AS "cycleId",e.actor_user_id AS "actorUserId",e.event_type AS "eventType",e.note,e.metadata,e.occurred_at AS "occurredAt",e.event_key AS "eventKey",f.worker_name AS "workerName",f.severity
   FROM identity.notification_oncall_worker_health_incident_events e JOIN identity.notification_oncall_worker_health_findings f ON f.id=e.finding_id
   WHERE e.event_type IN (${allowed.map((_,i)=>`:type${i}`).join(',')}) AND (:findingId::uuid IS NULL OR e.finding_id=:findingId::uuid)
    AND (:eventType::text IS NULL OR e.event_type=:eventType) AND (:cycleId::uuid IS NULL OR e.recovery_progress_cycle_id=:cycleId::uuid) ORDER BY e.occurred_at DESC,e.id DESC LIMIT :limit OFFSET :offset`,
   {replacements:{...Object.fromEntries(allowed.map((v,i)=>[`type${i}`,v])),findingId,cycleId,eventType,limit:pageSize+1,offset:(page-1)*pageSize},type:QueryTypes.SELECT});
  const hasMore=rows.length>pageSize;return res.json({data:{events:rows.slice(0,pageSize),pagination:{page,pageSize,hasMore,nextPage:hasMore?page+1:null}}});
 }catch(error){return next(error)}
});

platformRouter.get('/platform/notifications/on-call-recovery-progress-cycles/:cycleId', requirePlatformPermission('platform.notifications.delivery.read'), async (req,res,next)=>{
 const cycleId=String(req.params.cycleId??'');if(!z.string().uuid().safeParse(cycleId).success)return res.status(400).json({error:'INVALID_CYCLE_ID'});
 try{const rows=await sequelize.query<any>(`SELECT e.id,e.finding_id AS "findingId",e.recovery_progress_cycle_id AS "cycleId",e.event_type AS "eventType",e.actor_user_id AS "actorUserId",e.note,e.metadata,e.occurred_at AS "occurredAt",f.worker_name AS "workerName",f.severity,
      c.outcome,c.started_at AS "cycleStartedAt",c.recovered_at AS "recoveredAt",c.verified_at AS "verifiedAt",c.exhausted_at AS "exhaustedAt",c.reopened_at AS "reopenedAt",c.event_count AS "cycleEventCount"
   FROM identity.notification_oncall_worker_health_incident_events e JOIN identity.notification_oncall_worker_health_findings f ON f.id=e.finding_id
   LEFT JOIN identity.notification_oncall_recovery_progress_cycles c ON c.cycle_id=e.recovery_progress_cycle_id
   WHERE e.recovery_progress_cycle_id=:cycleId ORDER BY e.occurred_at,e.id`,{replacements:{cycleId},type:QueryTypes.SELECT});
  if(!rows.length)return res.status(404).json({error:'RECOVERY_PROGRESS_CYCLE_NOT_FOUND'});
  return res.json({data:{cycleId, findingId:rows[0].findingId, workerName:rows[0].workerName,severity:rows[0].severity,outcome:rows[0].outcome,startedAt:rows[0].cycleStartedAt??rows[0].occurredAt,lastEventAt:rows[rows.length-1].occurredAt,recoveredAt:rows[0].recoveredAt,verifiedAt:rows[0].verifiedAt,exhaustedAt:rows[0].exhaustedAt,reopenedAt:rows[0].reopenedAt,eventCount:rows[0].cycleEventCount??rows.length,events:rows}});
 }catch(error){return next(error)}
});
platformRouter.get('/platform/notifications/on-call-recovery-progress-escalation-analytics', requirePlatformPermission('platform.notifications.delivery.read'), async (_req,res,next)=>{
 try {const rows=await sequelize.query<any>(`SELECT severity,COUNT(*)::int AS "stalled",COUNT(*) FILTER(WHERE recovery_progress_escalation_status='pending')::int AS "pending",COUNT(*) FILTER(WHERE recovery_progress_escalation_status='unassigned')::int AS "unassigned",COUNT(*) FILTER(WHERE recovery_progress_escalation_status='exhausted')::int AS "exhausted",COUNT(*) FILTER(WHERE recovery_progress_escalation_status='pending' AND recovery_progress_escalation_ack_due_at<=now())::int AS "acknowledgementOverdue",AVG(extract(epoch FROM(now()-recovery_progress_overdue_at))/60)::int AS "averageStalledMinutes" FROM identity.notification_oncall_worker_health_findings WHERE recovery_progress_overdue_at IS NOT NULL AND recovery_completed_at IS NULL GROUP BY severity ORDER BY severity`,{type:QueryTypes.SELECT});return res.json({data:{bySeverity:rows}})}catch(error){return next(error)}
});

platformRouter.get('/platform/notifications/on-call-recovery-policies', requirePlatformPermission('platform.notifications.delivery.read'), async (_req,res,next)=>{
  try {
    const rows=await sequelize.query<any>(`SELECT severity,warning_after_minutes AS "warningAfterMinutes",stale_after_minutes AS "staleAfterMinutes",updated_at AS "updatedAt" FROM identity.notification_oncall_recovery_policies ORDER BY severity`,{type:QueryTypes.SELECT});
    return res.json({data:{policies:rows}});
  }catch(error){return next(error);}
});

platformRouter.put('/platform/notifications/on-call-recovery-policies/:severity', requireRecentMfa, requirePlatformPermission('platform.notifications.delivery.manage'), async (req,res,next)=>{
  const severity=z.enum(['warning','critical']).safeParse(req.params.severity);
  const parsed=z.object({warningAfterMinutes:z.number().int().min(5).max(10080),staleAfterMinutes:z.number().int().min(10).max(20160)}).safeParse(req.body);
  if(!severity.success||!parsed.success||parsed.data.staleAfterMinutes<=parsed.data.warningAfterMinutes)return res.status(400).json({error:'VALIDATION_ERROR'});
  try {
    const rows=await sequelize.query<any>(`INSERT INTO identity.notification_oncall_recovery_policies(severity,warning_after_minutes,stale_after_minutes,updated_by_user_id,updated_at)
      VALUES(:severity,:warning,:stale,:actor,now()) ON CONFLICT(severity) DO UPDATE SET warning_after_minutes=EXCLUDED.warning_after_minutes,
      stale_after_minutes=EXCLUDED.stale_after_minutes,updated_by_user_id=EXCLUDED.updated_by_user_id,updated_at=now()
      RETURNING severity,warning_after_minutes AS "warningAfterMinutes",stale_after_minutes AS "staleAfterMinutes",updated_at AS "updatedAt"`,
      {replacements:{severity:req.params.severity,warning:parsed.data.warningAfterMinutes,stale:parsed.data.staleAfterMinutes,actor:req.auth!.userId},type:QueryTypes.SELECT});
    await writeAuditEvent({actorUserId:req.auth!.userId,eventType:'platform.notification.oncall_recovery.policy_updated',entityType:'notification_oncall_recovery_policy',entityId:req.params.severity,request:req,metadata:rows[0]});
    return res.json({data:rows[0]});
  }catch(error){return next(error);}
});

platformRouter.post('/platform/notifications/on-call-worker-health-findings/:findingId/recovery/transfer', requireRecentMfa, requirePlatformPermission('platform.notifications.delivery.manage'), async (req,res,next)=>{
  const parsed=z.object({toUserId:z.string().uuid(),note:z.string().trim().min(8).max(500)}).safeParse(req.body);
  if(!parsed.success||!z.string().uuid().safeParse(req.params.findingId).success)return res.status(400).json({error:'VALIDATION_ERROR'});
  try {
    const data=await sequelize.transaction(async transaction=>{
      const rows=await sequelize.query<any>(`SELECT id,severity,status,recovery_owner_user_id AS "recoveryOwnerUserId",recovery_completed_at AS "recoveryCompletedAt" FROM identity.notification_oncall_worker_health_findings WHERE id=:id FOR UPDATE`,{replacements:{id:req.params.findingId},type:QueryTypes.SELECT,transaction});
      const finding=rows[0];
      if(!finding)throw Object.assign(new Error('WORKER_HEALTH_FINDING_NOT_FOUND'),{statusCode:404});
      if(finding.recoveryCompletedAt||!['open','acknowledged','escalated'].includes(finding.status))throw Object.assign(new Error('RECOVERY_NOT_ACTIVE'),{statusCode:409});
      if(finding.recoveryOwnerUserId!==req.auth!.userId)throw Object.assign(new Error('ONLY_RECOVERY_OWNER_CAN_TRANSFER'),{statusCode:403});
      if(parsed.data.toUserId===req.auth!.userId)throw Object.assign(new Error('RECOVERY_TRANSFER_TARGET_MUST_DIFFER'),{statusCode:400});
      const eligible=await sequelize.query<any>(`SELECT u.id FROM identity.users u JOIN platform.platform_roles pr ON pr.user_id=u.id
        JOIN identity.role_permissions rp ON rp.role_id=pr.role_id JOIN identity.permissions pm ON pm.id=rp.permission_id AND pm.code='platform.notifications.delivery.manage'
        WHERE u.id=:target AND u.status='active' LIMIT 1`,{replacements:{target:parsed.data.toUserId},type:QueryTypes.SELECT,transaction});
      if(!eligible.length)throw Object.assign(new Error('RECOVERY_TRANSFER_TARGET_NOT_ELIGIBLE'),{statusCode:404});
      await sequelize.query(`UPDATE identity.notification_oncall_worker_health_findings SET recovery_owner_user_id=:target,recovery_claimed_at=now(),recovery_note=:note,updated_at=now() WHERE id=:id`,{replacements:{target:parsed.data.toUserId,note:parsed.data.note,id:req.params.findingId},transaction});
      await sequelize.query(`INSERT INTO identity.notification_oncall_worker_health_incident_events(finding_id,actor_user_id,event_type,note,metadata)
        VALUES(:id,:actor,'recovery_transferred',:note,jsonb_build_object('fromUserId',:actor,'toUserId',:target))`,{replacements:{id:req.params.findingId,actor:req.auth!.userId,target:parsed.data.toUserId,note:parsed.data.note},transaction});
      return {previousOwnerUserId:finding.recoveryOwnerUserId,newOwnerUserId:parsed.data.toUserId};
    });
    await writeAuditEvent({actorUserId:req.auth!.userId,eventType:'platform.notification.oncall_worker_health.recovery_transferred',entityType:'notification_oncall_worker_health_finding',entityId:req.params.findingId,request:req,metadata:{...data,note:parsed.data.note}});
    return res.json({data:{findingId:req.params.findingId,...data,transferred:true}});
  }catch(error){return next(error);}
});

platformRouter.post('/platform/notifications/on-call-worker-health-findings/:findingId/recovery/reclaim-stale', requireRecentMfa, requirePlatformPermission('platform.notifications.delivery.manage'), async (req,res,next)=>{
  const parsed=z.object({note:z.string().trim().min(8).max(500)}).safeParse(req.body);
  if(!parsed.success||!z.string().uuid().safeParse(req.params.findingId).success)return res.status(400).json({error:'VALIDATION_ERROR'});
  try {
    const data=await sequelize.transaction(async transaction=>{
      const rows=await sequelize.query<any>(`SELECT f.id,f.severity,f.status,f.recovery_owner_user_id AS "previousOwnerUserId",f.recovery_claimed_at AS "recoveryClaimedAt",f.recovery_completed_at AS "recoveryCompletedAt",p.stale_after_minutes AS "staleAfterMinutes",
        (f.recovery_claimed_at <= now()-(p.stale_after_minutes * interval '1 minute')) AS "claimIsStale"
        FROM identity.notification_oncall_worker_health_findings f JOIN identity.notification_oncall_recovery_policies p ON p.severity=f.severity
        WHERE f.id=:id FOR UPDATE OF f`,{replacements:{id:req.params.findingId},type:QueryTypes.SELECT,transaction});
      const finding=rows[0];
      if(!finding)throw Object.assign(new Error('WORKER_HEALTH_FINDING_OR_POLICY_NOT_FOUND'),{statusCode:404});
      if(finding.recoveryCompletedAt||!['open','acknowledged','escalated'].includes(finding.status))throw Object.assign(new Error('RECOVERY_NOT_ACTIVE'),{statusCode:409});
      if(!finding.previousOwnerUserId||!finding.recoveryClaimedAt)throw Object.assign(new Error('RECOVERY_NOT_CLAIMED'),{statusCode:409});
      if(!finding.claimIsStale)throw Object.assign(new Error('RECOVERY_CLAIM_NOT_STALE'),{statusCode:409});
      const eligible=await sequelize.query<any>(`SELECT u.id FROM identity.users u JOIN platform.platform_roles pr ON pr.user_id=u.id JOIN identity.role_permissions rp ON rp.role_id=pr.role_id JOIN identity.permissions pm ON pm.id=rp.permission_id AND pm.code='platform.notifications.delivery.manage' WHERE u.id=:actor AND u.status='active' LIMIT 1`,{replacements:{actor:req.auth!.userId},type:QueryTypes.SELECT,transaction});
      if(!eligible.length)throw Object.assign(new Error('RECOVERY_OPERATOR_NOT_ELIGIBLE'),{statusCode:403});
      await sequelize.query(`UPDATE identity.notification_oncall_worker_health_findings SET recovery_owner_user_id=:actor,recovery_claimed_at=now(),recovery_note=:note,updated_at=now() WHERE id=:id`,{replacements:{actor:req.auth!.userId,note:parsed.data.note,id:req.params.findingId},transaction});
      await sequelize.query(`INSERT INTO identity.notification_oncall_worker_health_incident_events(finding_id,actor_user_id,event_type,note,metadata)
        VALUES(:id,:actor,'recovery_reclaimed',:note,jsonb_build_object('previousOwnerUserId',:previousOwner,'newOwnerUserId',:actor,'staleAfterMinutes',:stale))`,{replacements:{id:req.params.findingId,actor:req.auth!.userId,previousOwner:finding.previousOwnerUserId,stale:finding.staleAfterMinutes,note:parsed.data.note},transaction});
      return {previousOwnerUserId:finding.previousOwnerUserId,staleAfterMinutes:finding.staleAfterMinutes};
    });
    await writeAuditEvent({actorUserId:req.auth!.userId,eventType:'platform.notification.oncall_worker_health.recovery_reclaimed',entityType:'notification_oncall_worker_health_finding',entityId:req.params.findingId,request:req,metadata:{...data,note:parsed.data.note}});
    return res.json({data:{findingId:req.params.findingId,...data,reclaimed:true}});
  }catch(error){return next(error);}
});


// GR-07 P161: authenticated evidence-provider governance operations.
// Permission checks use persisted platform role grants; sensitive writes require recent MFA.

const evidenceProviderHash = (value: string) => createHash('sha256').update(value).digest('hex');
const appendEvidenceProviderGovernanceEvent = async (transaction: any, providerCode: string,
  actor: {id:string;role:string}, eventType: string, details: Record<string,unknown>) => {
  const rows=await sequelize.query<any>(`SELECT sequence_no,event_hash FROM public.evidence_provider_governance_events
    WHERE provider_code=:providerCode ORDER BY sequence_no DESC LIMIT 1 FOR UPDATE`,
    {replacements:{providerCode},type:QueryTypes.SELECT,transaction});
  const previous=rows[0]??null, sequenceNo=Number(previous?.sequence_no??0)+1;
  const payload=JSON.stringify({providerCode,sequenceNo,eventType,actorId:actor.id,actorRole:actor.role,details});
  const eventHash=evidenceProviderHash(`${previous?.event_hash??''}:${payload}`);
  await sequelize.query(`INSERT INTO public.evidence_provider_governance_events
    (provider_code,sequence_no,event_type,actor_id,actor_role,details,previous_hash,event_hash)
    VALUES(:providerCode,:sequenceNo,:eventType,:actorId,:actorRole,CAST(:details AS jsonb),:previousHash,:eventHash)`,
    {replacements:{providerCode,sequenceNo,eventType,actorId:actor.id,actorRole:actor.role,
      details:JSON.stringify(details),previousHash:previous?.event_hash??null,eventHash},transaction});
};

const evidenceProviderActor = async (userId: string) => {
  const rows = await sequelize.query<any>(
    `SELECT r.code AS role_code FROM platform.platform_roles pr
      JOIN identity.roles r ON r.id=pr.role_id
     WHERE pr.user_id=:userId AND r.code IN ('platform_security','platform_operations')`,
    { replacements: { userId }, type: QueryTypes.SELECT }
  );
  return rows[0]?.role_code ? { id: userId, role: rows[0].role_code as string } : null;
};
platformRouter.get('/platform/evidence-providers/governance',
  requirePlatformPermission('platform.evidence_provider.governance.read'), async (_req,res,next)=>{
    try {
      const providers=await sequelize.query<any>(
        `SELECT provider_code,state,credential_version,production_revoked,updated_at,updated_by,
          sandbox_certificate_digest FROM public.evidence_provider_governance ORDER BY updated_at DESC`,
        {type:QueryTypes.SELECT});
      return res.json({data:{providers,productionEnabled:false}});
    } catch(e){return next(e);}
  });
platformRouter.get('/platform/evidence-providers/governance/:providerCode/audit',
  requirePlatformPermission('platform.evidence_provider.governance.read'), async (req,res,next)=>{
    try {
      const [events,approvals,rotations]=await Promise.all([
        sequelize.query<any>(`SELECT sequence_no,event_type,actor_id,actor_role,details,previous_hash,event_hash,occurred_at
          FROM public.evidence_provider_governance_events WHERE provider_code=:providerCode ORDER BY sequence_no`,
          {replacements:{providerCode:req.params.providerCode},type:QueryTypes.SELECT}),
        sequelize.query<any>(`SELECT actor_id,actor_role,decision,note,credential_version,created_at
          FROM public.evidence_provider_approvals WHERE provider_code=:providerCode ORDER BY created_at`,
          {replacements:{providerCode:req.params.providerCode},type:QueryTypes.SELECT}),
        sequelize.query<any>(`SELECT credential_version,previous_reference_fingerprint,next_reference_fingerprint,actor_id,confirmed_at
          FROM public.evidence_provider_credential_rotations WHERE provider_code=:providerCode ORDER BY credential_version`,
          {replacements:{providerCode:req.params.providerCode},type:QueryTypes.SELECT})
      ]);
      return res.json({data:{events,approvals,rotations}});
    }catch(e){return next(e);}
  });
platformRouter.post('/platform/evidence-providers/governance',
  requireRecentMfa, requirePlatformPermission('platform.evidence_provider.governance.manage'), async (req,res,next)=>{
    const parsed=z.object({providerCode:z.string().regex(/^[a-z][a-z0-9_-]{1,63}$/),
      dossier:z.object({providerName:z.string().trim().min(2).max(120),
      documentationUrl:z.string().url(),apiBaseUrl:z.string().url(),sandboxBaseUrl:z.string().url(),
      credentialReference:z.string().regex(/^secret:\/\/[a-zA-Z0-9._/-]{3,240}$/),
      authenticationDocumentation:z.string().trim().min(20).max(4000),
      operations:z.array(z.enum(['healthCheck','upload','retrieve','delete'])).min(4),
      idempotencyDocumentation:z.string().trim().min(20).max(4000),
      sandboxIsolationEvidence:z.string().trim().min(20).max(4000)}).passthrough()}).safeParse(req.body);
    if(!parsed.success)return res.status(400).json({error:'VALIDATION_ERROR'});
    const dossierValidation=validateEvidenceProviderDossier({...parsed.data.dossier,providerCode:parsed.data.providerCode,productionEnabled:false});
    if(dossierValidation.status!=='ready_for_security_review')return res.status(400).json({error:'PROVIDER_DOSSIER_INCOMPLETE',details:dossierValidation.errors});
    try {
      const actor=await evidenceProviderActor(req.auth!.userId);
      if(!actor)return res.status(403).json({error:'AUTHORIZED_PLATFORM_ACTOR_REQUIRED'});
      const {providerCode,dossier}=parsed.data;
      await sequelize.transaction(async transaction=>{
        await sequelize.query(`INSERT INTO public.evidence_provider_governance(provider_code,state,dossier,credential_reference,updated_by)
          VALUES(:providerCode,'submitted',CAST(:dossier AS jsonb),:credentialReference,:actorId)
          ON CONFLICT(provider_code) DO UPDATE SET state='submitted',dossier=EXCLUDED.dossier,
          credential_reference=EXCLUDED.credential_reference,sandbox_certificate_digest=NULL,
          production_revoked=false,updated_at=now(),updated_by=EXCLUDED.updated_by`,
          {replacements:{providerCode,dossier:JSON.stringify({...dossier,productionEnabled:false}),
            credentialReference:dossier.credentialReference,actorId:actor.id},transaction});
        await appendEvidenceProviderGovernanceEvent(transaction,providerCode,actor,'provider_dossier_submitted',{providerCode});
      });
      return res.status(201).json({data:{providerCode,state:'submitted',productionEnabled:false}});
    }catch(e){return next(e);}
  });
platformRouter.post('/platform/evidence-providers/governance/:providerCode/sandbox-certification',
  requireRecentMfa, requirePlatformPermission('platform.evidence_provider.governance.manage'), async (req,res,next)=>{
    const parsed=z.object({certificateDigest:z.string().regex(/^[a-f0-9]{64}$/),checksPassed:z.literal(true)}).safeParse(req.body);
    if(!parsed.success)return res.status(400).json({error:'VALIDATION_ERROR'});
    try {
      const actor=await evidenceProviderActor(req.auth!.userId);
      if(!actor)return res.status(403).json({error:'AUTHORIZED_PLATFORM_ACTOR_REQUIRED'});
      await sequelize.transaction(async transaction=>{
        const rows=await sequelize.query<any>(`SELECT state FROM public.evidence_provider_governance WHERE provider_code=:providerCode FOR UPDATE`,
          {replacements:{providerCode:req.params.providerCode},type:QueryTypes.SELECT,transaction});
        if(!rows.length||!['submitted','sandbox_certified','security_review'].includes(rows[0].state))
          throw Object.assign(new Error('DOSSIER_NOT_SUBMITTED'),{statusCode:409});
        await sequelize.query(`UPDATE public.evidence_provider_governance SET state='sandbox_certified',
          sandbox_certificate_digest=:digest,updated_at=now(),updated_by=:actorId WHERE provider_code=:providerCode`,
          {replacements:{digest:parsed.data.certificateDigest,actorId:actor.id,providerCode:req.params.providerCode},transaction});
        await sequelize.query(`DELETE FROM public.evidence_provider_approvals WHERE provider_code=:providerCode`,
          {replacements:{providerCode:req.params.providerCode},transaction});
        await appendEvidenceProviderGovernanceEvent(transaction,req.params.providerCode,actor,'sandbox_certification_recorded',{certificateDigest:parsed.data.certificateDigest});
      });
      return res.json({data:{providerCode:req.params.providerCode,state:'sandbox_certified',productionEnabled:false}});
    }catch(e){return next(e);}
  });
platformRouter.post('/platform/evidence-providers/governance/:providerCode/approval',
  requireRecentMfa, requirePlatformPermission('platform.evidence_provider.governance.approve'), async (req,res,next)=>{
    const parsed=z.object({decision:z.enum(['approve','reject']),note:z.string().trim().max(1000).default('')}).safeParse(req.body);
    if(!parsed.success)return res.status(400).json({error:'VALIDATION_ERROR'});
    try {
      const actor=await evidenceProviderActor(req.auth!.userId);
      if(!actor)return res.status(403).json({error:'AUTHORIZED_PLATFORM_ACTOR_REQUIRED'});
      let finalState='security_review';
      await sequelize.transaction(async transaction=>{
        const rows=await sequelize.query<any>(`SELECT state,credential_version,sandbox_certificate_digest
          FROM public.evidence_provider_governance WHERE provider_code=:providerCode FOR UPDATE`,
          {replacements:{providerCode:req.params.providerCode},type:QueryTypes.SELECT,transaction});
        const provider=rows[0];
        if(!provider||!['sandbox_certified','security_review'].includes(provider.state)||!provider.sandbox_certificate_digest)
          throw Object.assign(new Error('SANDBOX_CERTIFICATION_REQUIRED'),{statusCode:409});
        const approvals=await sequelize.query<any>(`SELECT actor_id,actor_role FROM public.evidence_provider_approvals
          WHERE provider_code=:providerCode AND credential_version=:version`,
          {replacements:{providerCode:req.params.providerCode,version:provider.credential_version},type:QueryTypes.SELECT,transaction});
        if(approvals.some((x:any)=>x.actor_id===actor.id||x.actor_role===actor.role))
          throw Object.assign(new Error('DUPLICATE_APPROVER'),{statusCode:409});
        await sequelize.query(`INSERT INTO public.evidence_provider_approvals(provider_code,actor_id,actor_role,decision,note,credential_version)
          VALUES(:providerCode,:actorId,:actorRole,:decision,:note,:version)`,
          {replacements:{providerCode:req.params.providerCode,actorId:actor.id,actorRole:actor.role,
            decision:parsed.data.decision,note:parsed.data.note,version:provider.credential_version},transaction});
        finalState=parsed.data.decision==='reject'?'rejected':
          (approvals.length===1?'production_approved':'security_review');
        await sequelize.query(`UPDATE public.evidence_provider_governance SET state=:state,updated_at=now(),updated_by=:actorId
          WHERE provider_code=:providerCode`,{replacements:{state:finalState,actorId:actor.id,providerCode:req.params.providerCode},transaction});
        await appendEvidenceProviderGovernanceEvent(transaction,req.params.providerCode,actor,parsed.data.decision==='approve'?'production_approval_granted':'production_approval_rejected',{decision:parsed.data.decision,state:finalState,note:parsed.data.note});
      });
      return res.json({data:{providerCode:req.params.providerCode,state:finalState,productionEnabled:false}});
    }catch(e){return next(e);}
  });

platformRouter.post('/platform/evidence-providers/governance/:providerCode/credential-rotation',
  requireRecentMfa, requirePlatformPermission('platform.evidence_provider.governance.manage'), async (req,res,next)=>{
    const parsed=z.object({nextCredentialReference:z.string().regex(/^secret:\/\/[a-zA-Z0-9._/-]{3,240}$/),confirmed:z.literal(true)}).safeParse(req.body);
    if(!parsed.success)return res.status(400).json({error:'VALIDATION_ERROR'});
    try {
      const actor=await evidenceProviderActor(req.auth!.userId);
      if(!actor)return res.status(403).json({error:'AUTHORIZED_PLATFORM_ACTOR_REQUIRED'});
      let version=0;
      await sequelize.transaction(async transaction=>{
        const rows=await sequelize.query<any>(`SELECT credential_reference,credential_version,state FROM public.evidence_provider_governance
          WHERE provider_code=:providerCode FOR UPDATE`,{replacements:{providerCode:req.params.providerCode},type:QueryTypes.SELECT,transaction});
        const provider=rows[0];
        if(!provider||!['submitted','sandbox_certified','security_review','production_approved'].includes(provider.state))
          throw Object.assign(new Error('PROVIDER_NOT_ROTATABLE'),{statusCode:409});
        if(provider.credential_reference===parsed.data.nextCredentialReference)
          throw Object.assign(new Error('CREDENTIAL_REFERENCE_UNCHANGED'),{statusCode:409});
        version=Number(provider.credential_version)+1;
        await sequelize.query(`INSERT INTO public.evidence_provider_credential_rotations
          (provider_code,credential_version,previous_reference_fingerprint,next_reference_fingerprint,actor_id)
          VALUES(:providerCode,:version,:previousFingerprint,:nextFingerprint,:actorId)`,
          {replacements:{providerCode:req.params.providerCode,version,previousFingerprint:evidenceProviderHash(provider.credential_reference),
            nextFingerprint:evidenceProviderHash(parsed.data.nextCredentialReference),actorId:actor.id},transaction});
        await sequelize.query(`UPDATE public.evidence_provider_governance SET credential_reference=:next,
          credential_version=:version,state=CASE WHEN state='production_approved' THEN 'security_review' ELSE state END,
          updated_at=now(),updated_by=:actorId WHERE provider_code=:providerCode`,
          {replacements:{providerCode:req.params.providerCode,next:parsed.data.nextCredentialReference,version,actorId:actor.id},transaction});
        await sequelize.query(`DELETE FROM public.evidence_provider_approvals WHERE provider_code=:providerCode`,
          {replacements:{providerCode:req.params.providerCode},transaction});
        await appendEvidenceProviderGovernanceEvent(transaction,req.params.providerCode,actor,'credential_rotation_completed',{credentialVersion:version});
      });
      return res.json({data:{providerCode:req.params.providerCode,credentialVersion:version,approvalsInvalidated:true,productionEnabled:false}});
    }catch(e){return next(e);}
  });

platformRouter.post('/platform/evidence-providers/governance/:providerCode/revoke',
  requireRecentMfa, requirePlatformPermission('platform.evidence_provider.governance.revoke'), async (req,res,next)=>{
    const parsed=z.object({reason:z.string().trim().min(8).max(1000)}).safeParse(req.body);
    if(!parsed.success)return res.status(400).json({error:'VALIDATION_ERROR'});
    try {
      const actor=await evidenceProviderActor(req.auth!.userId);
      if(!actor)return res.status(403).json({error:'AUTHORIZED_PLATFORM_ACTOR_REQUIRED'});
      await sequelize.transaction(async transaction=>{
        const providerRows=await sequelize.query<any>(`SELECT provider_code FROM public.evidence_provider_governance WHERE provider_code=:providerCode FOR UPDATE`,
          {replacements:{providerCode:req.params.providerCode},type:QueryTypes.SELECT,transaction});
        if(!providerRows.length)throw Object.assign(new Error('EVIDENCE_PROVIDER_NOT_FOUND'),{statusCode:404});
        await sequelize.query(`UPDATE public.evidence_provider_governance SET state='revoked',production_revoked=true,
          updated_at=now(),updated_by=:actorId WHERE provider_code=:providerCode`,
          {replacements:{providerCode:req.params.providerCode,actorId:actor.id},transaction});
        await sequelize.query(`DELETE FROM public.evidence_provider_approvals WHERE provider_code=:providerCode`,
          {replacements:{providerCode:req.params.providerCode},transaction});
        await appendEvidenceProviderGovernanceEvent(transaction,req.params.providerCode,actor,'production_access_revoked',{reason:parsed.data.reason});
      });
      return res.json({data:{providerCode:req.params.providerCode,state:'revoked',productionEnabled:false}});
    }catch(e){return next(e);}
  });


async function auditRecoveryRead(req: any, action: string, metadata: Record<string,unknown> = {}) {
 await sequelize.query(`INSERT INTO commerce.commerce_worker_recovery_access_audit(actor_user_id,action,metadata)
  VALUES(:actor,:action,CAST(:metadata AS jsonb))`,
  {replacements:{actor:req.auth!.userId,action,metadata:JSON.stringify(metadata)}});
}

platformRouter.get('/platform/commerce/dispute-recovery/incidents', requirePlatformPermission('platform.commerce.dispute_recovery.incidents.read'), async(req,res,next)=>{
  const parsed=z.object({status:z.enum(['open','acknowledged','resolved']).optional(),severity:z.enum(['info','warning','critical']).optional(),actionRequired:z.enum(['true','false']).optional(),assigneeUserId:z.string().uuid().optional(),overdueOnly:z.enum(['true','false']).optional(),limit:z.coerce.number().int().min(1).max(200).default(50)}).safeParse(req.query);
  if(!parsed.success)return res.status(400).json({error:'VALIDATION_ERROR',details:parsed.error.flatten()});
  try{
    const replacements={...parsed.data,actionRequired:parsed.data.actionRequired===undefined?null:parsed.data.actionRequired==='true',assigneeUserId:parsed.data.assigneeUserId??null,overdueOnly:parsed.data.overdueOnly==='true'};
    const data=await sequelize.transaction(async transaction=>{
      const incidents=await sequelize.query<any>(`SELECT id,worker_key AS "workerKey",failure_scope AS "failureScope",failure_code AS "failureCode",failure_class AS "failureClass",severity,action_required AS "actionRequired",status,first_seen_at AS "firstSeenAt",last_seen_at AS "lastSeenAt",occurrences,last_poll_id AS "lastPollId",last_error_summary AS "lastErrorSummary",assigned_to AS "assignedTo",assigned_at AS "assignedAt",assignment_note AS "assignmentNote",sla_due_at AS "slaDueAt",CASE WHEN status IN ('open','acknowledged') AND sla_due_at<=now() THEN 'breached' WHEN status IN ('open','acknowledged') THEN 'within_sla' ELSE 'closed' END AS "slaStatus",acknowledged_at AS "acknowledgedAt",acknowledged_by AS "acknowledgedBy",resolved_at AS "resolvedAt",resolved_by AS "resolvedBy"
       FROM commerce.commerce_worker_failure_incidents
       WHERE (:status IS NULL OR status=:status) AND (:severity IS NULL OR severity=:severity) AND (:actionRequired IS NULL OR action_required=:actionRequired) AND (:assigneeUserId IS NULL OR assigned_to=:assigneeUserId) AND (NOT :overdueOnly OR (status IN ('open','acknowledged') AND sla_due_at<=now()))
       ORDER BY CASE status WHEN 'open' THEN 0 WHEN 'acknowledged' THEN 1 ELSE 2 END,CASE severity WHEN 'critical' THEN 0 WHEN 'warning' THEN 1 ELSE 2 END,last_seen_at DESC
       LIMIT :limit`,{replacements,type:QueryTypes.SELECT,transaction});
      const counts=await sequelize.query<any>(`SELECT count(*) FILTER(WHERE status='open')::int AS "open",count(*) FILTER(WHERE status='acknowledged')::int AS "acknowledged",count(*) FILTER(WHERE status='resolved')::int AS "resolved",count(*) FILTER(WHERE status IN ('open','acknowledged') AND severity='critical')::int AS "activeCritical",count(*) FILTER(WHERE status IN ('open','acknowledged') AND action_required)::int AS "activeActionRequired" FROM commerce.commerce_worker_failure_incidents`,{type:QueryTypes.SELECT,transaction});
      return {incidents,summary:counts[0]??{open:0,acknowledged:0,resolved:0,activeCritical:0,activeActionRequired:0},limit:parsed.data.limit};
    });
    await auditRecoveryRead(req,'incident_list',{filters:parsed.data,resultCount:data.incidents.length});
    return res.json({data});
  }catch(error){return next(error);}
});

platformRouter.post('/platform/commerce/dispute-recovery/incidents/:incidentId/acknowledge', requireRecentMfa, requirePlatformPermission('platform.commerce.dispute_recovery.incidents.manage'), async(req,res,next)=>{
 const parsed=z.object({reason:z.string().trim().min(8).max(500)}).strict().safeParse(req.body);
 if(!parsed.success||!z.string().uuid().safeParse(req.params.incidentId).success)return res.status(400).json({error:'VALIDATION_ERROR'});
 try{
  const data=await sequelize.transaction(async transaction=>{
   const rows=await sequelize.query<any>(`UPDATE commerce.commerce_worker_failure_incidents SET status='acknowledged',acknowledged_at=COALESCE(acknowledged_at,now()),acknowledged_by=COALESCE(acknowledged_by,:actor),resolved_at=NULL,resolved_by=NULL,updated_at=now() WHERE id=:id AND status IN ('open','acknowledged') RETURNING id,status,acknowledged_at AS "acknowledgedAt",acknowledged_by AS "acknowledgedBy"`,{replacements:{id:req.params.incidentId,actor:req.auth!.userId},type:QueryTypes.SELECT,transaction});
   if(!rows.length)throw Object.assign(new Error('RECOVERY_INCIDENT_NOT_FOUND_OR_RESOLVED'),{statusCode:409});
   return rows[0];
  });
  await writeAuditEvent({actorUserId:req.auth!.userId,eventType:'platform.commerce.dispute_recovery.incident.acknowledged',entityType:'commerce_worker_failure_incident',entityId:req.params.incidentId,request:req,metadata:{reason:parsed.data.reason}});
  return res.json({data});
 }catch(error){return next(error);}
});
platformRouter.post('/platform/commerce/dispute-recovery/incidents/:incidentId/resolve', requireRecentMfa, requirePlatformPermission('platform.commerce.dispute_recovery.incidents.manage'), async(req,res,next)=>{
 const parsed=z.object({reason:z.string().trim().min(8).max(500)}).strict().safeParse(req.body);
 if(!parsed.success||!z.string().uuid().safeParse(req.params.incidentId).success)return res.status(400).json({error:'VALIDATION_ERROR'});
 try{
  const data=await sequelize.transaction(async transaction=>{
   const rows=await sequelize.query<any>(`UPDATE commerce.commerce_worker_failure_incidents SET status='resolved',resolved_at=now(),resolved_by=:actor,updated_at=now() WHERE id=:id AND status IN ('open','acknowledged') RETURNING id,status,resolved_at AS "resolvedAt",resolved_by AS "resolvedBy"`,{replacements:{id:req.params.incidentId,actor:req.auth!.userId},type:QueryTypes.SELECT,transaction});
   if(!rows.length)throw Object.assign(new Error('RECOVERY_INCIDENT_NOT_FOUND_OR_RESOLVED'),{statusCode:409});
   return rows[0];
  });
  await writeAuditEvent({actorUserId:req.auth!.userId,eventType:'platform.commerce.dispute_recovery.incident.resolved',entityType:'commerce_worker_failure_incident',entityId:req.params.incidentId,request:req,metadata:{reason:parsed.data.reason}});
  return res.json({data});
 }catch(error){return next(error);}
});

platformRouter.get('/platform/commerce/dispute-recovery/incidents/:incidentId/history', requirePlatformPermission('platform.commerce.dispute_recovery.incidents.read'), async(req,res,next)=>{
 const parsed=z.object({limit:z.coerce.number().int().min(1).max(100).default(50)}).safeParse(req.query);
 if(!parsed.success||!z.string().uuid().safeParse(req.params.incidentId).success)return res.status(400).json({error:'VALIDATION_ERROR'});
 try{
  const incident=await sequelize.query<any>(`SELECT worker_key AS "workerKey",failure_scope AS "failureScope",failure_code AS "failureCode" FROM commerce.commerce_worker_failure_incidents WHERE id=:id`,{replacements:{id:req.params.incidentId},type:QueryTypes.SELECT});
  if(!incident.length)return res.status(404).json({error:'RECOVERY_INCIDENT_NOT_FOUND'});
  const history=await sequelize.query<any>(`SELECT id,poll_id AS "pollId",failure_code AS "failureCode",failure_class AS "failureClass",severity,action_required AS "actionRequired",occurrences,error_summary AS "errorSummary",details,created_at AS "createdAt" FROM commerce.commerce_worker_failure_events WHERE worker_key=:workerKey AND failure_scope=:failureScope AND failure_code=:failureCode ORDER BY created_at DESC,id DESC LIMIT :limit`,{replacements:{...incident[0],limit:parsed.data.limit},type:QueryTypes.SELECT});
  await auditRecoveryRead(req,'incident_history',{incidentId:req.params.incidentId,resultCount:history.length});
  return res.json({data:{incidentId:req.params.incidentId,history,limit:parsed.data.limit}});
 }catch(error){return next(error);}
});

platformRouter.post('/platform/commerce/dispute-recovery/incidents/:incidentId/assign', requireRecentMfa, requirePlatformPermission('platform.commerce.dispute_recovery.incidents.manage'), async(req,res,next)=>{
 const parsed=z.object({assigneeUserId:z.string().uuid(),reason:z.string().trim().min(8).max(500)}).strict().safeParse(req.body);
 if(!parsed.success||!z.string().uuid().safeParse(req.params.incidentId).success)return res.status(400).json({error:'VALIDATION_ERROR'});
 try{
  const data=await sequelize.transaction(async transaction=>{
   const users=await sequelize.query<any>(`SELECT id FROM identity.users WHERE id=:userId AND status='active'`,{replacements:{userId:parsed.data.assigneeUserId},type:QueryTypes.SELECT,transaction});
   if(!users.length)throw Object.assign(new Error('ACTIVE_PLATFORM_ASSIGNEE_NOT_FOUND'),{statusCode:404});
   const rows=await sequelize.query<any>(`UPDATE commerce.commerce_worker_failure_incidents SET assigned_to=:assignee,assigned_at=now(),assigned_by=:actor,assignment_note=:reason,updated_at=now() WHERE id=:id AND status IN ('open','acknowledged') RETURNING id,status,assigned_to AS "assignedTo",assigned_at AS "assignedAt",assigned_by AS "assignedBy",assignment_note AS "assignmentNote"`,{replacements:{assignee:parsed.data.assigneeUserId,actor:req.auth!.userId,reason:parsed.data.reason,id:req.params.incidentId},type:QueryTypes.SELECT,transaction});
   if(!rows.length)throw Object.assign(new Error('RECOVERY_INCIDENT_NOT_FOUND_OR_RESOLVED'),{statusCode:409});
   return rows[0];
  });
  await writeAuditEvent({actorUserId:req.auth!.userId,eventType:'platform.commerce.dispute_recovery.incident.assigned',entityType:'commerce_worker_failure_incident',entityId:req.params.incidentId,request:req,metadata:{assigneeUserId:parsed.data.assigneeUserId,reason:parsed.data.reason}});
  return res.json({data});
 }catch(error){return next(error);}
});

platformRouter.get('/platform/commerce/dispute-recovery/incidents/:incidentId/playbook', requirePlatformPermission('platform.commerce.dispute_recovery.incidents.read'), async(req,res,next)=>{
 if(!z.string().uuid().safeParse(req.params.incidentId).success)return res.status(400).json({error:'VALIDATION_ERROR'});
 try{
  const rows=await sequelize.query<any>(`SELECT i.id AS "incidentId",i.failure_code AS "failureCode",p.title,p.diagnosis,p.safe_steps AS "safeSteps",p.escalation_condition AS "escalationCondition",p.owner_role AS "ownerRole",p.version
   FROM commerce.commerce_worker_failure_incidents i
   LEFT JOIN commerce.commerce_worker_recovery_playbooks p ON p.failure_code=i.failure_code AND p.enabled=true
   WHERE i.id=:id`,{replacements:{id:req.params.incidentId},type:QueryTypes.SELECT});
  if(!rows.length)return res.status(404).json({error:'RECOVERY_INCIDENT_NOT_FOUND'});
  await auditRecoveryRead(req,'incident_playbook',{incidentId:req.params.incidentId,available:Boolean(rows[0].title)});
  return res.json({data:{...rows[0],available:Boolean(rows[0].title)}});
 }catch(error){return next(error);}
});

platformRouter.post('/platform/commerce/dispute-recovery/incidents/:incidentId/verify', requireRecentMfa, requirePlatformPermission('platform.commerce.dispute_recovery.incidents.manage'), async(req,res,next)=>{
 const parsed=z.object({outcome:z.enum(['passed','failed']),evidenceReference:z.string().trim().min(8).max(500),notes:z.string().trim().min(8).max(1000)}).strict().safeParse(req.body);
 if(!parsed.success||!z.string().uuid().safeParse(req.params.incidentId).success)return res.status(400).json({error:'VALIDATION_ERROR'});
 try{
  const data=await sequelize.transaction(async transaction=>{
   const rows=await sequelize.query<any>(`SELECT id,status FROM commerce.commerce_worker_failure_incidents WHERE id=:id FOR UPDATE`,{replacements:{id:req.params.incidentId},type:QueryTypes.SELECT,transaction});
   if(!rows.length)throw Object.assign(new Error('RECOVERY_INCIDENT_NOT_FOUND'),{statusCode:404});
   if(rows[0].status!=='resolved')throw Object.assign(new Error('RECOVERY_INCIDENT_MUST_BE_RESOLVED_BEFORE_VERIFICATION'),{statusCode:409});
   const result=await sequelize.query<any>(`INSERT INTO commerce.commerce_worker_recovery_verifications(incident_id,outcome,evidence_reference,notes,verified_by)
    VALUES(:id,:outcome,:evidence,:notes,:actor) RETURNING id,incident_id AS "incidentId",outcome,evidence_reference AS "evidenceReference",notes,verified_by AS "verifiedBy",created_at AS "createdAt"`,
    {replacements:{id:req.params.incidentId,outcome:parsed.data.outcome,evidence:parsed.data.evidenceReference,notes:parsed.data.notes,actor:req.auth!.userId},type:QueryTypes.SELECT,transaction});
   if(parsed.data.outcome==='failed')await sequelize.query(`UPDATE commerce.commerce_worker_failure_incidents SET status='open',resolved_at=NULL,resolved_by=NULL,first_seen_at=now(),last_seen_at=now(),updated_at=now() WHERE id=:id`,{replacements:{id:req.params.incidentId},transaction});
   return result[0];
  });
  await writeAuditEvent({actorUserId:req.auth!.userId,eventType:'platform.commerce.dispute_recovery.incident.verified',entityType:'commerce_worker_failure_incident',entityId:req.params.incidentId,request:req,metadata:{outcome:parsed.data.outcome,evidenceReference:parsed.data.evidenceReference,notes:parsed.data.notes}});
  return res.json({data});
 }catch(error){return next(error);}
});

platformRouter.get('/platform/commerce/dispute-recovery/analytics', requirePlatformPermission('platform.commerce.dispute_recovery.incidents.read'), async(req,res,next)=>{
 const parsed=z.object({days:z.coerce.number().int().min(7).max(90).default(30)}).safeParse(req.query);
 if(!parsed.success)return res.status(400).json({error:'VALIDATION_ERROR',details:parsed.error.flatten()});
 try{
  const [summary,bySeverity,daily,byCode]=await Promise.all([
   sequelize.query<any>(`SELECT count(*)::int AS total,count(*) FILTER(WHERE status='open')::int AS open,count(*) FILTER(WHERE status='acknowledged')::int AS acknowledged,count(*) FILTER(WHERE status='resolved')::int AS resolved,count(*) FILTER(WHERE sla_due_at<=now() AND status IN ('open','acknowledged'))::int AS overdue,count(*) FILTER(WHERE action_required AND status IN ('open','acknowledged'))::int AS action_required FROM commerce.commerce_worker_failure_incidents WHERE created_at>=now()-make_interval(days=>:days)`,{replacements:{days:parsed.data.days},type:QueryTypes.SELECT}),
   sequelize.query<any>(`SELECT severity,count(*)::int AS incidents,count(*) FILTER(WHERE status IN ('open','acknowledged'))::int AS active,count(*) FILTER(WHERE sla_due_at<=now() AND status IN ('open','acknowledged'))::int AS overdue FROM commerce.commerce_worker_failure_incidents WHERE created_at>=now()-make_interval(days=>:days) GROUP BY severity ORDER BY CASE severity WHEN 'critical' THEN 0 WHEN 'warning' THEN 1 ELSE 2 END`,{replacements:{days:parsed.data.days},type:QueryTypes.SELECT}),
   sequelize.query<any>(`SELECT date_trunc('day',created_at)::date::text AS day,count(*)::int AS created,count(*) FILTER(WHERE status='resolved')::int AS resolved FROM commerce.commerce_worker_failure_incidents WHERE created_at>=now()-make_interval(days=>:days) GROUP BY 1 ORDER BY 1`,{replacements:{days:parsed.data.days},type:QueryTypes.SELECT}),
   sequelize.query<any>(`SELECT failure_code AS "failureCode",count(*)::int AS incidents,count(*) FILTER(WHERE status IN ('open','acknowledged'))::int AS active,count(*) FILTER(WHERE action_required)::int AS action_required FROM commerce.commerce_worker_failure_incidents WHERE created_at>=now()-make_interval(days=>:days) GROUP BY failure_code ORDER BY active DESC,incidents DESC LIMIT 20`,{replacements:{days:parsed.data.days},type:QueryTypes.SELECT})
  ]);
  await auditRecoveryRead(req,'incident_analytics',{windowDays:parsed.data.days});
  return res.json({data:{windowDays:parsed.data.days,summary:summary[0]??{},bySeverity,daily,byCode}});
 }catch(error){return next(error);}
});

 
platformRouter.get('/platform/commerce/dispute-recovery/access-audit', requirePlatformPermission('platform.commerce.dispute_recovery.incidents.read'), async(req,res,next)=>{
 const parsed=z.object({
  actorUserId:z.string().trim().min(1).max(160).optional(),
  action:z.enum(['incident_list','incident_history','incident_playbook','incident_analytics','access_audit_list']).optional(),
  days:z.coerce.number().int().min(1).max(365).default(30),
  limit:z.coerce.number().int().min(1).max(200).default(50),
  offset:z.coerce.number().int().min(0).max(10000).default(0)
 }).strict().safeParse(req.query);
 if(!parsed.success)return res.status(400).json({error:'VALIDATION_ERROR',details:parsed.error.flatten()});
 try{
  const replacements={actorUserId:parsed.data.actorUserId??null,action:parsed.data.action??null,days:parsed.data.days,limit:parsed.data.limit,offset:parsed.data.offset};
  const [rows,count]=await Promise.all([
   sequelize.query<any>(`SELECT id,actor_user_id AS "actorUserId",action,metadata,created_at AS "createdAt"
    FROM commerce.commerce_worker_recovery_access_audit
    WHERE created_at>=now()-make_interval(days=>:days)
      AND (:actorUserId IS NULL OR actor_user_id=:actorUserId)
      AND (:action IS NULL OR action=:action)
    ORDER BY created_at DESC,id DESC LIMIT :limit OFFSET :offset`,
    {replacements,type:QueryTypes.SELECT}),
   sequelize.query<any>(`SELECT count(*)::int AS total
    FROM commerce.commerce_worker_recovery_access_audit
    WHERE created_at>=now()-make_interval(days=>:days)
      AND (:actorUserId IS NULL OR actor_user_id=:actorUserId)
      AND (:action IS NULL OR action=:action)`,
    {replacements,type:QueryTypes.SELECT})
  ]);
  await auditRecoveryRead(req,'access_audit_list',{filters:{actorUserId:parsed.data.actorUserId??null,action:parsed.data.action??null,days:parsed.data.days,limit:parsed.data.limit,offset:parsed.data.offset},resultCount:rows.length});
  return res.json({data:{entries:rows,total:count[0]?.total??0,days:parsed.data.days,limit:parsed.data.limit,offset:parsed.data.offset}});
 }catch(error){return next(error);}
});


platformRouter.get("/platform/marketplace/delivery-manual-releases",requirePlatformPermission("platform.marketplace.delivery.release.request"),async(req,res,next)=>{
 try{
  const parsed=z.object({status:z.enum(["pending","approved","all"]).default("pending")}).strict().safeParse(req.query);
  if(!parsed.success)return res.status(400).json({error:"VALIDATION_ERROR"});
  return res.json({data:await listMarketplaceDeliveryManualReleaseRequests(parsed.data.status)});
 }catch(error){return next(error);}
});
platformRouter.post("/platform/marketplace/delivery-manual-releases",requireRecentMfa,requirePlatformPermission("platform.marketplace.delivery.release.request"),async(req,res,next)=>{
 try{
  const parsed=z.object({parentUserId:z.string().uuid(),parentOrderId:z.string().uuid(),reason:z.string().trim().min(10).max(500)}).strict().safeParse(req.body);
  if(!parsed.success)return res.status(400).json({error:"VALIDATION_ERROR",details:parsed.error.flatten()});
  const data=await requestMarketplaceDeliveryManualRelease({...parsed.data,actorUserId:req.auth!.userId});
  await writeAuditEvent({actorUserId:req.auth!.userId,eventType:"platform.marketplace.delivery.manual_release.requested",entityType:"marketplace_delivery_run",entityId:data.runId,request:req,metadata:{requestId:data.id,proofHash:data.proofHash,reason:parsed.data.reason}});
  return res.status(201).json({data});
 }catch(error){return next(error);}
});
platformRouter.post("/platform/marketplace/delivery-manual-releases/:requestId/approve",requireRecentMfa,requirePlatformPermission("platform.marketplace.delivery.release.approve"),async(req,res,next)=>{
 try{
  const parsed=z.object({approvalNote:z.string().trim().min(10).max(500)}).strict().safeParse(req.body),id=z.string().uuid().safeParse(req.params.requestId);
  if(!parsed.success||!id.success)return res.status(400).json({error:"VALIDATION_ERROR",details:parsed.success?undefined:parsed.error.flatten()});
  const data=await approveMarketplaceDeliveryManualRelease({requestId:id.data,actorUserId:req.auth!.userId,approvalNote:parsed.data.approvalNote});
  await writeAuditEvent({actorUserId:req.auth!.userId,eventType:"platform.marketplace.delivery.manual_release.approved",entityType:"marketplace_delivery_run",entityId:data.runId,request:req,metadata:{requestId:data.requestId,proofHash:data.proofHash,approvalNote:parsed.data.approvalNote}});
  return res.json({data});
 }catch(error){return next(error);}
});
