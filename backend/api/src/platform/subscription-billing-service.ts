import { createHash } from "node:crypto";
import { QueryTypes, type Transaction } from "sequelize";
import { sequelize } from "../db/index.js";
import { applyScheduledSubscriptionPlanChanges } from "./subscription-plan-change-service.js";

const DAY_MS=86400000;
function fail(code:string,statusCode=409):never{throw Object.assign(new Error(code),{statusCode});}
function safeErrorCode(error:unknown){const message=error instanceof Error?error.message:"";return /^[A-Z][A-Z0-9_]{2,79}$/.test(message)?message:"RENEWAL_INVOICE_FAILED";}
function addUtcPeriod(start:Date,interval:"monthly"|"yearly"){
 const result=new Date(start),day=result.getUTCDate();
 result.setUTCDate(1);
 if(interval==="monthly")result.setUTCMonth(result.getUTCMonth()+1);
 else result.setUTCFullYear(result.getUTCFullYear()+1);
 const lastDay=new Date(Date.UTC(result.getUTCFullYear(),result.getUTCMonth()+1,0)).getUTCDate();
 result.setUTCDate(Math.min(day,lastDay));
 return result;
}
export function calculateNextBillingPeriod(currentPeriodEnd:Date,interval:"monthly"|"yearly"){
 const from=new Date(currentPeriodEnd);
 return {from,to:addUtcPeriod(from,interval)};
}
export function classifySubscriptionReminder(dueAt:Date,graceEndsAt:Date|null,now:Date){
 const days=(dueAt.getTime()-now.getTime())/DAY_MS;
 if(graceEndsAt){
  const graceDays=(graceEndsAt.getTime()-now.getTime())/DAY_MS;
  if(graceDays>=0&&graceDays<=1)return "grace_ending_1d";
 }
 if(days>2&&days<=3)return "invoice_due_3d";
 if(days>0&&days<=1/24)return "invoice_due_today";
 if(days>1/24&&days<=1)return "invoice_due_1d";
 if(days<=-1&&days>-2)return "invoice_past_due_1d";
 if(days<=-3&&days>-4)return "invoice_past_due_3d";
 return null;
}

type NoticeInput={
 tenantId:string;subscriptionId:string;invoiceId?:string|null;stage:string;templateCode:string;
 actorUserId?:string|null;payload:Record<string,unknown>;
};
export async function enqueueSubscriptionBillingNoticeInTransaction(transaction:Transaction,input:NoticeInput){
 await sequelize.query("SELECT set_config('app.tenant_id',:tenantId,true)",{replacements:{tenantId:input.tenantId},transaction});
 const recipients=await sequelize.query<any>(`SELECT DISTINCT u.id user_id,u.email destination
  FROM tenant.tenant_roles tr JOIN identity.roles r ON r.id=tr.role_id
  JOIN tenant.tenant_memberships m ON m.tenant_id=tr.tenant_id AND m.user_id=tr.user_id AND m.status='active'
  JOIN identity.users u ON u.id=tr.user_id
  WHERE tr.tenant_id=:tenantId AND r.code='tenant-owner' AND u.status='active' AND u.email IS NOT NULL
  ORDER BY u.id`,{replacements:{tenantId:input.tenantId},type:QueryTypes.SELECT,transaction});
 const eventKey=`subscription:${input.subscriptionId}:${input.invoiceId??"none"}:${input.stage}`;
 const event=await sequelize.query<any>(`INSERT INTO platform.subscription_billing_events
  (tenant_id,subscription_id,invoice_id,event_type,idempotency_key,recipient_count,payload,actor_user_id)
  VALUES(:tenantId,:subscriptionId,:invoiceId,:eventType,:key,:recipientCount,CAST(:payload AS jsonb),:actor)
  ON CONFLICT(idempotency_key) DO NOTHING RETURNING id`,
  {replacements:{tenantId:input.tenantId,subscriptionId:input.subscriptionId,invoiceId:input.invoiceId??null,
   eventType:input.stage,key:eventKey,recipientCount:recipients.length,payload:JSON.stringify(input.payload),actor:input.actorUserId??null},
   type:QueryTypes.SELECT,transaction});
 if(!event.length)return {queued:0,replayed:true,recipients:recipients.length};
 let queued=0;
 for(const recipient of recipients){
  const key=`sb:${createHash("sha256").update(`${eventKey}:${recipient.user_id}`).digest("hex")}`;
  const rows=await sequelize.query<any>(`INSERT INTO identity.notification_outbox
   (tenant_id,user_id,channel,template_code,destination,payload,idempotency_key)
   VALUES(:tenantId,:userId,'email',:template,:destination,CAST(:payload AS jsonb),:key)
   ON CONFLICT(idempotency_key) WHERE idempotency_key IS NOT NULL DO NOTHING RETURNING id`,
   {replacements:{tenantId:input.tenantId,userId:recipient.user_id,template:input.templateCode,
    destination:recipient.destination,key,payload:JSON.stringify({...input.payload,eventType:input.stage})},
    type:QueryTypes.SELECT,transaction});
  queued+=rows.length;
 }
 return {queued,replayed:false,recipients:recipients.length};
}

