import { createHash } from "node:crypto";
import { QueryTypes } from "sequelize";
import { sequelize } from "../db/index.js";
import { withTenantTransaction } from "../tenancy/context.js";

export async function setBatchPolicy(tenantId:string,input:{variantId:string;batchTracking:boolean;requireExpiry:boolean;expiryAlertDays:number;serialTracking?:boolean}) {
 return withTenantTransaction(tenantId,async transaction=>{
  const rows=await sequelize.query<any>(
   `INSERT INTO inventory.variant_batch_policies(tenant_id,variant_id,batch_tracking,require_expiry,expiry_alert_days,serial_tracking)
    SELECT :tenantId,v.id,:batchTracking,:requireExpiry,:expiryAlertDays,:serialTracking
      FROM catalogue.product_variants v WHERE v.id=:variantId AND v.tenant_id=:tenantId
    ON CONFLICT(tenant_id,variant_id) DO UPDATE SET batch_tracking=EXCLUDED.batch_tracking,
      require_expiry=EXCLUDED.require_expiry,expiry_alert_days=EXCLUDED.expiry_alert_days,
      serial_tracking=EXCLUDED.serial_tracking,updated_at=now()
    RETURNING variant_id,batch_tracking,require_expiry,expiry_alert_days,serial_tracking`,
   {replacements:{tenantId,...input,serialTracking:input.serialTracking??false},type:QueryTypes.SELECT,transaction});
  if(!rows.length) throw Object.assign(new Error("VARIANT_NOT_FOUND"),{statusCode:404});
  if(input.requireExpiry && !input.batchTracking) throw Object.assign(new Error("EXPIRY_REQUIRES_BATCH_TRACKING"),{statusCode:400});
  return rows[0];
 });
}

export async function createBatch(tenantId:string,input:{variantId:string;batchCode:string;supplierReference?:string|null;
 manufactureDate?:string|null;receivedDate?:string|null;expiryDate?:string|null;bestBeforeDate?:string|null;actorUserId:string}) {
 return withTenantTransaction(tenantId,async transaction=>{
  const policy=await sequelize.query<any>(
   `SELECT batch_tracking,require_expiry FROM inventory.variant_batch_policies
     WHERE tenant_id=:tenantId AND variant_id=:variantId`,
   {replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction});
  if(!policy[0]?.batch_tracking) throw Object.assign(new Error("BATCH_TRACKING_NOT_ENABLED"),{statusCode:409});
  if(policy[0].require_expiry && !input.expiryDate) throw Object.assign(new Error("EXPIRY_DATE_REQUIRED"),{statusCode:400});
  const rows=await sequelize.query<any>(
   `INSERT INTO inventory.batches(tenant_id,variant_id,batch_code,supplier_reference,manufacture_date,received_date,
     expiry_date,best_before_date,created_by)
    VALUES(:tenantId,:variantId,:batchCode,:supplierReference,:manufactureDate,
      COALESCE(:receivedDate::date,CURRENT_DATE),:expiryDate,:bestBeforeDate,:actorUserId)
    RETURNING id,variant_id,batch_code,supplier_reference,manufacture_date,received_date,expiry_date,best_before_date,status`,
   {replacements:{tenantId,...input,supplierReference:input.supplierReference??null,
    manufactureDate:input.manufactureDate??null,receivedDate:input.receivedDate??null,
    expiryDate:input.expiryDate??null,bestBeforeDate:input.bestBeforeDate??null},type:QueryTypes.SELECT,transaction});
  return rows[0];
 });
}

