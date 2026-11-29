import { randomUUID } from "node:crypto";
import { QueryTypes, type Transaction } from "sequelize";
import { sequelize } from "../db/index.js";
import { calculatePlatformInvoiceTaxInTransaction, postPlatformInvoiceLedgerInTransaction, postPlatformCreditNoteLedgerInTransaction } from "./finance-ledger-service.js";

function fail(code:string,statusCode=409):never{throw Object.assign(new Error(code),{statusCode});}
function roundRatio(value:bigint,numerator:bigint,denominator:bigint){
 if(denominator<=0n)fail("INVALID_PRORATION_PERIOD",400);
 return (value*numerator+denominator/2n)/denominator;
}
function addUtcPeriod(start:Date,interval:"monthly"|"yearly"){
 const result=new Date(start),day=result.getUTCDate();
 result.setUTCDate(1);
 if(interval==="monthly")result.setUTCMonth(result.getUTCMonth()+1);
 else result.setUTCFullYear(result.getUTCFullYear()+1);
 const last=new Date(Date.UTC(result.getUTCFullYear(),result.getUTCMonth()+1,0)).getUTCDate();
 result.setUTCDate(Math.min(day,last));
 return result;
}
export function calculatePlanChangeProration(input:{
 oldPriceMinor:string;newPriceMinor:string;remainingMs:number;oldPeriodMs:number;newPeriodMs:number;
}){
 const remaining=BigInt(Math.max(0,Math.trunc(input.remainingMs)));
 const oldPeriod=BigInt(Math.max(1,Math.trunc(input.oldPeriodMs)));
 const newPeriod=BigInt(Math.max(1,Math.trunc(input.newPeriodMs)));
 const oldRemaining=roundRatio(BigInt(input.oldPriceMinor),remaining,oldPeriod);
 const newRemaining=roundRatio(BigInt(input.newPriceMinor),remaining,newPeriod);
 return {oldRemainingMinor:oldRemaining.toString(),newRemainingMinor:newRemaining.toString(),
  deltaMinor:(newRemaining-oldRemaining).toString()};
}
async function writeAudit(transaction:Transaction,input:{tenantId:string;actorUserId:string|null;entityId:string;eventType:string;metadata:unknown}){
 await sequelize.query(`INSERT INTO platform.audit_events(actor_user_id,tenant_id,event_type,entity_type,entity_id,metadata)
  VALUES(:actor,:tenantId,:eventType,'subscription_plan_change',:id,CAST(:meta AS jsonb))`,
  {replacements:{actor:input.actorUserId,tenantId:input.tenantId,eventType:input.eventType,id:input.entityId,meta:JSON.stringify(input.metadata)},transaction});
}
async function insertProrationInvoice(transaction:Transaction,input:{
 tenantId:string;subscriptionId:string;amountMinor:string;currencyCode:string;periodStart:Date;periodEnd:Date;
 actorUserId:string;fromPlanName:string;toPlanName:string;
}){
 const amount=BigInt(input.amountMinor);
 if(amount<=0n||amount>9223372036854775807n)fail("INVALID_PRORATION_AMOUNT",400);
 const taxSnapshot=await calculatePlatformInvoiceTaxInTransaction(transaction,{
  tenantId:input.tenantId,taxableMinor:amount.toString(),invoiceDate:input.periodStart
 });
 const tax=BigInt(taxSnapshot.taxMinor),total=amount+tax;
 if(total>9223372036854775807n)fail("PRORATION_INVOICE_OVERFLOW",400);
 const seq=await sequelize.query<any>("SELECT nextval('platform.subscription_invoice_number_seq')::text n",
  {type:QueryTypes.SELECT,transaction});
 const number=`SaaS-${input.periodStart.getUTCFullYear()}-${String(seq[0].n).padStart(8,"0")}`;
 const invoice=await sequelize.query<any>(`INSERT INTO platform.subscription_invoices
  (tenant_id,subscription_id,invoice_number,status,currency_code,subtotal_minor,tax_minor,total_minor,
   period_start,period_end,due_at,invoice_kind)
  VALUES(:tenantId,:subscriptionId,:number,'open',:currency,:subtotal,:tax,:total,:from,:to,:due,'proration')
  RETURNING id,invoice_number,status,total_minor::text`,
  {replacements:{tenantId:input.tenantId,subscriptionId:input.subscriptionId,number,currency:input.currencyCode,
   subtotal:amount.toString(),tax:tax.toString(),total:total.toString(),from:input.periodStart,to:input.periodEnd,due:input.periodStart},
   type:QueryTypes.SELECT,transaction});
 await sequelize.query(`INSERT INTO platform.subscription_invoice_lines(invoice_id,description,quantity,unit_amount_minor,amount_minor)
  VALUES(:id,:description,1,:amount,:amount)`,
  {replacements:{id:invoice[0].id,description:`Prorated plan change: ${input.fromPlanName} → ${input.toPlanName}`.slice(0,240),amount:amount.toString()},transaction});
 await postPlatformInvoiceLedgerInTransaction(transaction,{invoiceId:invoice[0].id,tenantId:input.tenantId,
  subtotalMinor:amount.toString(),taxMinor:tax.toString(),totalMinor:total.toString(),currencyCode:input.currencyCode,
  invoiceDate:input.periodStart,actorUserId:input.actorUserId,taxSnapshot});
 return invoice[0];
}