export async function getSubscriptionBillingPreferences(tenantId:string){
 const rows=await sequelize.query<any>(`SELECT s.id subscription_id,
  COALESCE(p.auto_renew,true) auto_renew,COALESCE(p.renewal_notice_days,7)::int renewal_notice_days,
  COALESCE(p.grace_period_days,7)::int grace_period_days,s.cancel_at_period_end,
  s.current_period_end,s.status
  FROM platform.tenant_subscriptions s LEFT JOIN platform.subscription_billing_preferences p
   ON p.subscription_id=s.id AND p.tenant_id=s.tenant_id
  WHERE s.tenant_id=:tenantId AND s.status IN ('trialing','active','past_due','suspended')
  ORDER BY s.created_at DESC LIMIT 1`,{replacements:{tenantId},type:QueryTypes.SELECT});
 if(!rows.length)fail("SUBSCRIPTION_NOT_FOUND",404);
 return rows[0];
}
export async function setSubscriptionBillingPreferences(input:{
 tenantId:string;actorUserId:string;autoRenew:boolean;renewalNoticeDays:number;gracePeriodDays:number;
}){
 if(!Number.isInteger(input.renewalNoticeDays)||input.renewalNoticeDays<1||input.renewalNoticeDays>30||
    !Number.isInteger(input.gracePeriodDays)||input.gracePeriodDays<1||input.gracePeriodDays>30)fail("INVALID_BILLING_PREFERENCES",400);
 return sequelize.transaction(async transaction=>{
  const rows=await sequelize.query<any>(`SELECT id FROM platform.tenant_subscriptions
   WHERE tenant_id=:tenantId AND status IN ('trialing','active','past_due') ORDER BY created_at DESC LIMIT 1 FOR UPDATE`,
   {replacements:{tenantId:input.tenantId},type:QueryTypes.SELECT,transaction});
  if(!rows.length)fail("SUBSCRIPTION_NOT_FOUND",404);
  const subscriptionId=rows[0].id;
  const saved=await sequelize.query<any>(`INSERT INTO platform.subscription_billing_preferences
   (tenant_id,subscription_id,auto_renew,renewal_notice_days,grace_period_days,updated_by)
   VALUES(:tenantId,:subscriptionId,:autoRenew,:noticeDays,:graceDays,:actor)
   ON CONFLICT(tenant_id,subscription_id) DO UPDATE SET auto_renew=EXCLUDED.auto_renew,
   renewal_notice_days=EXCLUDED.renewal_notice_days,grace_period_days=EXCLUDED.grace_period_days,
   updated_by=EXCLUDED.updated_by,updated_at=now()
   RETURNING auto_renew,renewal_notice_days,grace_period_days`,
   {replacements:{tenantId:input.tenantId,subscriptionId,autoRenew:input.autoRenew,
    noticeDays:input.renewalNoticeDays,graceDays:input.gracePeriodDays,actor:input.actorUserId},
    type:QueryTypes.SELECT,transaction});
  await sequelize.query(`UPDATE platform.tenant_subscriptions SET cancel_at_period_end=:cancel,updated_at=now(),updated_by=:actor
   WHERE id=:id`,{replacements:{cancel:!input.autoRenew,actor:input.actorUserId,id:subscriptionId},transaction});
  await sequelize.query(`INSERT INTO platform.audit_events(actor_user_id,tenant_id,event_type,entity_type,entity_id,metadata)
   VALUES(:actor,:tenantId,'subscription.billing_preferences_updated','tenant_subscription',:id,CAST(:meta AS jsonb))`,
   {replacements:{actor:input.actorUserId,tenantId:input.tenantId,id:subscriptionId,
    meta:JSON.stringify({autoRenew:input.autoRenew,renewalNoticeDays:input.renewalNoticeDays,gracePeriodDays:input.gracePeriodDays})},transaction});
  return saved[0];
 });
}

