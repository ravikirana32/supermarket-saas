import {QueryTypes} from "sequelize";
import {sequelize} from "../db/index.js";
import {withTenantTransaction} from "../tenancy/context.js";

export async function queueDeliveryNotificationInTransaction(tx:any,tenantId:string,deliveryId:string,eventCode:string,input:{
 title:string;body:string;status:string;note?:string|null;
}){
 const rows=await sequelize.query<any>(`SELECT d.id,d.status,d.tracking_code AS "trackingCode",o.id AS "orderId",
  o.order_number AS "orderNumber",o.total_minor::text AS "totalMinor",o.currency_code AS "currencyCode",
  c.id AS "customerId",c.user_id AS "userId",s.name AS "storeName"
  FROM delivery.deliveries d JOIN commerce.orders o ON o.id=d.order_id AND o.tenant_id=d.tenant_id
  JOIN commerce.customers c ON c.id=o.customer_id AND c.tenant_id=o.tenant_id
  JOIN store.stores s ON s.id=d.store_id AND s.tenant_id=d.tenant_id
  WHERE d.tenant_id=:tenantId AND d.id=:deliveryId AND c.status='active'`,
  {replacements:{tenantId,deliveryId},type:QueryTypes.SELECT,transaction:tx});
 if(!rows.length)return 0;
 const d=rows[0];
 const preferences=await sequelize.query<any>(`SELECT COALESCE(p.order_updates,true) AS enabled
  FROM commerce.customers c LEFT JOIN commerce.customer_preferences p
   ON p.tenant_id=c.tenant_id AND p.customer_id=c.id
  WHERE c.tenant_id=:tenantId AND c.id=:customerId AND c.user_id=:userId`,
  {replacements:{tenantId,customerId:d.customerId,userId:d.userId},type:QueryTypes.SELECT,transaction:tx});
 if(!preferences[0]?.enabled)return 0;
 const payload={orderNumber:d.orderNumber,status:input.status,eventCode,trackingCode:d.trackingCode,
  storeName:d.storeName,note:input.note??null,title:input.title,body:input.body,
  data:{orderId:d.orderId,deliveryId:d.id,eventCode,trackingCode:d.trackingCode}};
 let queued=0;
 const contacts=await sequelize.query<any>(`SELECT channel,destination FROM commerce.customer_verified_notification_contacts
  WHERE tenant_id=:tenantId AND customer_id=:customerId AND revoked_at IS NULL AND verified_at IS NOT NULL
  ORDER BY verified_at DESC,created_at DESC`,
  {replacements:{tenantId,customerId:d.customerId},type:QueryTypes.SELECT,transaction:tx});
 for(const contact of contacts){
  if(!["email","sms"].includes(contact.channel))continue;
  const result=await sequelize.query<any>(`INSERT INTO identity.notification_outbox
   (tenant_id,user_id,channel,template_code,destination,payload,idempotency_key)
   VALUES(:tenantId,:userId,:channel,'CUSTOMER_ORDER_UPDATE',:destination,CAST(:payload AS jsonb),:key)
   ON CONFLICT(idempotency_key) WHERE idempotency_key IS NOT NULL DO NOTHING RETURNING id`,
   {replacements:{tenantId,userId:d.userId,channel:contact.channel,destination:contact.destination,
    payload:JSON.stringify(payload),key:`delivery:${deliveryId}:${eventCode}:${contact.channel}`},
    type:QueryTypes.SELECT,transaction:tx});
  queued+=result.length;
 }
 const devices=await sequelize.query<any>(`SELECT device_id,expo_push_token FROM commerce.customer_push_devices
  WHERE tenant_id=:tenantId AND customer_id=:customerId AND user_id=:userId AND revoked_at IS NULL`,
  {replacements:{tenantId,customerId:d.customerId,userId:d.userId},type:QueryTypes.SELECT,transaction:tx});
 for(const device of devices){
  const result=await sequelize.query<any>(`INSERT INTO identity.notification_outbox
   (tenant_id,user_id,channel,template_code,destination,payload,idempotency_key)
   VALUES(:tenantId,:userId,'push','CUSTOMER_ORDER_UPDATE',:destination,CAST(:payload AS jsonb),:key)
   ON CONFLICT(idempotency_key) WHERE idempotency_key IS NOT NULL DO NOTHING RETURNING id`,
   {replacements:{tenantId,userId:d.userId,destination:device.expo_push_token,payload:JSON.stringify(payload),
    key:`delivery:${deliveryId}:${eventCode}:push:${device.device_id}`},type:QueryTypes.SELECT,transaction:tx});
  queued+=result.length;
 }
 return queued;
}