export async function changeSubscriptionWithProration(input:{
 tenantId:string;planCode:string;actorUserId:string;effective?:"immediate"|"period_end";idempotencyKey?:string;
}){
 const effective=input.effective??"immediate",idempotencyKey=input.idempotencyKey?.trim()||randomUUID();
 if(!/^[a-zA-Z0-9:_-]{8,160}$/.test(idempotencyKey))fail("INVALID_IDEMPOTENCY_KEY",400);
 return sequelize.transaction(async transaction=>{
  await sequelize.query("SELECT pg_advisory_xact_lock(hashtext(:key))",{replacements:{key:idempotencyKey},transaction});
  const prior=await sequelize.query<any>(`SELECT pc.*,p.code target_plan_code FROM platform.subscription_plan_changes pc JOIN platform.subscription_plans p ON p.id=pc.to_plan_id WHERE pc.idempotency_key=:key`,
   {replacements:{key:idempotencyKey},type:QueryTypes.SELECT,transaction});
  if(prior.length){
   if(prior[0].tenant_id!==input.tenantId||prior[0].target_plan_code!==input.planCode)fail("IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_PLAN",409);
   return {...prior[0],replayed:true};
  }
  const subs=await sequelize.query<any>(`SELECT s.id,s.tenant_id,s.plan_id,s.current_period_start,s.current_period_end,s.status,s.cancel_at_period_end,
    old.code old_plan_code,old.name old_plan_name,old.price_minor::text old_price_minor,old.currency_code old_currency,
    old.billing_interval old_interval
   FROM platform.tenant_subscriptions s JOIN platform.subscription_plans old ON old.id=s.plan_id
   WHERE s.tenant_id=:tenantId AND s.status IN ('trialing','active','past_due')
   ORDER BY s.created_at DESC LIMIT 1 FOR UPDATE OF s`,
   {replacements:{tenantId:input.tenantId},type:QueryTypes.SELECT,transaction});
  if(!subs.length)fail("SUBSCRIPTION_NOT_FOUND",404);
  const sub=subs[0];
  if(sub.status==="past_due")fail("SUBSCRIPTION_PAST_DUE_PLAN_CHANGE_BLOCKED",409);
  if(sub.cancel_at_period_end)fail("SUBSCRIPTION_CANCELLATION_SCHEDULED",409);
  const targets=await sequelize.query<any>(`SELECT id,code,name,price_minor::text,currency_code,billing_interval
   FROM platform.subscription_plans WHERE code=:code AND is_active=true`,
   {replacements:{code:input.planCode},type:QueryTypes.SELECT,transaction});
  if(!targets.length)fail("ACTIVE_PLAN_NOT_FOUND",404);
  const target=targets[0];
  if(target.id===sub.plan_id)return {status:"unchanged",subscriptionId:sub.id,planCode:sub.old_plan_code,replayed:false};
  if(target.currency_code!==sub.old_currency)fail("PLAN_CURRENCY_CHANGE_NOT_SUPPORTED",409);
  const pending=await sequelize.query<any>(`SELECT id FROM platform.subscription_plan_changes
   WHERE subscription_id=:subscriptionId AND status IN ('pending_payment','scheduled') FOR UPDATE`,
   {replacements:{subscriptionId:sub.id},type:QueryTypes.SELECT,transaction});
  if(pending.length)fail("SUBSCRIPTION_PLAN_CHANGE_ALREADY_PENDING",409);
  const now=new Date(),periodStart=sub.current_period_start?new Date(sub.current_period_start):null,
   periodEnd=sub.current_period_end?new Date(sub.current_period_end):null;
  if(!periodStart||!periodEnd||periodEnd<=now){
   const id=randomUUID();
   await sequelize.query(`INSERT INTO platform.subscription_plan_changes
    (id,tenant_id,subscription_id,from_plan_id,to_plan_id,effective_at,status,proration_delta_minor,idempotency_key,requested_by)
    VALUES(:id,:tenantId,:subscriptionId,:fromPlan,:toPlan,:effectiveAt,'scheduled',0,:key,:actor)`,
    {replacements:{id,tenantId:input.tenantId,subscriptionId:sub.id,fromPlan:sub.plan_id,toPlan:target.id,
     effectiveAt:periodEnd??now,key:idempotencyKey,actor:input.actorUserId},transaction});
   await writeAudit(transaction,{tenantId:input.tenantId,actorUserId:input.actorUserId,entityId:id,
    eventType:"subscription.plan_change_scheduled",metadata:{fromPlan:sub.old_plan_code,toPlan:target.code,effectiveAt:periodEnd??now,reason:"period_not_active"}});
   return {id,status:"scheduled",effectiveAt:periodEnd??now,fromPlan:sub.old_plan_code,toPlan:target.code,replayed:false};
  }
  const currentInvoice=await sequelize.query<any>(`SELECT id,total_minor::text,subtotal_minor::text,currency_code,period_start,period_end
   FROM platform.subscription_invoices WHERE subscription_id=:subscriptionId AND invoice_kind='subscription'
    AND status='paid' AND period_start<=:now AND period_end>=:now
   ORDER BY created_at DESC LIMIT 1 FOR UPDATE`,
   {replacements:{subscriptionId:sub.id,now},type:QueryTypes.SELECT,transaction});
  const activePeriodStart=currentInvoice.length?new Date(currentInvoice[0].period_start):periodStart;
  const activePeriodEnd=currentInvoice.length?new Date(currentInvoice[0].period_end):periodEnd;
  const futureInvoices=await sequelize.query<any>(`SELECT id,period_end FROM platform.subscription_invoices
   WHERE subscription_id=:subscriptionId AND status IN ('open','paid') AND period_start>=:activePeriodEnd
   ORDER BY period_start LIMIT 1`,
   {replacements:{subscriptionId:sub.id,activePeriodEnd},type:QueryTypes.SELECT,transaction});
  const effectiveAt=futureInvoices.length?new Date(futureInvoices[0].period_end):activePeriodEnd;
  const appliedChanges=await sequelize.query<any>(`SELECT id FROM platform.subscription_plan_changes
   WHERE subscription_id=:subscriptionId AND status='applied'
    AND effective_at>:periodStart AND effective_at<:periodEnd LIMIT 1`,
   {replacements:{subscriptionId:sub.id,periodStart:activePeriodStart,periodEnd:activePeriodEnd},type:QueryTypes.SELECT,transaction});
  const newCycleEnd=addUtcPeriod(now,target.billing_interval);
  const remainingMs=Math.max(0,Math.min(activePeriodEnd.getTime()-now.getTime(),activePeriodEnd.getTime()-activePeriodStart.getTime()));
  const oldPriceForProration=currentInvoice.length?currentInvoice[0].subtotal_minor:sub.old_price_minor;
  const proration=calculatePlanChangeProration({oldPriceMinor:oldPriceForProration,newPriceMinor:target.price_minor,
   remainingMs,oldPeriodMs:activePeriodEnd.getTime()-activePeriodStart.getTime(),newPeriodMs:newCycleEnd.getTime()-now.getTime()});
  const delta=BigInt(proration.deltaMinor);
  const shouldSchedule=effective==="period_end"||(!currentInvoice.length&&delta!==0n)||futureInvoices.length>0||appliedChanges.length>0;
  if(shouldSchedule){
   const id=randomUUID();
   await sequelize.query(`INSERT INTO platform.subscription_plan_changes
    (id,tenant_id,subscription_id,from_plan_id,to_plan_id,effective_at,status,proration_delta_minor,idempotency_key,requested_by)
    VALUES(:id,:tenantId,:subscriptionId,:fromPlan,:toPlan,:effectiveAt,'scheduled',:delta,:key,:actor)`,
    {replacements:{id,tenantId:input.tenantId,subscriptionId:sub.id,fromPlan:sub.plan_id,toPlan:target.id,
     effectiveAt,delta:proration.deltaMinor,key:idempotencyKey,actor:input.actorUserId},transaction});
   await writeAudit(transaction,{tenantId:input.tenantId,actorUserId:input.actorUserId,entityId:id,
    eventType:"subscription.plan_change_scheduled",metadata:{fromPlan:sub.old_plan_code,toPlan:target.code,
     effectiveAt,prorationDeltaMinor:proration.deltaMinor,reason:effective==="period_end"?"requested_period_end":futureInvoices.length?"already_issued_invoice":appliedChanges.length?"prior_mid_cycle_change":"current_period_not_paid"}});
   return {id,status:"scheduled",effectiveAt,fromPlan:sub.old_plan_code,toPlan:target.code,
    prorationDeltaMinor:proration.deltaMinor,replayed:false};
  }
  const changeId=randomUUID();
  if(delta>0n){
   const invoiceStart=new Date(Math.max(activePeriodStart.getTime()+1,Math.min(now.getTime(),activePeriodEnd.getTime()-1)));
   const invoice=await insertProrationInvoice(transaction,{tenantId:input.tenantId,subscriptionId:sub.id,
    amountMinor:delta.toString(),currencyCode:sub.old_currency,periodStart:invoiceStart,periodEnd:activePeriodEnd,
    actorUserId:input.actorUserId,fromPlanName:sub.old_plan_name,toPlanName:target.name});
   await sequelize.query(`INSERT INTO platform.subscription_plan_changes
    (id,tenant_id,subscription_id,from_plan_id,to_plan_id,effective_at,status,proration_delta_minor,
     proration_invoice_id,idempotency_key,requested_by)
    VALUES(:id,:tenantId,:subscriptionId,:fromPlan,:toPlan,:effectiveAt,'pending_payment',:delta,:invoiceId,:key,:actor)`,
    {replacements:{id:changeId,tenantId:input.tenantId,subscriptionId:sub.id,fromPlan:sub.plan_id,toPlan:target.id,
     effectiveAt:now,delta:proration.deltaMinor,invoiceId:invoice.id,key:idempotencyKey,actor:input.actorUserId},transaction});
   await writeAudit(transaction,{tenantId:input.tenantId,actorUserId:input.actorUserId,entityId:changeId,
    eventType:"subscription.plan_change_proration_invoice_created",metadata:{fromPlan:sub.old_plan_code,toPlan:target.code,
     prorationDeltaMinor:proration.deltaMinor,invoiceId:invoice.id,invoiceNumber:invoice.invoice_number}});
   return {id:changeId,status:"pending_payment",fromPlan:sub.old_plan_code,toPlan:target.code,
    prorationDeltaMinor:proration.deltaMinor,invoice,replayed:false};
  }
  if(delta<0n){
   const invoice=currentInvoice[0],baseCredit=-delta;
   if(BigInt(invoice.subtotal_minor)<=0n)fail("PRORATION_CREDIT_REQUIRES_PAID_TAXABLE_INVOICE",409);
   const creditTotal=(baseCredit*BigInt(invoice.total_minor)+BigInt(invoice.subtotal_minor)/2n)/BigInt(invoice.subtotal_minor);
   if(creditTotal<=0n||creditTotal>BigInt(invoice.total_minor))fail("PRORATION_CREDIT_OUT_OF_RANGE",409);
   const creditNoteId=randomUUID(),idempotency=`plan-change:${changeId}`;
   await sequelize.query(`INSERT INTO platform.subscription_credit_notes
    (id,invoice_id,amount_minor,reason,created_by,idempotency_key)
    VALUES(:id,:invoiceId,:amount,:reason,:actor,:key)`,
    {replacements:{id:creditNoteId,invoiceId:invoice.id,amount:creditTotal.toString(),
     reason:`Mid-cycle downgrade proration: ${sub.old_plan_name} to ${target.name}`.slice(0,500),
     actor:input.actorUserId,key:idempotency},transaction});
   await postPlatformCreditNoteLedgerInTransaction(transaction,{creditNoteId,invoiceId:invoice.id,
    tenantId:input.tenantId,amountMinor:creditTotal.toString(),actorUserId:input.actorUserId});
   await sequelize.query(`UPDATE platform.tenant_subscriptions SET plan_id=:planId,updated_by=:actor,updated_at=now() WHERE id=:id`,
    {replacements:{planId:target.id,actor:input.actorUserId,id:sub.id},transaction});
   await sequelize.query(`INSERT INTO platform.subscription_plan_changes
    (id,tenant_id,subscription_id,from_plan_id,to_plan_id,effective_at,status,proration_delta_minor,credit_note_id,idempotency_key,requested_by,applied_at)
    VALUES(:id,:tenantId,:subscriptionId,:fromPlan,:toPlan,:effectiveAt,'applied',:delta,:creditNoteId,:key,:actor,now())`,
    {replacements:{id:changeId,tenantId:input.tenantId,subscriptionId:sub.id,fromPlan:sub.plan_id,toPlan:target.id,
     effectiveAt:now,delta:proration.deltaMinor,creditNoteId,key:idempotencyKey,actor:input.actorUserId},transaction});
   await writeAudit(transaction,{tenantId:input.tenantId,actorUserId:input.actorUserId,entityId:changeId,
    eventType:"subscription.plan_change_downgrade_applied",metadata:{fromPlan:sub.old_plan_code,toPlan:target.code,
     prorationDeltaMinor:proration.deltaMinor,creditNoteId,creditTotalMinor:creditTotal.toString()}});
   return {id:changeId,status:"applied",fromPlan:sub.old_plan_code,toPlan:target.code,
    prorationDeltaMinor:proration.deltaMinor,creditNoteId,creditTotalMinor:creditTotal.toString(),replayed:false};
  }
  await sequelize.query(`UPDATE platform.tenant_subscriptions SET plan_id=:planId,updated_by=:actor,updated_at=now() WHERE id=:id`,
   {replacements:{planId:target.id,actor:input.actorUserId,id:sub.id},transaction});
  await sequelize.query(`INSERT INTO platform.subscription_plan_changes
   (id,tenant_id,subscription_id,from_plan_id,to_plan_id,effective_at,status,proration_delta_minor,idempotency_key,requested_by,applied_at)
   VALUES(:id,:tenantId,:subscriptionId,:fromPlan,:toPlan,:effectiveAt,'applied',0,:key,:actor,now())`,
   {replacements:{id:changeId,tenantId:input.tenantId,subscriptionId:sub.id,fromPlan:sub.plan_id,toPlan:target.id,
    effectiveAt:now,key:idempotencyKey,actor:input.actorUserId},transaction});
  await writeAudit(transaction,{tenantId:input.tenantId,actorUserId:input.actorUserId,entityId:changeId,
   eventType:"subscription.plan_change_applied",metadata:{fromPlan:sub.old_plan_code,toPlan:target.code,prorationDeltaMinor:"0"}});
  return {id:changeId,status:"applied",fromPlan:sub.old_plan_code,toPlan:target.code,prorationDeltaMinor:"0",replayed:false};
 });
}