async function processLifecycleTransitions(actorUserId:string|null){
 return sequelize.transaction(async transaction=>{
  const pastDue=await sequelize.query<any>(`UPDATE platform.tenant_subscriptions s
   SET status='past_due',grace_ends_at=COALESCE(s.grace_ends_at,now()+make_interval(days=>COALESCE(
    (SELECT p.grace_period_days FROM platform.subscription_billing_preferences p WHERE p.subscription_id=s.id),7))),
    updated_at=now(),updated_by=:actor
   WHERE s.status='active' AND EXISTS(SELECT 1 FROM platform.subscription_invoices i
    WHERE i.subscription_id=s.id AND i.status='open' AND i.due_at<=now())
   RETURNING s.id,s.tenant_id,s.grace_ends_at`,
   {replacements:{actor:actorUserId},type:QueryTypes.SELECT,transaction});
  const graceInitialized=await sequelize.query<any>(`UPDATE platform.tenant_subscriptions s
   SET grace_ends_at=now()+make_interval(days=>COALESCE(
    (SELECT p.grace_period_days FROM platform.subscription_billing_preferences p WHERE p.subscription_id=s.id),7)),
    updated_at=now(),updated_by=:actor
   WHERE s.status='past_due' AND s.grace_ends_at IS NULL RETURNING s.id`,
   {replacements:{actor:actorUserId},type:QueryTypes.SELECT,transaction});
  const suspended=await sequelize.query<any>(`UPDATE platform.tenant_subscriptions
   SET status='suspended',updated_at=now(),updated_by=:actor
   WHERE status='past_due' AND grace_ends_at IS NOT NULL AND grace_ends_at<=now()
   RETURNING id,tenant_id`,{replacements:{actor:actorUserId},type:QueryTypes.SELECT,transaction});
  const expired=await sequelize.query<any>(`UPDATE platform.tenant_subscriptions
   SET status='expired',updated_at=now(),updated_by=:actor
   WHERE status='trialing' AND trial_ends_at IS NOT NULL AND trial_ends_at<=now()
   RETURNING id,tenant_id`,{replacements:{actor:actorUserId},type:QueryTypes.SELECT,transaction});
  const cancelled=await sequelize.query<any>(`UPDATE platform.tenant_subscriptions
   SET status='cancelled',updated_at=now(),updated_by=:actor
   WHERE status IN ('active','trialing','past_due') AND cancel_at_period_end=true
    AND current_period_end<=now() AND NOT EXISTS(SELECT 1 FROM platform.subscription_invoices i WHERE i.subscription_id=platform.tenant_subscriptions.id AND i.status='open' AND i.due_at<=now())
   RETURNING id,tenant_id`,{replacements:{actor:actorUserId},type:QueryTypes.SELECT,transaction});
  for(const row of pastDue){
   const invoices=await sequelize.query<any>(`SELECT id,invoice_number,total_minor::text,currency_code,due_at
    FROM platform.subscription_invoices WHERE subscription_id=:subscriptionId AND status='open'
    ORDER BY due_at DESC LIMIT 1`,{replacements:{subscriptionId:row.id},type:QueryTypes.SELECT,transaction});
   await enqueueSubscriptionBillingNoticeInTransaction(transaction,{tenantId:row.tenant_id,subscriptionId:row.id,
    invoiceId:invoices[0]?.id,stage:"invoice_past_due",templateCode:"SAAS_SUBSCRIPTION_PAST_DUE",
    actorUserId,payload:{invoiceNumber:invoices[0]?.invoice_number??null,amountMinor:invoices[0]?.total_minor??null,
     currencyCode:invoices[0]?.currency_code??null,dueAt:invoices[0]?.due_at??null,graceEndsAt:row.grace_ends_at}});
  }
  for(const row of suspended)await enqueueSubscriptionBillingNoticeInTransaction(transaction,{tenantId:row.tenant_id,
   subscriptionId:row.id,stage:"subscription_suspended",templateCode:"SAAS_SUBSCRIPTION_SUSPENDED",actorUserId,payload:{}});
  for(const row of expired)await enqueueSubscriptionBillingNoticeInTransaction(transaction,{tenantId:row.tenant_id,
   subscriptionId:row.id,stage:"trial_expired",templateCode:"SAAS_SUBSCRIPTION_TRIAL_EXPIRED",actorUserId,payload:{}});
  for(const row of cancelled)await enqueueSubscriptionBillingNoticeInTransaction(transaction,{tenantId:row.tenant_id,
   subscriptionId:row.id,stage:"subscription_cancelled",templateCode:"SAAS_SUBSCRIPTION_CANCELLED",actorUserId,payload:{}});
  await sequelize.query(`UPDATE tenant.tenants t SET status='suspended',updated_at=now()
   WHERE t.status='active' AND EXISTS(SELECT 1 FROM platform.tenant_subscriptions s
    WHERE s.tenant_id=t.id AND s.status IN ('suspended','expired','cancelled'))
    AND NOT EXISTS(SELECT 1 FROM platform.tenant_subscriptions s
     WHERE s.tenant_id=t.id AND s.status IN ('active','trialing','past_due'))`,{transaction});
  return {markedPastDue:pastDue.length,graceInitialized:graceInitialized.length,suspended:suspended.length,expired:expired.length,cancelled:cancelled.length};
 });
}

