import {QueryTypes} from "sequelize";
import {createHash} from "node:crypto";
import {sequelize} from "../db/index.js";
import {withTenantTransaction} from "../tenancy/context.js";
const fail=(code:string,statusCode=409):never=>{throw Object.assign(new Error(code),{statusCode});};
const timePattern=/^(?:[01]\d|2[0-3]):[0-5]\d$/;
export async function createDriverShiftTemplate(tenantId:string,storeId:string,actorId:string,input:{
 driverUserId:string;weekday:number;startsAtLocal:string;endsAtLocal:string;timezone:string;
 validFrom:string;validUntil?:string|null;note?:string|null;
}){
 if(!timePattern.test(input.startsAtLocal)||!timePattern.test(input.endsAtLocal)||input.weekday<0||input.weekday>6)fail("DRIVER_SHIFT_TEMPLATE_TIME_INVALID",400);
 if(input.endsAtLocal===input.startsAtLocal)fail("DRIVER_SHIFT_TEMPLATE_DURATION_INVALID",400);
 if(input.validUntil&&input.validUntil<input.validFrom)fail("DRIVER_SHIFT_TEMPLATE_DATE_RANGE_INVALID",400);
 return withTenantTransaction(tenantId,async tx=>{
  await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:key,0))",{replacements:{key:`driver-shift-template:${tenantId}:${storeId}:${input.driverUserId}:${input.weekday}`},transaction:tx});
  const profiles=await sequelize.query<any>("SELECT 1 FROM delivery.driver_profiles WHERE tenant_id=:tenantId AND store_id=:storeId AND user_id=:driver AND onboarding_status='active' FOR UPDATE",
   {replacements:{tenantId,storeId,driver:input.driverUserId},type:QueryTypes.SELECT,transaction:tx});
  if(!profiles.length)fail("DELIVERY_DRIVER_NOT_ONBOARDED",409);
  const zones=await sequelize.query<any>("SELECT name FROM pg_timezone_names WHERE name=:timezone",{replacements:{timezone:input.timezone},type:QueryTypes.SELECT,transaction:tx});
  if(!zones.length)fail("DRIVER_SHIFT_TIMEZONE_INVALID",400);
  const overlap=await sequelize.query<any>(`SELECT id FROM delivery.driver_shift_templates
   WHERE tenant_id=:tenantId AND store_id=:storeId AND driver_user_id=:driver AND weekday=:weekday
    AND status='active' AND valid_from<=COALESCE(:validUntil,'infinity'::date)
    AND COALESCE(valid_until,'infinity'::date)>=:validFrom LIMIT 1 FOR UPDATE`,
   {replacements:{tenantId,storeId,driver:input.driverUserId,weekday:input.weekday,validFrom:input.validFrom,validUntil:input.validUntil??null},type:QueryTypes.SELECT,transaction:tx});
  if(overlap.length)fail("DRIVER_SHIFT_TEMPLATE_DATE_OVERLAP",409);
  const rows=await sequelize.query<any>(`INSERT INTO delivery.driver_shift_templates
   (tenant_id,store_id,driver_user_id,weekday,starts_at_local,ends_at_local,timezone,valid_from,valid_until,note,created_by)
   VALUES(:tenantId,:storeId,:driver,:weekday,:starts,:ends,:timezone,:validFrom,:validUntil,:note,:actor)
   RETURNING id,driver_user_id AS "driverUserId",weekday,starts_at_local::text AS "startsAtLocal",
    ends_at_local::text AS "endsAtLocal",timezone,valid_from AS "validFrom",valid_until AS "validUntil",
    status,note,created_at AS "createdAt"`,
   {replacements:{tenantId,storeId,driver:input.driverUserId,weekday:input.weekday,starts:input.startsAtLocal,ends:input.endsAtLocal,
    timezone:input.timezone,validFrom:input.validFrom,validUntil:input.validUntil??null,note:input.note?.trim()||null,actor:actorId},
    type:QueryTypes.SELECT,transaction:tx});
  return rows[0];
 });
}
export async function listDriverShiftTemplates(tenantId:string,storeId:string,driverUserId?:string){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT t.id,t.driver_user_id AS "driverUserId",u.display_name AS "driverName",
  t.weekday,t.starts_at_local::text AS "startsAtLocal",t.ends_at_local::text AS "endsAtLocal",t.timezone,
  t.valid_from AS "validFrom",t.valid_until AS "validUntil",t.status,t.note,t.created_at AS "createdAt"
  FROM delivery.driver_shift_templates t JOIN identity.users u ON u.id=t.driver_user_id
  WHERE t.tenant_id=:tenantId AND t.store_id=:storeId AND (:driver IS NULL OR t.driver_user_id=:driver)
  ORDER BY u.display_name,t.weekday,t.valid_from,t.starts_at_local`,
  {replacements:{tenantId,storeId,driver:driverUserId??null},type:QueryTypes.SELECT,transaction:tx}));
}
export async function setDriverShiftTemplateStatus(tenantId:string,storeId:string,templateId:string,status:"active"|"paused"){
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`UPDATE delivery.driver_shift_templates SET status=:status,updated_at=now()
   WHERE tenant_id=:tenantId AND store_id=:storeId AND id=:id
   RETURNING id,status,updated_at AS "updatedAt"`,
   {replacements:{tenantId,storeId,id:templateId,status},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)fail("DRIVER_SHIFT_TEMPLATE_NOT_FOUND",404);
  return rows[0];
 });
}
export async function generateDriverShiftAvailability(tenantId:string,storeId:string,actorId:string,input:{
 fromDate:string;toDate:string;driverUserId?:string|null;
}){
 const from=new Date(input.fromDate+"T00:00:00Z"),to=new Date(input.toDate+"T00:00:00Z");
 if(!Number.isFinite(from.getTime())||!Number.isFinite(to.getTime())||to<from||to.getTime()-from.getTime()>30*86400000)fail("DRIVER_SHIFT_GENERATION_RANGE_INVALID",400);
 return withTenantTransaction(tenantId,async tx=>{
  const templates=await sequelize.query<any>(`SELECT * FROM delivery.driver_shift_templates
   WHERE tenant_id=:tenantId AND store_id=:storeId AND status='active'
    AND valid_from<=:toDate AND (valid_until IS NULL OR valid_until>=:fromDate)
    AND (:driver IS NULL OR driver_user_id=:driver)
   ORDER BY driver_user_id,weekday,starts_at_local FOR UPDATE`,
   {replacements:{tenantId,storeId,fromDate:input.fromDate,toDate:input.toDate,driver:input.driverUserId??null},type:QueryTypes.SELECT,transaction:tx});
  let generated=0,alreadyGenerated=0,overlapSkipped=0,dstSkipped=0;
  for(const template of templates){
   await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:key,0))",{replacements:{key:`driver-availability:${tenantId}:${storeId}:${template.driver_user_id}`},transaction:tx});
   for(let day=new Date(from);day<=to;day=new Date(day.getTime()+86400000)){
    const date=day.toISOString().slice(0,10),weekday=day.getUTCDay();
    if(weekday!==Number(template.weekday)||date<String(template.valid_from).slice(0,10)||
      (template.valid_until&&date>String(template.valid_until).slice(0,10)))continue;
    const endDate=template.ends_at_local<=template.starts_at_local?
      new Date(day.getTime()+86400000).toISOString().slice(0,10):date;
    const converted=await sequelize.query<any>(`SELECT
      ((CAST(:date AS date)+CAST(:startTime AS time)) AT TIME ZONE :timezone) AS starts_at,
      ((CAST(:endDate AS date)+CAST(:endTime AS time)) AT TIME ZONE :timezone) AS ends_at,
      (((CAST(:date AS date)+CAST(:startTime AS time)) AT TIME ZONE :timezone) AT TIME ZONE :timezone)
        =(CAST(:date AS date)+CAST(:startTime AS time)) AS start_roundtrip,
      (((CAST(:endDate AS date)+CAST(:endTime AS time)) AT TIME ZONE :timezone) AT TIME ZONE :timezone)
        =(CAST(:endDate AS date)+CAST(:endTime AS time)) AS end_roundtrip`,
      {replacements:{date,startTime:template.starts_at_local,endDate,endTime:template.ends_at_local,timezone:template.timezone},type:QueryTypes.SELECT,transaction:tx});
    const startsAt=new Date(converted[0].starts_at),endsAt=new Date(converted[0].ends_at);
    if(!converted[0].start_roundtrip||!converted[0].end_roundtrip||endsAt<=startsAt||endsAt.getTime()-startsAt.getTime()>86400000){dstSkipped++;continue;}
    const exception=await sequelize.query<any>(`SELECT id FROM delivery.driver_shift_exceptions
     WHERE tenant_id=:tenantId AND store_id=:storeId AND driver_user_id=:driver AND status='active'
      AND starts_at<:endsAt AND ends_at>:startsAt LIMIT 1`,
     {replacements:{tenantId,storeId,driver:template.driver_user_id,startsAt:startsAt.toISOString(),endsAt:endsAt.toISOString()},type:QueryTypes.SELECT,transaction:tx});
    if(exception.length){overlapSkipped++;continue;}
    const priorOccurrence=await sequelize.query<any>(`SELECT id FROM delivery.driver_availability_windows
     WHERE tenant_id=:tenantId AND store_id=:storeId AND template_id=:templateId AND template_occurrence_date=:date FOR UPDATE`,
     {replacements:{tenantId,storeId,templateId:template.id,date},type:QueryTypes.SELECT,transaction:tx});
    if(priorOccurrence.length){alreadyGenerated++;continue;}
    const existing=await sequelize.query<any>(`SELECT id FROM delivery.driver_availability_windows
     WHERE tenant_id=:tenantId AND store_id=:storeId AND driver_user_id=:driver
      AND starts_at<:endsAt AND ends_at>:startsAt LIMIT 1 FOR UPDATE`,
     {replacements:{tenantId,storeId,driver:template.driver_user_id,startsAt:startsAt.toISOString(),endsAt:endsAt.toISOString()},type:QueryTypes.SELECT,transaction:tx});
    if(existing.length){overlapSkipped++;continue;}
    const inserted=await sequelize.query<any>(`INSERT INTO delivery.driver_availability_windows
     (tenant_id,store_id,driver_user_id,starts_at,ends_at,status,note,created_by,template_id,template_occurrence_date)
     VALUES(:tenantId,:storeId,:driver,:startsAt,:endsAt,'available',:note,:actor,:templateId,:date)
     ON CONFLICT(template_id,template_occurrence_date) WHERE template_id IS NOT NULL DO NOTHING
     RETURNING id`,
     {replacements:{tenantId,storeId,driver:template.driver_user_id,startsAt:startsAt.toISOString(),endsAt:endsAt.toISOString(),
      note:template.note??"Generated from recurring driver shift template",actor:actorId,templateId:template.id,date},type:QueryTypes.SELECT,transaction:tx});
    if(inserted.length)generated++;else alreadyGenerated++;
   }
  }
  return {generated,alreadyGenerated,overlapSkipped,dstSkipped,templatesProcessed:templates.length};
 });
}

export async function createDriverShiftException(tenantId:string,storeId:string,actorId:string,input:{driverUserId:string;startsAt:string;endsAt:string;reason:string;idempotencyKey:string}){
 const start=new Date(input.startsAt),end=new Date(input.endsAt),reason=input.reason.trim();
 if(!Number.isFinite(start.getTime())||!Number.isFinite(end.getTime())||end<=start||end.getTime()-start.getTime()>90*86400000||start.getTime()<=Date.now()||reason.length<5||reason.length>500||input.idempotencyKey.trim().length<12)fail("DRIVER_SHIFT_EXCEPTION_INVALID",400);
 const fingerprint=createHash("sha256").update(JSON.stringify({driverUserId:input.driverUserId,startsAt:start.toISOString(),endsAt:end.toISOString(),reason})).digest("hex");
 return withTenantTransaction(tenantId,async tx=>{
  await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:key,0))",{replacements:{key:`driver-shift-exception:${tenantId}:${storeId}:${input.driverUserId}`},transaction:tx});
  const prior=await sequelize.query<any>(`SELECT id,driver_user_id AS "driverUserId",starts_at AS "startsAt",ends_at AS "endsAt",reason,status,request_fingerprint AS fingerprint
   FROM delivery.driver_shift_exceptions WHERE tenant_id=:tenantId AND store_id=:storeId AND idempotency_key=:key`,
   {replacements:{tenantId,storeId,key:input.idempotencyKey},type:QueryTypes.SELECT,transaction:tx});
  if(prior.length){if(prior[0].fingerprint!==fingerprint)fail("DRIVER_SHIFT_EXCEPTION_IDEMPOTENCY_CONFLICT",409);return {...prior[0],replayed:true};}
  const profile=await sequelize.query<any>(`SELECT 1 FROM delivery.driver_profiles WHERE tenant_id=:tenantId AND store_id=:storeId AND user_id=:driver AND onboarding_status='active' FOR UPDATE`,
   {replacements:{tenantId,storeId,driver:input.driverUserId},type:QueryTypes.SELECT,transaction:tx});
  if(!profile.length)fail("DELIVERY_DRIVER_NOT_ONBOARDED",409);
  const overlap=await sequelize.query<any>(`SELECT id FROM delivery.driver_shift_exceptions WHERE tenant_id=:tenantId AND store_id=:storeId
   AND driver_user_id=:driver AND status='active' AND starts_at<:endsAt AND ends_at>:startsAt LIMIT 1 FOR UPDATE`,
   {replacements:{tenantId,storeId,driver:input.driverUserId,startsAt:start.toISOString(),endsAt:end.toISOString()},type:QueryTypes.SELECT,transaction:tx});
  if(overlap.length)fail("DRIVER_SHIFT_EXCEPTION_OVERLAP",409);
  const assigned=await sequelize.query<any>(`SELECT id FROM delivery.deliveries WHERE tenant_id=:tenantId AND store_id=:storeId
   AND assigned_driver_user_id=:driver AND status IN ('assigned','accepted','picked_up','in_transit')
   AND (scheduled_start IS NULL OR (scheduled_start>=:startsAt AND scheduled_start<:endsAt)) LIMIT 1 FOR UPDATE`,
   {replacements:{tenantId,storeId,driver:input.driverUserId,startsAt:start.toISOString(),endsAt:end.toISOString()},type:QueryTypes.SELECT,transaction:tx});
  if(assigned.length)fail("DRIVER_HAS_ACTIVE_DELIVERY_DURING_EXCEPTION",409);
  const rows=await sequelize.query<any>(`INSERT INTO delivery.driver_shift_exceptions(tenant_id,store_id,driver_user_id,starts_at,ends_at,reason,status,idempotency_key,request_fingerprint,created_by)
   VALUES(:tenantId,:storeId,:driver,:startsAt,:endsAt,:reason,'active',:key,:fingerprint,:actor)
   RETURNING id,driver_user_id AS "driverUserId",starts_at AS "startsAt",ends_at AS "endsAt",reason,status,created_at AS "createdAt"`,
   {replacements:{tenantId,storeId,driver:input.driverUserId,startsAt:start.toISOString(),endsAt:end.toISOString(),reason,key:input.idempotencyKey,fingerprint,actor:actorId},type:QueryTypes.SELECT,transaction:tx});
  await sequelize.query(`INSERT INTO delivery.driver_shift_exception_events(tenant_id,store_id,exception_id,event_type,actor_user_id,reason)
   VALUES(:tenantId,:storeId,:id,'created',:actor,:reason)`,{replacements:{tenantId,storeId,id:rows[0].id,actor:actorId,reason},transaction:tx});
  return {...rows[0],replayed:false};
 });
}
export async function listDriverShiftExceptions(tenantId:string,storeId:string,input:{driverUserId?:string;from?:string;to?:string}){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT e.id,e.driver_user_id AS "driverUserId",u.display_name AS "driverName",e.starts_at AS "startsAt",e.ends_at AS "endsAt",e.reason,e.status,e.created_at AS "createdAt"
  FROM delivery.driver_shift_exceptions e JOIN identity.users u ON u.id=e.driver_user_id
  WHERE e.tenant_id=:tenantId AND e.store_id=:storeId AND (:driver IS NULL OR e.driver_user_id=:driver)
   AND (:fromDate::timestamptz IS NULL OR e.ends_at>:fromDate::timestamptz)
   AND (:toDate::timestamptz IS NULL OR e.starts_at<:toDate::timestamptz)
  ORDER BY e.starts_at DESC LIMIT 250`,{replacements:{tenantId,storeId,driver:input.driverUserId??null,fromDate:input.from??null,toDate:input.to??null},type:QueryTypes.SELECT,transaction:tx}));
}
export async function cancelDriverShiftException(tenantId:string,storeId:string,actorId:string,exceptionId:string,reason:string){
 if(reason.trim().length<5||reason.trim().length>500)fail("DRIVER_SHIFT_EXCEPTION_CANCEL_REASON_REQUIRED",400);
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT id,status FROM delivery.driver_shift_exceptions WHERE tenant_id=:tenantId AND store_id=:storeId AND id=:id FOR UPDATE`,
   {replacements:{tenantId,storeId,id:exceptionId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)fail("DRIVER_SHIFT_EXCEPTION_NOT_FOUND",404);
  if(rows[0].status==="cancelled")return {id:exceptionId,status:"cancelled",replayed:true};
  await sequelize.query(`UPDATE delivery.driver_shift_exceptions SET status='cancelled',cancelled_at=now(),updated_at=now()
   WHERE tenant_id=:tenantId AND store_id=:storeId AND id=:id AND status='active'`,
   {replacements:{tenantId,storeId,id:exceptionId},transaction:tx});
  await sequelize.query(`INSERT INTO delivery.driver_shift_exception_events(tenant_id,store_id,exception_id,event_type,actor_user_id,reason)
   VALUES(:tenantId,:storeId,:id,'cancelled',:actor,:reason)`,
   {replacements:{tenantId,storeId,id:exceptionId,actor:actorId,reason:reason.trim()},transaction:tx});
  return {id:exceptionId,status:"cancelled",replayed:false};
 });
}