export async function applyScheduledSubscriptionPlanChanges(actorUserId:string|null,batchSize=50){
 return sequelize.transaction(async transaction=>{
  const cancelled=await sequelize.query<any>(`UPDATE platform.subscription_plan_changes pc SET status='cancelled'
   FROM platform.tenant_subscriptions s
   WHERE s.id=pc.subscription_id AND pc.status='scheduled' AND pc.effective_at<=now()
    AND (s.cancel_at_period_end=true OR s.status IN ('cancelled','expired'))
   RETURNING pc.id`,{type:QueryTypes.SELECT,transaction});
  const changes=await sequelize.query<any>(`SELECT pc.id,pc.tenant_id,pc.subscription_id,pc.to_plan_id,pc.from_plan_id,
    pc.effective_at,s.status subscription_status
   FROM platform.subscription_plan_changes pc JOIN platform.tenant_subscriptions s ON s.id=pc.subscription_id
   WHERE pc.status='scheduled' AND pc.effective_at<=now() AND s.status IN ('active','trialing') AND s.cancel_at_period_end=false
   ORDER BY pc.effective_at,pc.id LIMIT :batchSize FOR UPDATE OF s SKIP LOCKED`,
   {replacements:{batchSize:Math.min(200,Math.max(1,batchSize))},type:QueryTypes.SELECT,transaction});
  for(const change of changes){
   await sequelize.query(`UPDATE platform.tenant_subscriptions SET plan_id=:planId,updated_by=:actor,updated_at=now() WHERE id=:id`,
    {replacements:{planId:change.to_plan_id,actor:actorUserId,id:change.subscription_id},transaction});
   await sequelize.query(`UPDATE platform.subscription_plan_changes SET status='applied',applied_at=now() WHERE id=:id`,
    {replacements:{id:change.id},transaction});
   await writeAudit(transaction,{tenantId:change.tenant_id,actorUserId,entityId:change.id,
    eventType:"subscription.scheduled_plan_change_applied",metadata:{fromPlanId:change.from_plan_id,toPlanId:change.to_plan_id,effectiveAt:change.effective_at}});
  }
  return {applied:changes.length,cancelled:cancelled.length};
 });
}
export async function getSubscriptionPlanChangeHistory(tenantId:string){
 return sequelize.query(`SELECT pc.id,pc.from_plan_id,fp.code from_plan_code,fp.name from_plan_name,
  pc.to_plan_id,tp.code to_plan_code,tp.name to_plan_name,pc.effective_at,pc.status,
  pc.proration_delta_minor::text,pc.proration_invoice_id,pc.credit_note_id,pc.idempotency_key,
  pc.created_at,pc.applied_at
  FROM platform.subscription_plan_changes pc JOIN platform.subscription_plans fp ON fp.id=pc.from_plan_id
  JOIN platform.subscription_plans tp ON tp.id=pc.to_plan_id
  WHERE pc.tenant_id=:tenantId ORDER BY pc.created_at DESC LIMIT 100`,
  {replacements:{tenantId},type:QueryTypes.SELECT});
}