async function processRenewalInvoices(batchSize:number,actorUserId:string|null){
 const candidates=await sequelize.query<any>(`SELECT s.id subscription_id,s.tenant_id,s.current_period_end,
   p.billing_interval,p.currency_code,t.name tenant_name,s.cancel_at_period_end,COALESCE(pref.auto_renew,true) auto_renew,
   COALESCE(pref.renewal_notice_days,7)::int renewal_notice_days
  FROM platform.tenant_subscriptions s JOIN platform.subscription_plans p ON p.id=s.plan_id
  JOIN tenant.tenants t ON t.id=s.tenant_id
  LEFT JOIN platform.subscription_billing_preferences pref ON pref.subscription_id=s.id AND pref.tenant_id=s.tenant_id
  WHERE s.status IN ('active','trialing','past_due')
   AND s.current_period_end<=now()+make_interval(days=>COALESCE(pref.renewal_notice_days,7))
   AND (
    ((COALESCE(pref.auto_renew,true)=false OR s.cancel_at_period_end=true)
      AND NOT EXISTS(SELECT 1 FROM platform.subscription_billing_events e WHERE e.subscription_id=s.id
       AND e.event_type=CASE WHEN s.cancel_at_period_end=true THEN 'subscription_cancel_at_period_end' ELSE 'auto_renew_disabled' END))
    OR (COALESCE(pref.auto_renew,true)=true AND s.cancel_at_period_end=false
      AND NOT EXISTS(SELECT 1 FROM platform.subscription_invoices i
       WHERE i.subscription_id=s.id AND i.period_start=s.current_period_end
        AND i.period_end=s.current_period_end+CASE WHEN p.billing_interval='monthly' THEN interval '1 month' ELSE interval '1 year' END))
   )
  ORDER BY s.current_period_end,s.id LIMIT :batchSize`,
  {replacements:{batchSize},type:QueryTypes.SELECT});
 let created=0,skipped=0,failed=0;
 for(const row of candidates){
  if(!row.auto_renew||row.cancel_at_period_end){
   const stage=row.cancel_at_period_end?"subscription_cancel_at_period_end":"auto_renew_disabled";
   await sequelize.transaction(tx=>enqueueSubscriptionBillingNoticeInTransaction(tx,{tenantId:row.tenant_id,
    subscriptionId:row.subscription_id,stage,templateCode:"SAAS_SUBSCRIPTION_RENEWAL_DISABLED",
    actorUserId,payload:{tenantName:row.tenant_name,currentPeriodEnd:row.current_period_end}}));
   skipped++;continue;
  }
  const period=calculateNextBillingPeriod(new Date(row.current_period_end),row.billing_interval);
  try{
   const {createSubscriptionInvoice}=await import("./commercialization-service.js");
   const invoice=await createSubscriptionInvoice({tenantId:row.tenant_id,actorUserId,from:period.from,to:period.to,dueAt:period.from});
   const invoiceDetails=await sequelize.query<any>(`SELECT invoice_number,total_minor::text,currency_code FROM platform.subscription_invoices WHERE id=:id`,
    {replacements:{id:invoice.id},type:QueryTypes.SELECT});
   await sequelize.transaction(tx=>enqueueSubscriptionBillingNoticeInTransaction(tx,{tenantId:row.tenant_id,
    subscriptionId:row.subscription_id,invoiceId:invoice.id,stage:"renewal_invoice_created",
    templateCode:"SAAS_SUBSCRIPTION_RENEWAL_INVOICE",actorUserId,
    payload:{tenantName:row.tenant_name,invoiceNumber:invoiceDetails[0]?.invoice_number??invoice.invoice_number,
      amountMinor:invoiceDetails[0]?.total_minor??null,currencyCode:invoiceDetails[0]?.currency_code??row.currency_code,
      dueAt:period.from,periodStart:period.from,periodEnd:period.to}}));
   if(invoice.replayed)skipped++;else created++;
  }catch(error){
   failed++;
   await sequelize.transaction(tx=>enqueueSubscriptionBillingNoticeInTransaction(tx,{tenantId:row.tenant_id,
    subscriptionId:row.subscription_id,stage:`renewal_invoice_failed_${period.from.toISOString().slice(0,10)}`,templateCode:"SAAS_SUBSCRIPTION_RENEWAL_ACTION_REQUIRED",
    actorUserId,payload:{tenantName:row.tenant_name,errorCode:safeErrorCode(error)}}));
  }
 }
 return {created,skipped,failed};
}