export async function changeBatchStatus(tenantId:string,input:{batchId:string;status:"active"|"quarantined"|"blocked"|"closed";reason:string;actorUserId?:string|null}) {
 return withTenantTransaction(tenantId,async transaction=>{
  const rows=await sequelize.query<any>(
   `UPDATE inventory.batches SET status=:status,status_reason=:reason,updated_at=now()
     WHERE id=:batchId AND tenant_id=:tenantId AND
       (status NOT IN ('closed','recalled') OR :status='closed')
     RETURNING id,batch_code,status,status_reason`,
   {replacements:{tenantId,batchId:input.batchId,status:input.status,reason:input.reason},type:QueryTypes.SELECT,transaction});
  if(!rows.length) throw Object.assign(new Error("BATCH_NOT_FOUND_OR_CLOSED"),{statusCode:404});
  if(input.status==="quarantined"||input.status==="blocked"||input.status==="closed"){
   const active=await sequelize.query<any>(`SELECT count(*)::int count FROM inventory.stock_reservations
    WHERE tenant_id=:tenantId AND batch_id=:batchId AND status='active'`,
    {replacements:{tenantId,batchId:input.batchId},type:QueryTypes.SELECT,transaction});
   if(Number(active[0].count)>0)throw Object.assign(new Error("BATCH_HAS_ACTIVE_RESERVATIONS_RELEASE_FIRST"),{statusCode:409});
  }
  if(input.status==="closed"){
   const stock=await sequelize.query<any>(`SELECT COALESCE(SUM(on_hand),0)::text on_hand FROM inventory.batch_stock_balances
    WHERE tenant_id=:tenantId AND batch_id=:batchId`,{replacements:{tenantId,batchId:input.batchId},type:QueryTypes.SELECT,transaction});
   if(Number(stock[0].on_hand)>0)throw Object.assign(new Error("BATCH_STOCK_REMAINS_CANNOT_CLOSE"),{statusCode:409});
  }
  if(input.status==="quarantined"){
   const balances=await sequelize.query<any>(`SELECT warehouse_id,location_id,variant_id,on_hand::text,reserved::text,damaged::text,quarantined::text
    FROM inventory.batch_stock_balances WHERE tenant_id=:tenantId AND batch_id=:batchId FOR UPDATE`,
    {replacements:{tenantId,batchId:input.batchId},type:QueryTypes.SELECT,transaction});
   for(const balance of balances){const next=Math.max(0,Number(balance.on_hand)-Number(balance.reserved)-Number(balance.damaged));
    const delta=next-Number(balance.quarantined);if(delta<=0)continue;
    await sequelize.query(`UPDATE inventory.batch_stock_balances SET quarantined=:next,updated_at=now()
     WHERE tenant_id=:tenantId AND batch_id=:batchId AND location_id=:locationId`,
     {replacements:{tenantId,batchId:input.batchId,locationId:balance.location_id,next},transaction});
    await sequelize.query(`UPDATE inventory.stock_balances SET quarantined=quarantined+:delta::numeric,version=version+1,updated_at=now()
     WHERE tenant_id=:tenantId AND warehouse_id=:warehouseId AND location_id=:locationId AND variant_id=:variantId`,
     {replacements:{tenantId,warehouseId:balance.warehouse_id,locationId:balance.location_id,variantId:balance.variant_id,delta},transaction});
   }
   const serials=await sequelize.query<any>(`SELECT id FROM inventory.serial_units WHERE tenant_id=:tenantId AND batch_id=:batchId AND status='available' FOR UPDATE`,
    {replacements:{tenantId,batchId:input.batchId},type:QueryTypes.SELECT,transaction});
   for(const serial of serials){
    await sequelize.query(`UPDATE inventory.serial_units SET status='quarantined',reference_type='batch_status',reference_id=:batchId,updated_at=now()
     WHERE tenant_id=:tenantId AND id=:id`,{replacements:{tenantId,batchId:input.batchId,id:serial.id},transaction});
    await sequelize.query(`INSERT INTO inventory.serial_unit_events(tenant_id,serial_unit_id,from_status,to_status,reference_type,reference_id,reason,idempotency_key,request_fingerprint,actor_user_id)
     VALUES(:tenantId,:serialId,'available','quarantined','batch_status',:batchId,:reason,:key,:fp,:actorUserId)`,
     {replacements:{tenantId,serialId:serial.id,batchId:input.batchId,reason:input.reason,key:`batch-quarantine:${input.batchId}:${serial.id}`,
      fp:createHash("sha256").update(`${input.batchId}:${serial.id}:quarantine`).digest("hex"),actorUserId:input.actorUserId??null},transaction});
   }
  }
  return rows[0];
 });
}

export async function getFefoAllocation(tenantId:string,input:{variantId:string;locationId?:string|null;quantity:string}) {
 const requested=Number(input.quantity);
 if(!Number.isFinite(requested)||requested<=0) throw Object.assign(new Error("INVALID_QUANTITY"),{statusCode:400});
 return withTenantTransaction(tenantId,async transaction=>{
  const rows=await sequelize.query<any>(
   `SELECT b.id AS batch_id,b.batch_code,b.expiry_date,
      bs.location_id,bs.warehouse_id,bs.on_hand::text,bs.reserved::text,bs.damaged::text,bs.quarantined::text,
      GREATEST(0,bs.on_hand-bs.reserved-bs.damaged-bs.quarantined) AS available
     FROM inventory.batch_stock_balances bs
     JOIN inventory.batches b ON b.id=bs.batch_id AND b.tenant_id=bs.tenant_id
     WHERE bs.tenant_id=:tenantId AND bs.variant_id=:variantId
       AND (:locationId::uuid IS NULL OR bs.location_id=:locationId)
       AND b.status='active' AND (b.expiry_date IS NULL OR b.expiry_date>=CURRENT_DATE)
       AND bs.on_hand>bs.reserved+bs.damaged+bs.quarantined
     ORDER BY b.expiry_date ASC NULLS LAST,b.received_date ASC,b.batch_code ASC
     FOR UPDATE OF bs`,
   {replacements:{tenantId,...input,locationId:input.locationId??null},type:QueryTypes.SELECT,transaction});
  let remaining=requested;
  const allocations=[];
  for(const row of rows){
   if(remaining<=0) break;
   const take=Math.min(remaining,Number(row.available));
   if(take>0){allocations.push({batchId:row.batch_id,batchCode:row.batch_code,expiryDate:row.expiry_date,
    locationId:row.location_id,warehouseId:row.warehouse_id,quantity:take});remaining-=take;}
  }
  return {requestedQuantity:requested,allocatedQuantity:requested-remaining,shortQuantity:Math.max(0,remaining),
   allocations,fullyAllocated:remaining<=0};
 });
}