export async function queueDeliverySlotReminderBatch(tenantId:string,batchSize=50){
 const limit=Math.min(Math.max(Math.trunc(batchSize)||50,1),200);
 return withTenantTransaction(tenantId,async tx=>{
  const scheduled24=await sequelize.query<any>(`INSERT INTO delivery.delivery_slot_reminder_jobs
   (tenant_id,delivery_id,reminder_code,scheduled_for)
   SELECT d.tenant_id,d.id,'slot_24h',sl.starts_at-interval '24 hours'
   FROM delivery.deliveries d JOIN delivery.delivery_slots sl ON sl.id=d.slot_id AND sl.tenant_id=d.tenant_id
   WHERE d.tenant_id=:tenantId AND d.status IN ('queued','assigned','accepted')
    AND sl.starts_at>now()+interval '18 hours' AND sl.starts_at<=now()+interval '24 hours'
   ON CONFLICT(tenant_id,delivery_id,reminder_code) DO NOTHING RETURNING id`,
   {replacements:{tenantId},type:QueryTypes.SELECT,transaction:tx});
  const scheduled2=await sequelize.query<any>(`INSERT INTO delivery.delivery_slot_reminder_jobs
   (tenant_id,delivery_id,reminder_code,scheduled_for)
   SELECT d.tenant_id,d.id,'slot_2h',sl.starts_at-interval '2 hours'
   FROM delivery.deliveries d JOIN delivery.delivery_slots sl ON sl.id=d.slot_id AND sl.tenant_id=d.tenant_id
   WHERE d.tenant_id=:tenantId AND d.status IN ('queued','assigned','accepted')
    AND sl.starts_at>now()+interval '90 minutes' AND sl.starts_at<=now()+interval '2 hours'
   ON CONFLICT(tenant_id,delivery_id,reminder_code) DO NOTHING RETURNING id`,
   {replacements:{tenantId},type:QueryTypes.SELECT,transaction:tx});
  const jobs=await sequelize.query<any>(`SELECT j.id,j.delivery_id AS "deliveryId",j.reminder_code AS "reminderCode",
   d.status,sl.starts_at AS "startsAt",o.order_number AS "orderNumber"
   FROM delivery.delivery_slot_reminder_jobs j JOIN delivery.deliveries d ON d.id=j.delivery_id AND d.tenant_id=j.tenant_id
   JOIN delivery.delivery_slots sl ON sl.id=d.slot_id AND sl.tenant_id=d.tenant_id
   JOIN commerce.orders o ON o.id=d.order_id AND o.tenant_id=d.tenant_id
   WHERE j.tenant_id=:tenantId AND j.status='pending' AND j.scheduled_for<=now()
    AND d.status IN ('queued','assigned','accepted') AND sl.starts_at>now()
   ORDER BY j.scheduled_for,j.id LIMIT :limit FOR UPDATE OF j SKIP LOCKED`,
   {replacements:{tenantId,limit},type:QueryTypes.SELECT,transaction:tx});
  let queued=0,skipped=0;
  for(const job of jobs){
   const is24=job.reminderCode==="slot_24h";
   const body=is24?"Your delivery slot is scheduled for within 24 hours.":"Your delivery slot starts in about 2 hours.";
   const count=await queueDeliveryNotificationInTransaction(tx,tenantId,job.deliveryId,job.reminderCode,{
    title:"Delivery slot reminder",body,status:"delivery_slot_reminder",note:null});
   await sequelize.query(`UPDATE delivery.delivery_slot_reminder_jobs SET status=:status,outbox_count=:count,
    queued_at=CASE WHEN :status='queued' THEN now() ELSE queued_at END,updated_at=now()
    WHERE tenant_id=:tenantId AND id=:id AND status='pending'`,
    {replacements:{tenantId,id:job.id,status:count>0?"queued":"skipped",count},transaction:tx});
   if(count>0)queued++;else skipped++;
  }
  return {scheduled24h:scheduled24.length,scheduled2h:scheduled2.length,processed:jobs.length,queued,skipped};
 });
}