async function processDunningReminders(batchSize:number,actorUserId:string|null){
 const invoices=await sequelize.query<any>(`SELECT i.id invoice_id,i.tenant_id,i.subscription_id,i.invoice_number,
  i.total_minor::text amount_minor,i.currency_code,i.due_at,s.grace_ends_at,t.name tenant_name
  FROM platform.subscription_invoices i JOIN platform.tenant_subscriptions s ON s.id=i.subscription_id
  JOIN tenant.tenants t ON t.id=i.tenant_id
  WHERE i.status='open' AND i.due_at IS NOT NULL AND CASE
   WHEN s.grace_ends_at>=now() AND s.grace_ends_at<=now()+interval '1 day'
    THEN NOT EXISTS(SELECT 1 FROM platform.subscription_billing_events e WHERE e.invoice_id=i.id AND e.event_type='grace_ending_1d')
   WHEN i.due_at>now()+interval '2 days' AND i.due_at<=now()+interval '3 days'
    THEN NOT EXISTS(SELECT 1 FROM platform.subscription_billing_events e WHERE e.invoice_id=i.id AND e.event_type='invoice_due_3d')
   WHEN i.due_at>now()+interval '1 hour' AND i.due_at<=now()+interval '1 day'
    THEN NOT EXISTS(SELECT 1 FROM platform.subscription_billing_events e WHERE e.invoice_id=i.id AND e.event_type='invoice_due_1d')
   WHEN i.due_at>now() AND i.due_at<=now()+interval '1 hour'
    THEN NOT EXISTS(SELECT 1 FROM platform.subscription_billing_events e WHERE e.invoice_id=i.id AND e.event_type='invoice_due_today')
   WHEN i.due_at<=now()-interval '1 day' AND i.due_at>now()-interval '2 days'
    THEN NOT EXISTS(SELECT 1 FROM platform.subscription_billing_events e WHERE e.invoice_id=i.id AND e.event_type='invoice_past_due_1d')
   WHEN i.due_at<=now()-interval '3 days' AND i.due_at>now()-interval '4 days'
    THEN NOT EXISTS(SELECT 1 FROM platform.subscription_billing_events e WHERE e.invoice_id=i.id AND e.event_type='invoice_past_due_3d')
   ELSE false END
  ORDER BY i.due_at LIMIT :batchSize`,{replacements:{batchSize},type:QueryTypes.SELECT});
 let queued=0;
 const now=new Date();
 for(const invoice of invoices){
  const stage=classifySubscriptionReminder(new Date(invoice.due_at),invoice.grace_ends_at?new Date(invoice.grace_ends_at):null,now);
  if(!stage)continue;
  const templates:Record<string,string>={invoice_due_3d:"SAAS_SUBSCRIPTION_DUE_REMINDER",
   invoice_due_1d:"SAAS_SUBSCRIPTION_DUE_REMINDER",invoice_due_today:"SAAS_SUBSCRIPTION_PAYMENT_DUE",
   invoice_past_due_1d:"SAAS_SUBSCRIPTION_PAST_DUE_REMINDER",invoice_past_due_3d:"SAAS_SUBSCRIPTION_PAST_DUE_REMINDER",
   grace_ending_1d:"SAAS_SUBSCRIPTION_GRACE_ENDING"};
  const result=await sequelize.transaction(tx=>enqueueSubscriptionBillingNoticeInTransaction(tx,{
   tenantId:invoice.tenant_id,subscriptionId:invoice.subscription_id,invoiceId:invoice.invoice_id,stage,
   templateCode:templates[stage],actorUserId,payload:{tenantName:invoice.tenant_name,invoiceNumber:invoice.invoice_number,
    amountMinor:invoice.amount_minor,currencyCode:invoice.currency_code,dueAt:invoice.due_at,graceEndsAt:invoice.grace_ends_at}
  }));
  queued+=result.queued;
 }
 const trials=await sequelize.query<any>(`SELECT s.id subscription_id,s.tenant_id,s.trial_ends_at,t.name tenant_name
  FROM platform.tenant_subscriptions s JOIN tenant.tenants t ON t.id=s.tenant_id
  WHERE s.status='trialing' AND s.trial_ends_at>now() AND s.trial_ends_at<=now()+interval '7 days'
   AND NOT EXISTS(SELECT 1 FROM platform.subscription_billing_events e WHERE e.subscription_id=s.id
    AND e.event_type=CASE WHEN s.trial_ends_at<=now()+interval '1 day' THEN
      'trial_ending_1d_'||to_char(s.trial_ends_at AT TIME ZONE 'UTC','YYYY-MM-DD')
     ELSE 'trial_ending_7d_'||to_char(s.trial_ends_at AT TIME ZONE 'UTC','YYYY-MM-DD') END)
  ORDER BY s.trial_ends_at LIMIT :batchSize`,{replacements:{batchSize},type:QueryTypes.SELECT});
 for(const trial of trials){
  const days=(new Date(trial.trial_ends_at).getTime()-now.getTime())/DAY_MS;
  const stage=`${days<=1?"trial_ending_1d":"trial_ending_7d"}_${new Date(trial.trial_ends_at).toISOString().slice(0,10)}`;
  const result=await sequelize.transaction(tx=>enqueueSubscriptionBillingNoticeInTransaction(tx,{
   tenantId:trial.tenant_id,subscriptionId:trial.subscription_id,stage,
   templateCode:days<=1?"SAAS_SUBSCRIPTION_TRIAL_ENDING":"SAAS_SUBSCRIPTION_TRIAL_REMINDER",
   actorUserId,payload:{tenantName:trial.tenant_name,trialEndsAt:trial.trial_ends_at}
  }));
  queued+=result.queued;
 }
 return {queued};
}