export async function expiryReport(tenantId:string,input:{days:number;warehouseId?:string|null}) {
 return withTenantTransaction(tenantId,async transaction=>{
  return sequelize.query<any>(
   `SELECT b.id AS batch_id,b.variant_id,b.batch_code,b.expiry_date,b.status,
      bs.warehouse_id,bs.location_id,bs.on_hand::text,bs.reserved::text,bs.damaged::text,bs.quarantined::text,
      (b.expiry_date-CURRENT_DATE) AS days_to_expiry
     FROM inventory.batch_stock_balances bs
     JOIN inventory.batches b ON b.id=bs.batch_id AND b.tenant_id=bs.tenant_id
     WHERE bs.tenant_id=:tenantId AND bs.on_hand>0
       AND (:warehouseId::uuid IS NULL OR bs.warehouse_id=:warehouseId)
       AND (b.expiry_date<CURRENT_DATE OR b.expiry_date<=CURRENT_DATE+:days::integer)
     ORDER BY b.expiry_date ASC NULLS LAST,b.batch_code`,
   {replacements:{tenantId,...input,warehouseId:input.warehouseId??null},type:QueryTypes.SELECT,transaction});
 });
}

export async function getBatchTrace(tenantId:string,batchId:string) {
 return withTenantTransaction(tenantId,async transaction=>{
  const batches=await sequelize.query<any>(
   `SELECT id,variant_id,batch_code,supplier_reference,manufacture_date,received_date,expiry_date,
     best_before_date,status,status_reason FROM inventory.batches WHERE id=:batchId AND tenant_id=:tenantId`,
   {replacements:{tenantId,batchId},type:QueryTypes.SELECT,transaction});
  if(!batches.length) throw Object.assign(new Error("BATCH_NOT_FOUND"),{statusCode:404});
  const balances=await sequelize.query<any>(
   `SELECT warehouse_id,location_id,on_hand::text,reserved::text,damaged::text,quarantined::text FROM inventory.batch_stock_balances
     WHERE tenant_id=:tenantId AND batch_id=:batchId ORDER BY warehouse_id,location_id`,
   {replacements:{tenantId,batchId},type:QueryTypes.SELECT,transaction});
  const movements=await sequelize.query<any>(
   `SELECT id,warehouse_id,location_id,movement_type,quantity_delta::text,reference_type,reference_id,occurred_at
     FROM inventory.stock_movements WHERE tenant_id=:tenantId AND batch_id=:batchId ORDER BY occurred_at`,
   {replacements:{tenantId,batchId},type:QueryTypes.SELECT,transaction});
  const serials=await sequelize.query<any>(`SELECT serial_number,status,warehouse_id,location_id,reference_type,reference_id,created_at,updated_at
   FROM inventory.serial_units WHERE tenant_id=:tenantId AND batch_id=:batchId ORDER BY serial_number`,
   {replacements:{tenantId,batchId},type:QueryTypes.SELECT,transaction});
  const serialEvents=await sequelize.query<any>(`SELECT e.serial_unit_id AS "serialUnitId",e.from_status AS "fromStatus",e.to_status AS "toStatus",
   e.reference_type AS "referenceType",e.reference_id AS "referenceId",e.reason,e.actor_user_id AS "actorUserId",e.occurred_at AS "occurredAt"
   FROM inventory.serial_unit_events e JOIN inventory.serial_units s ON s.id=e.serial_unit_id AND s.tenant_id=e.tenant_id
   WHERE e.tenant_id=:tenantId AND s.batch_id=:batchId ORDER BY e.occurred_at,e.id`,
   {replacements:{tenantId,batchId},type:QueryTypes.SELECT,transaction});
  const costLayers=await sequelize.query<any>(`SELECT id,source_type,source_id,received_quantity::text,remaining_quantity::text,unit_cost_minor::text,currency_code,received_at
   FROM inventory.batch_cost_layers WHERE tenant_id=:tenantId AND batch_id=:batchId ORDER BY received_at,id`,
   {replacements:{tenantId,batchId},type:QueryTypes.SELECT,transaction});
  return {batch:batches[0],balances,movements,serials,serialEvents,costLayers};
 });
}