export async function queueDriverShiftReminderBatch(tenantId:string,batchSize=50){
 const limit=Math.min(Math.max(Math.trunc(batchSize)||50,1),200);
 return withTenantTransaction(tenantId,async tx=>{
  const scheduled24=await sequelize.query<any>(`INSERT INTO delivery.driver_shift_reminder_jobs(tenant_id,availability_window_id,reminder_code,scheduled_for)
   SELECT w.tenant_id,w.id,'shift_24h',w.starts_at-interval '24 hours'
   FROM delivery.driver_availability_windows w JOIN delivery.driver_profiles p ON p.tenant_id=w.tenant_id AND p.store_id=w.store_id AND p.user_id=w.driver_user_id
   WHERE w.tenant_id=:tenantId AND w.status='available' AND p.onboarding_status='active'
    AND w.starts_at>now()+interval '18 hours' AND w.starts_at<=now()+interval '24 hours'
   ON CONFLICT(tenant_id,availability_window_id,reminder_code) DO NOTHING RETURNING id`,
   {replacements:{tenantId},type:QueryTypes.SELECT,transaction:tx});
  const scheduled2=await sequelize.query<any>(`INSERT INTO delivery.driver_shift_reminder_jobs(tenant_id,availability_window_id,reminder_code,scheduled_for)
   SELECT w.tenant_id,w.id,'shift_2h',w.starts_at-interval '2 hours'
   FROM delivery.driver_availability_windows w JOIN delivery.driver_profiles p ON p.tenant_id=w.tenant_id AND p.store_id=w.store_id AND p.user_id=w.driver_user_id
   WHERE w.tenant_id=:tenantId AND w.status='available' AND p.onboarding_status='active'
    AND w.starts_at>now()+interval '90 minutes' AND w.starts_at<=now()+interval '2 hours'
   ON CONFLICT(tenant_id,availability_window_id,reminder_code) DO NOTHING RETURNING id`,
   {replacements:{tenantId},type:QueryTypes.SELECT,transaction:tx});
  const jobs=await sequelize.query<any>(`SELECT j.id,j.availability_window_id AS "windowId",j.reminder_code AS "reminderCode",
   w.driver_user_id AS "driverUserId",w.starts_at AS "startsAt",w.ends_at AS "endsAt",
   u.display_name AS "driverName",u.email,s.name AS "storeName",w.status AS "windowStatus"
   FROM delivery.driver_shift_reminder_jobs j
   JOIN delivery.driver_availability_windows w ON w.id=j.availability_window_id AND w.tenant_id=j.tenant_id
   JOIN delivery.driver_profiles p ON p.tenant_id=w.tenant_id AND p.store_id=w.store_id AND p.user_id=w.driver_user_id
   JOIN identity.users u ON u.id=w.driver_user_id
   JOIN store.stores s ON s.id=w.store_id AND s.tenant_id=w.tenant_id
   WHERE j.tenant_id=:tenantId AND j.status='pending' AND j.scheduled_for<=now()
    AND w.status='available' AND p.onboarding_status='active' AND w.starts_at>now()
   ORDER BY j.scheduled_for,j.id LIMIT :limit FOR UPDATE OF j SKIP LOCKED`,
   {replacements:{tenantId,limit},type:QueryTypes.SELECT,transaction:tx});
  let queued=0,skipped=0;
  for(const job of jobs){
   let count=0;
   if(job.email){
    const is24=job.reminderCode==="shift_24h";
    const payload={driverName:job.driverName,storeName:job.storeName,startsAt:job.startsAt,endsAt:job.endsAt,
     reminderCode:job.reminderCode,title:"Upcoming delivery shift",body:is24?"Your delivery shift starts within 24 hours.":"Your delivery shift starts in about 2 hours."};
    const rows=await sequelize.query<any>(`INSERT INTO identity.notification_outbox(tenant_id,user_id,channel,template_code,destination,payload,idempotency_key)
     VALUES(:tenantId,:userId,'email','DELIVERY_DRIVER_SHIFT_REMINDER',:destination,CAST(:payload AS jsonb),:key)
     ON CONFLICT(idempotency_key) WHERE idempotency_key IS NOT NULL DO NOTHING RETURNING id`,
     {replacements:{tenantId,userId:job.driverUserId,destination:job.email,payload:JSON.stringify(payload),key:`driver-shift:${job.windowId}:${job.reminderCode}:email`},type:QueryTypes.SELECT,transaction:tx});
    count=rows.length;
   }
   await sequelize.query(`UPDATE delivery.driver_shift_reminder_jobs SET status=:status,outbox_count=:count,
    queued_at=CASE WHEN :status='queued' THEN now() ELSE queued_at END,updated_at=now()
    WHERE tenant_id=:tenantId AND id=:id AND status='pending'`,
    {replacements:{tenantId,id:job.id,status:count>0?"queued":"skipped",count},transaction:tx});
   if(count>0)queued++;else skipped++;
  }
  return {scheduled24h:scheduled24.length,scheduled2h:scheduled2.length,processed:jobs.length,queued,skipped};
 });
}