export async function runSubscriptionBillingAutomation(actorUserId:string|null=null,batchSize=50){
 const bounded=Math.min(200,Math.max(1,Math.trunc(batchSize)||50));
 const planChanges=await applyScheduledSubscriptionPlanChanges(actorUserId,bounded);
 const renewals=await processRenewalInvoices(bounded,actorUserId);
 const lifecycle=await processLifecycleTransitions(actorUserId);
 const dunning=await processDunningReminders(bounded,actorUserId);
 return {planChanges,renewals,lifecycle,dunning};
}
export async function getPlatformSubscriptionBillingOperations(){
 const [counts,events,invoices]=await Promise.all([
  sequelize.query(`SELECT
   (SELECT count(*)::int FROM platform.tenant_subscriptions WHERE status='active') active,
   (SELECT count(*)::int FROM platform.tenant_subscriptions WHERE status='trialing') trialing,
   (SELECT count(*)::int FROM platform.tenant_subscriptions WHERE status='past_due') past_due,
   (SELECT count(*)::int FROM platform.tenant_subscriptions WHERE status='suspended') suspended,
   (SELECT count(*)::int FROM platform.subscription_invoices WHERE status='open' AND due_at<=now()) overdue_invoices,
   (SELECT count(*)::int FROM platform.subscription_invoices WHERE status='open' AND due_at>now() AND due_at<=now()+interval '7 days') due_next_7_days`,
   {type:QueryTypes.SELECT}),
  sequelize.query(`SELECT id,tenant_id,subscription_id,invoice_id,event_type,recipient_count,payload,created_at
   FROM platform.subscription_billing_events ORDER BY created_at DESC LIMIT 100`,{type:QueryTypes.SELECT}),
  sequelize.query(`SELECT i.id,i.tenant_id,i.invoice_number,i.status,i.invoice_kind,i.total_minor::text,i.currency_code,i.due_at,
   s.status subscription_status,s.grace_ends_at
   FROM platform.subscription_invoices i JOIN platform.tenant_subscriptions s ON s.id=i.subscription_id
   WHERE i.status='open' ORDER BY i.due_at NULLS LAST LIMIT 100`,{type:QueryTypes.SELECT})
 ]);
 return {summary:counts[0]??{},recentEvents:events,openInvoices:invoices};
}
