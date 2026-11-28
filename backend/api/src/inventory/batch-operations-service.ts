import { createHash } from "node:crypto";
import { QueryTypes } from "sequelize";
import { sequelize } from "../db/index.js";
import { withTenantTransaction } from "../tenancy/context.js";

const fail=(code:string,statusCode=409)=>Object.assign(new Error(code),{statusCode});
const fingerprint=(v:unknown)=>createHash("sha256").update(JSON.stringify(v)).digest("hex");
const qtyPattern=/^\d{1,15}(\.\d{1,3})?$/;

export async function reserveFefoBatchStock(tenantId:string,input:{warehouseId:string;locationId:string;variantId:string;quantity:string;referenceType:string;referenceId:string;expiresAt?:string|null;idempotencyKey:string;actorUserId:string}) {
 if(!qtyPattern.test(input.quantity)||Number(input.quantity)<=0)throw fail("INVALID_STOCK_QUANTITY",400);
 const fp=fingerprint({operation:"fefo_batch_reserve",...input,expiresAt:input.expiresAt??null});
 return withTenantTransaction(tenantId,async tx=>{
  await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:k,0))",{replacements:{k:`${tenantId}:${input.idempotencyKey}`},transaction:tx});
  const prior=await sequelize.query<any>(`SELECT request_fingerprint,response FROM inventory.batch_reservation_requests WHERE tenant_id=:tenantId AND idempotency_key=:key`,
   {replacements:{tenantId,key:input.idempotencyKey},type:QueryTypes.SELECT,transaction:tx});
  if(prior.length){if(prior[0].request_fingerprint!==fp)throw fail("IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_REQUEST");return {...prior[0].response,replayed:true};}
  const policy=await sequelize.query<any>(`SELECT batch_tracking,require_expiry FROM inventory.variant_batch_policies WHERE tenant_id=:tenantId AND variant_id=:variantId`,
   {replacements:{tenantId,variantId:input.variantId},type:QueryTypes.SELECT,transaction:tx});
  if(!policy[0]?.batch_tracking)throw fail("BATCH_TRACKING_NOT_ENABLED",409);
  await sequelize.query(`SELECT id FROM inventory.batches WHERE tenant_id=:tenantId AND variant_id=:variantId AND status='active'
   AND (expiry_date IS NULL OR expiry_date>=CURRENT_DATE) AND (NOT :requireExpiry OR expiry_date IS NOT NULL)
   ORDER BY expiry_date NULLS LAST,received_date FOR SHARE`,
   {replacements:{tenantId,variantId:input.variantId,requireExpiry:Boolean(policy[0].require_expiry)},type:QueryTypes.SELECT,transaction:tx});
  const balances=await sequelize.query<any>(`SELECT on_hand::text,reserved::text,damaged::text,quarantined::text FROM inventory.stock_balances
   WHERE tenant_id=:tenantId AND warehouse_id=:warehouseId AND location_id=:locationId AND variant_id=:variantId FOR UPDATE`,
   {replacements:{tenantId,warehouseId:input.warehouseId,locationId:input.locationId,variantId:input.variantId},type:QueryTypes.SELECT,transaction:tx});
  if(!balances.length)throw fail("STOCK_BALANCE_NOT_FOUND",404);
  const b=balances[0];
  if(Number(b.on_hand)-Number(b.reserved)-Number(b.damaged)-Number(b.quarantined)<Number(input.quantity))throw fail("INSUFFICIENT_AVAILABLE_STOCK");
  const batches=await sequelize.query<any>(`SELECT bs.batch_id,b.batch_code,b.expiry_date,bs.on_hand::text,bs.reserved::text,
   bs.damaged::text,bs.quarantined::text,(bs.on_hand-bs.reserved-bs.damaged-bs.quarantined) available
   FROM inventory.batch_stock_balances bs JOIN inventory.batches b ON b.id=bs.batch_id AND b.tenant_id=bs.tenant_id
   WHERE bs.tenant_id=:tenantId AND bs.warehouse_id=:warehouseId AND bs.location_id=:locationId AND bs.variant_id=:variantId
    AND b.status='active' AND (b.expiry_date IS NULL OR b.expiry_date>=CURRENT_DATE)
    AND (NOT :requireExpiry OR b.expiry_date IS NOT NULL)
    AND bs.on_hand>bs.reserved+bs.damaged+bs.quarantined
   ORDER BY b.expiry_date ASC NULLS LAST,b.received_date ASC,b.batch_code ASC FOR UPDATE OF bs`,
   {replacements:{tenantId,...input,requireExpiry:Boolean(policy[0].require_expiry)},type:QueryTypes.SELECT,transaction:tx});
  let remaining=Number(input.quantity);const allocations:any[]=[];
  for(const row of batches){if(remaining<=0)break;const take=Math.min(remaining,Number(row.available));if(take<=0)continue;
   const reservation=await sequelize.query<any>(`INSERT INTO inventory.stock_reservations(tenant_id,warehouse_id,location_id,variant_id,batch_id,reference_type,reference_id,quantity,expires_at)
    VALUES(:tenantId,:warehouseId,:locationId,:variantId,:batchId,:referenceType,:referenceId,:quantity,:expiresAt) RETURNING id`,
    {replacements:{tenantId,...input,batchId:row.batch_id,quantity:take.toFixed(3),expiresAt:input.expiresAt??null},type:QueryTypes.SELECT,transaction:tx});
   await sequelize.query(`UPDATE inventory.batch_stock_balances SET reserved=reserved+:q::numeric,updated_at=now()
    WHERE tenant_id=:tenantId AND batch_id=:batchId AND location_id=:locationId`,
    {replacements:{tenantId,batchId:row.batch_id,locationId:input.locationId,q:take.toFixed(3)},transaction:tx});
   const key=`${input.idempotencyKey}:${row.batch_id}`.slice(0,120);
   await sequelize.query(`INSERT INTO inventory.stock_movements(tenant_id,warehouse_id,location_id,variant_id,batch_id,movement_type,quantity_delta,
    on_hand_after,reserved_after,reference_type,reference_id,idempotency_key,notes,actor_user_id,request_fingerprint)
    VALUES(:tenantId,:warehouseId,:locationId,:variantId,:batchId,'reserve',0,:onHand,:reserved,:referenceType,:referenceId,:key,
    'FEFO batch reservation',:actorUserId,:fp)`,{replacements:{tenantId,...input,batchId:row.batch_id,onHand:row.on_hand,
      reserved:(Number(row.reserved)+take).toFixed(3),key,fp:fingerprint({fp,batchId:row.batch_id,quantity:take})},transaction:tx});
   await reserveSerialUnitsInTransaction(tenantId,tx,{variantId:input.variantId,warehouseId:input.warehouseId,locationId:input.locationId,
    batchId:row.batch_id,quantity:take.toFixed(3),referenceType:input.referenceType,referenceId:input.referenceId,
    idempotencyKey:`${input.idempotencyKey}:${row.batch_id}:serial`,actorUserId:input.actorUserId});
   allocations.push({reservationId:reservation[0].id,batchId:row.batch_id,batchCode:row.batch_code,expiryDate:row.expiry_date,quantity:take.toFixed(3)});
   remaining-=take;
  }
  if(remaining>0)throw fail("INSUFFICIENT_FEFO_BATCH_STOCK");
  await sequelize.query(`UPDATE inventory.stock_balances SET reserved=reserved+:q::numeric,version=version+1,updated_at=now()
   WHERE tenant_id=:tenantId AND location_id=:locationId AND variant_id=:variantId`,
   {replacements:{tenantId,locationId:input.locationId,variantId:input.variantId,q:input.quantity},transaction:tx});
  const response={requestedQuantity:input.quantity,allocations};
  await sequelize.query(`INSERT INTO inventory.batch_reservation_requests(tenant_id,idempotency_key,request_fingerprint,response)
   VALUES(:tenantId,:key,:fp,CAST(:response AS jsonb))`,{replacements:{tenantId,key:input.idempotencyKey,fp,response:JSON.stringify(response)},transaction:tx});
  return {replayed:false,...response};
 });
}

export async function releaseFefoBatchReservations(tenantId:string,input:{referenceType:string;referenceId:string;idempotencyKey:string;actorUserId:string}) {
 return withTenantTransaction(tenantId,async tx=>{
  await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:k,0))",{replacements:{k:`${tenantId}:${input.idempotencyKey}`},transaction:tx});
  const replay=await sequelize.query<any>(`SELECT count(*)::int count,bool_and(reference_type=:referenceType AND reference_id=:referenceId) valid
   FROM inventory.stock_movements WHERE tenant_id=:tenantId AND left(idempotency_key,length(:prefix))=:prefix AND movement_type='release'`,
   {replacements:{tenantId,prefix:`${input.idempotencyKey}:`,referenceType:input.referenceType,referenceId:input.referenceId},type:QueryTypes.SELECT,transaction:tx});
  if(Number(replay[0].count)>0){if(!replay[0].valid)throw fail("IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_REQUEST");return {released:0,replayed:true};}
  const rows=await sequelize.query<any>(`SELECT id,warehouse_id,location_id,variant_id,batch_id,quantity::text FROM inventory.stock_reservations
   WHERE tenant_id=:tenantId AND reference_type=:referenceType AND reference_id=:referenceId AND status='active' AND batch_id IS NOT NULL ORDER BY id FOR UPDATE`,
   {replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction:tx});
  let released=0;
  for(const r of rows){
   const batch=await sequelize.query<any>(`UPDATE inventory.batch_stock_balances SET reserved=reserved-:q::numeric,updated_at=now()
    WHERE tenant_id=:tenantId AND batch_id=:batchId AND location_id=:locationId AND reserved>=:q::numeric RETURNING on_hand::text,reserved::text`,
    {replacements:{tenantId,batchId:r.batch_id,locationId:r.location_id,q:r.quantity},type:QueryTypes.SELECT,transaction:tx});
   if(!batch.length)throw fail("BATCH_RESERVATION_BALANCE_MISMATCH");
   const aggregate=await sequelize.query<any>(`UPDATE inventory.stock_balances SET reserved=reserved-:q::numeric,version=version+1,updated_at=now()
    WHERE tenant_id=:tenantId AND location_id=:locationId AND variant_id=:variantId AND reserved>=:q::numeric RETURNING on_hand::text,reserved::text`,
    {replacements:{tenantId,locationId:r.location_id,variantId:r.variant_id,q:r.quantity},type:QueryTypes.SELECT,transaction:tx});
   if(!aggregate.length)throw fail("STOCK_RESERVATION_BALANCE_MISMATCH");
   await sequelize.query(`UPDATE inventory.stock_reservations SET status='released',updated_at=now() WHERE id=:id AND tenant_id=:tenantId`,
    {replacements:{tenantId,id:r.id},transaction:tx});
   if(input.referenceType==='ecommerce_order')await sequelize.query(`UPDATE commerce.order_reservations SET status='released',updated_at=now()
    WHERE tenant_id=:tenantId AND order_id=:orderId AND location_id=:locationId AND variant_id=:variantId AND status='active'`,
    {replacements:{tenantId,orderId:input.referenceId,locationId:r.location_id,variantId:r.variant_id},transaction:tx});
   await releaseSerialUnitsInTransaction(tenantId,tx,{variantId:r.variant_id,referenceType:input.referenceType,referenceId:input.referenceId,
    idempotencyKey:`${input.idempotencyKey}:${r.id}:serial`,batchId:r.batch_id,quantity:r.quantity,actorUserId:input.actorUserId});
   await sequelize.query(`INSERT INTO inventory.stock_movements(tenant_id,warehouse_id,location_id,variant_id,batch_id,movement_type,quantity_delta,on_hand_after,reserved_after,
    reference_type,reference_id,idempotency_key,notes,actor_user_id,request_fingerprint)
    VALUES(:tenantId,:warehouseId,:locationId,:variantId,:batchId,'release',0,:onHand,:reserved,:referenceType,:referenceId,:key,
    'FEFO batch reservation released',:actorUserId,:fp)`,{replacements:{tenantId,warehouseId:r.warehouse_id,locationId:r.location_id,variantId:r.variant_id,batchId:r.batch_id,
      onHand:aggregate[0].on_hand,reserved:aggregate[0].reserved,referenceType:input.referenceType,referenceId:input.referenceId,
      key:`${input.idempotencyKey}:${r.id}`.slice(0,120),actorUserId:input.actorUserId,fp:fingerprint({operation:"release_batch_reservation",reservationId:r.id})},transaction:tx});
   released++;
  }
  return {released};
 });
}

export async function fulfillFefoBatchReservations(tenantId:string,input:{referenceType:string;referenceId:string;idempotencyKey:string;actorUserId:string}) {
 return withTenantTransaction(tenantId,async tx=>{
  await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:k,0))",{replacements:{k:`${tenantId}:${input.idempotencyKey}`},transaction:tx});
  const replay=await sequelize.query<any>(`SELECT count(*)::int count,bool_and(reference_type=:referenceType AND reference_id=:referenceId) valid
   FROM inventory.stock_movements WHERE tenant_id=:tenantId AND left(idempotency_key,length(:prefix))=:prefix AND movement_type='issue'`,
   {replacements:{tenantId,prefix:`${input.idempotencyKey}:`,referenceType:input.referenceType,referenceId:input.referenceId},type:QueryTypes.SELECT,transaction:tx});
  if(Number(replay[0].count)>0){if(!replay[0].valid)throw fail("IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_REQUEST");return {fulfilled:0,replayed:true};}
  const rows=await sequelize.query<any>(`SELECT id,warehouse_id,location_id,variant_id,batch_id,quantity::text FROM inventory.stock_reservations
   WHERE tenant_id=:tenantId AND reference_type=:referenceType AND reference_id=:referenceId AND status='active' AND batch_id IS NOT NULL ORDER BY id FOR UPDATE`,
   {replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("ACTIVE_BATCH_RESERVATIONS_NOT_FOUND",404);
  let fulfilled=0;
  for(const r of rows){
   const q=Number(r.quantity);
   const batch=await sequelize.query<any>(`UPDATE inventory.batch_stock_balances SET on_hand=on_hand-:q::numeric,reserved=reserved-:q::numeric,updated_at=now()
    WHERE tenant_id=:tenantId AND batch_id=:batchId AND location_id=:locationId AND on_hand>=:q::numeric AND reserved>=:q::numeric
    RETURNING on_hand::text,reserved::text`,{replacements:{tenantId,batchId:r.batch_id,locationId:r.location_id,q:r.quantity},type:QueryTypes.SELECT,transaction:tx});
   if(!batch.length)throw fail("BATCH_RESERVATION_BALANCE_MISMATCH");
   const aggregate=await sequelize.query<any>(`UPDATE inventory.stock_balances SET on_hand=on_hand-:q::numeric,reserved=reserved-:q::numeric,
    version=version+1,updated_at=now() WHERE tenant_id=:tenantId AND location_id=:locationId AND variant_id=:variantId
    AND on_hand>=:q::numeric AND reserved>=:q::numeric RETURNING on_hand::text,reserved::text`,
    {replacements:{tenantId,locationId:r.location_id,variantId:r.variant_id,q:r.quantity},type:QueryTypes.SELECT,transaction:tx});
   if(!aggregate.length)throw fail("STOCK_RESERVATION_BALANCE_MISMATCH");
   await sequelize.query(`UPDATE inventory.stock_reservations SET status='fulfilled',updated_at=now() WHERE id=:id AND tenant_id=:tenantId`,
    {replacements:{tenantId,id:r.id},transaction:tx});
   if(input.referenceType==='ecommerce_order')await sequelize.query(`UPDATE commerce.order_reservations SET status='fulfilled',updated_at=now()
    WHERE tenant_id=:tenantId AND order_id=:orderId AND location_id=:locationId AND variant_id=:variantId AND status='active'`,
    {replacements:{tenantId,orderId:input.referenceId,locationId:r.location_id,variantId:r.variant_id},transaction:tx});
   await fulfillSerialUnitsInTransaction(tenantId,tx,{variantId:r.variant_id,referenceType:input.referenceType,referenceId:input.referenceId,
    quantity:r.quantity,idempotencyKey:`${input.idempotencyKey}:${r.id}:serial`,batchId:r.batch_id,actorUserId:input.actorUserId??null});
   await sequelize.query(`INSERT INTO inventory.stock_movements(tenant_id,warehouse_id,location_id,variant_id,batch_id,movement_type,quantity_delta,on_hand_after,reserved_after,
    reference_type,reference_id,idempotency_key,notes,actor_user_id,request_fingerprint)
    VALUES(:tenantId,:warehouseId,:locationId,:variantId,:batchId,'issue',-:q::numeric,:onHand,:reserved,:referenceType,:referenceId,:key,
    'FEFO batch reservation fulfilled',:actorUserId,:fp)`,{replacements:{tenantId,warehouseId:r.warehouse_id,locationId:r.location_id,variantId:r.variant_id,batchId:r.batch_id,
      q:r.quantity,onHand:aggregate[0].on_hand,reserved:aggregate[0].reserved,referenceType:input.referenceType,referenceId:input.referenceId,
      key:`${input.idempotencyKey}:${r.id}`.slice(0,120),actorUserId:input.actorUserId,fp:fingerprint({operation:"fulfill_batch_reservation",reservationId:r.id})},transaction:tx});
   fulfilled++;
  }
  return {fulfilled};
 });
}

export async function addBatchCostLayer(tenantId:string,input:{batchId:string;warehouseId:string;locationId:string;quantity:string;unitCostMinor:string;currencyCode:string;sourceType:"grn"|"supplier_invoice"|"landed_cost"|"opening_balance"|"manual";sourceId?:string|null;actorUserId:string}) {
 if(!qtyPattern.test(input.quantity)||Number(input.quantity)<=0||!/^\d{1,14}$/.test(input.unitCostMinor)||BigInt(input.unitCostMinor)<0n||! /^[A-Z]{3}$/.test(input.currencyCode))throw fail("INVALID_BATCH_COST_LAYER",400);
 return withTenantTransaction(tenantId,async tx=>{
  const batch=await sequelize.query<any>(`SELECT b.variant_id,w.currency_code FROM inventory.batches b JOIN store.warehouses w
   ON w.id=:warehouseId AND w.tenant_id=b.tenant_id JOIN inventory.stock_locations l ON l.id=:locationId AND l.tenant_id=b.tenant_id AND l.warehouse_id=w.id
   WHERE b.id=:batchId AND b.tenant_id=:tenantId FOR UPDATE OF b`,{replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction:tx});
  if(!batch.length)throw fail("BATCH_OR_LOCATION_NOT_FOUND",404);
  if(String(batch[0].currency_code).trim()!==input.currencyCode)throw fail("COST_LAYER_CURRENCY_MISMATCH",409);
  const capacity=await sequelize.query<any>(`SELECT GREATEST(0,bs.on_hand-COALESCE((SELECT SUM(cl.remaining_quantity) FROM inventory.batch_cost_layers cl
    WHERE cl.tenant_id=bs.tenant_id AND cl.batch_id=bs.batch_id AND cl.warehouse_id=bs.warehouse_id AND cl.location_id=bs.location_id),0))::text uncosted
    FROM inventory.batch_stock_balances bs WHERE bs.tenant_id=:tenantId AND bs.batch_id=:batchId AND bs.warehouse_id=:warehouseId AND bs.location_id=:locationId FOR UPDATE`,
    {replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction:tx});
  if(!capacity.length||Number(capacity[0].uncosted)+0.0005<Number(input.quantity))throw fail("COST_LAYER_QUANTITY_EXCEEDS_UNCOSTED_BATCH_STOCK",409);
  const rows=await sequelize.query<any>(`INSERT INTO inventory.batch_cost_layers(tenant_id,batch_id,warehouse_id,location_id,variant_id,source_type,source_id,
   received_quantity,remaining_quantity,unit_cost_minor,currency_code,created_by)
   VALUES(:tenantId,:batchId,:warehouseId,:locationId,:variantId,:sourceType,:sourceId,:quantity,:quantity,:unitCostMinor,:currencyCode,:actorUserId)
   RETURNING id,batch_id,received_quantity::text,remaining_quantity::text,unit_cost_minor::text,currency_code,source_type,source_id,received_at`,
   {replacements:{tenantId,...input,variantId:batch[0].variant_id,sourceId:input.sourceId??null},type:QueryTypes.SELECT,transaction:tx});
  return rows[0];
 });
}

export async function batchCostLayerValuation(tenantId:string,warehouseId?:string) {
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`WITH stock AS (
  SELECT bs.warehouse_id,bs.batch_id,bs.variant_id,SUM(bs.on_hand) on_hand,
   SUM(bs.on_hand-bs.reserved-bs.damaged-bs.quarantined) available
  FROM inventory.batch_stock_balances bs WHERE bs.tenant_id=:tenantId AND (:warehouseId::uuid IS NULL OR bs.warehouse_id=:warehouseId)
  GROUP BY bs.warehouse_id,bs.batch_id,bs.variant_id
 ), costs AS (
  SELECT cl.tenant_id,cl.warehouse_id,cl.batch_id,cl.variant_id,cl.currency_code,
   SUM(cl.remaining_quantity) costed_quantity,
   SUM(cl.remaining_quantity*cl.unit_cost_minor) value_minor,
   (array_agg(cl.unit_cost_minor ORDER BY cl.received_at,cl.id))[1] fifo_unit_cost_minor
  FROM inventory.batch_cost_layers cl WHERE cl.tenant_id=:tenantId AND (:warehouseId::uuid IS NULL OR cl.warehouse_id=:warehouseId)
  GROUP BY cl.tenant_id,cl.warehouse_id,cl.batch_id,cl.variant_id,cl.currency_code
 ) SELECT s.warehouse_id AS "warehouseId",s.batch_id AS "batchId",b.batch_code AS "batchCode",s.variant_id AS "variantId",
  s.on_hand::text AS "onHandQuantity",s.available::text AS "availableQuantity",COALESCE(c.costed_quantity,0)::text AS "costedQuantity",
  GREATEST(s.on_hand-COALESCE(c.costed_quantity,0),0)::text AS "uncostedQuantity",
  c.value_minor::text AS "valueMinor",c.currency_code AS "currencyCode",c.fifo_unit_cost_minor::text AS "fifoUnitCostMinor",
  CASE WHEN s.on_hand=0 THEN 0 ELSE round(100*LEAST(s.on_hand,COALESCE(c.costed_quantity,0))/s.on_hand,2) END AS "costCoveragePercent"
 FROM stock s JOIN inventory.batches b ON b.id=s.batch_id AND b.tenant_id=:tenantId
 LEFT JOIN costs c ON c.tenant_id=:tenantId AND c.warehouse_id=s.warehouse_id AND c.batch_id=s.batch_id AND c.variant_id=s.variant_id
 ORDER BY s.warehouse_id,b.expiry_date NULLS LAST,b.batch_code`,{replacements:{tenantId,warehouseId:warehouseId??null},type:QueryTypes.SELECT,transaction:tx}));
}

export async function initiateBatchRecall(tenantId:string,input:{batchId:string;recallNumber:string;severity:"low"|"medium"|"high"|"critical";reason:string;idempotencyKey:string;actorUserId:string}) {
 const fp=fingerprint({batchId:input.batchId,recallNumber:input.recallNumber,severity:input.severity,reason:input.reason});
 return withTenantTransaction(tenantId,async tx=>{
  await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:k,0))",{replacements:{k:`${tenantId}:${input.idempotencyKey}`},transaction:tx});
  const prior=await sequelize.query<any>(`SELECT id,request_fingerprint FROM inventory.batch_recall_cases WHERE tenant_id=:tenantId AND idempotency_key=:idempotencyKey`,
   {replacements:{tenantId,idempotencyKey:input.idempotencyKey},type:QueryTypes.SELECT,transaction:tx});
  if(prior.length){if(prior[0].request_fingerprint!==fp)throw fail("RECALL_IDEMPOTENCY_CONFLICT");return {recallId:prior[0].id,replayed:true};}
  const batch=await sequelize.query<any>(`UPDATE inventory.batches SET status='recalled',status_reason=:reason,updated_at=now()
   WHERE id=:batchId AND tenant_id=:tenantId AND status NOT IN ('closed','recalled') RETURNING id,batch_code,variant_id`,
   {replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction:tx});
  if(!batch.length)throw fail("BATCH_NOT_RECALLABLE",404);
  const batchPickTasks=await sequelize.query<any>(`SELECT id,status FROM warehouse_ops.pick_tasks
   WHERE tenant_id=:tenantId AND batch_id=:batchId AND status IN ('open','assigned','processing') FOR UPDATE`,
   {replacements:{tenantId,batchId:input.batchId},type:QueryTypes.SELECT,transaction:tx});
  if(batchPickTasks.some((task:any)=>task.status==='processing'))throw fail("BATCH_HAS_PROCESSING_PICK_TASKS",409);
  const recall=await sequelize.query<any>(`INSERT INTO inventory.batch_recall_cases(tenant_id,batch_id,recall_number,severity,reason,idempotency_key,request_fingerprint,initiated_by)
   VALUES(:tenantId,:batchId,:recallNumber,:severity,:reason,:idempotencyKey,:fp,:actorUserId) RETURNING id,recall_number,status,initiated_at`,
   {replacements:{tenantId,...input,fp},type:QueryTypes.SELECT,transaction:tx});
  const held=await sequelize.query<any>(`SELECT id,warehouse_id,location_id,variant_id,batch_id,quantity::text,reference_type,reference_id
   FROM inventory.stock_reservations r WHERE r.tenant_id=:tenantId AND r.status='active' AND (
    r.batch_id=:batchId OR (r.reference_type IN ('bill','ecommerce_order') AND r.reference_id IN (
     SELECT related.reference_id FROM inventory.stock_reservations related WHERE related.tenant_id=:tenantId
      AND related.batch_id=:batchId AND related.status='active' AND related.reference_type IN ('bill','ecommerce_order'))))
   ORDER BY r.reference_type,r.reference_id,r.variant_id,r.id FOR UPDATE`,
   {replacements:{tenantId,batchId:input.batchId},type:QueryTypes.SELECT,transaction:tx});
  for(const reservation of held){
   if(reservation.batch_id){
    const bb=await sequelize.query<any>(`UPDATE inventory.batch_stock_balances SET reserved=reserved-:q::numeric,updated_at=now()
     WHERE tenant_id=:tenantId AND batch_id=:batchId AND location_id=:locationId AND reserved>=:q::numeric RETURNING id`,
     {replacements:{tenantId,batchId:reservation.batch_id,locationId:reservation.location_id,q:reservation.quantity},type:QueryTypes.SELECT,transaction:tx});
    if(!bb.length)throw fail("RECALL_BATCH_RESERVATION_BALANCE_MISMATCH");
   }
   const sb=await sequelize.query<any>(`UPDATE inventory.stock_balances SET reserved=reserved-:q::numeric,version=version+1,updated_at=now()
    WHERE tenant_id=:tenantId AND location_id=:locationId AND variant_id=:variantId AND reserved>=:q::numeric RETURNING on_hand::text,reserved::text`,
    {replacements:{tenantId,locationId:reservation.location_id,variantId:reservation.variant_id,q:reservation.quantity},type:QueryTypes.SELECT,transaction:tx});
   if(!sb.length)throw fail("RECALL_STOCK_RESERVATION_BALANCE_MISMATCH");
   await releaseSerialUnitsInTransaction(tenantId,tx,{variantId:reservation.variant_id,referenceType:reservation.reference_type,referenceId:reservation.reference_id,
    idempotencyKey:`batch-recall:${recall[0].id}:release:${reservation.id}:serial`,batchId:reservation.batch_id??null,quantity:reservation.quantity,actorUserId:input.actorUserId});
   await sequelize.query(`UPDATE inventory.stock_reservations SET status='released',updated_at=now() WHERE tenant_id=:tenantId AND id=:id`,
    {replacements:{tenantId,id:reservation.id},transaction:tx});
   await sequelize.query(`INSERT INTO inventory.stock_movements(tenant_id,warehouse_id,location_id,variant_id,batch_id,movement_type,quantity_delta,on_hand_after,reserved_after,
    reference_type,reference_id,idempotency_key,notes,actor_user_id,request_fingerprint)
    VALUES(:tenantId,:warehouseId,:locationId,:variantId,:batchId,'release',0,:onHand,:reserved,:referenceType,:referenceId,:key,
     'Batch recall released outstanding reservation',:actorUserId,:fp)`,
    {replacements:{tenantId,warehouseId:reservation.warehouse_id,locationId:reservation.location_id,variantId:reservation.variant_id,batchId:reservation.batch_id??null,
     onHand:sb[0].on_hand,reserved:sb[0].reserved,referenceType:reservation.reference_type,referenceId:reservation.reference_id,
     key:`batch-recall:${recall[0].id}:release:${reservation.id}`.slice(0,120),actorUserId:input.actorUserId,
     fp:fingerprint({operation:"batch_recall_release",recallId:recall[0].id,reservationId:reservation.id,quantity:reservation.quantity})},transaction:tx});
   if(reservation.reference_type==='ecommerce_order')await sequelize.query(`UPDATE commerce.order_reservations SET status='released',updated_at=now()
    WHERE tenant_id=:tenantId AND order_id=:orderId AND location_id=:locationId AND variant_id=:variantId AND status='active'`,
    {replacements:{tenantId,orderId:reservation.reference_id,locationId:reservation.location_id,variantId:reservation.variant_id},transaction:tx});
   if(reservation.reference_type==='bill')await sequelize.query(`UPDATE billing.bills SET status='cancelled',updated_at=now()
    WHERE tenant_id=:tenantId AND id::text=:billId AND status='pending_payment'`,
    {replacements:{tenantId,billId:reservation.reference_id},transaction:tx});
   if(reservation.reference_type==='pick_task')await sequelize.query(`UPDATE warehouse_ops.pick_tasks SET status='cancelled',updated_at=now()
    WHERE tenant_id=:tenantId AND id::text=:taskId AND status IN ('open','assigned')`,
    {replacements:{tenantId,taskId:reservation.reference_id},transaction:tx});
  }
  const batchBalances=await sequelize.query<any>(`SELECT warehouse_id,location_id,variant_id,on_hand::text,reserved::text,damaged::text,quarantined::text
   FROM inventory.batch_stock_balances WHERE tenant_id=:tenantId AND batch_id=:batchId FOR UPDATE`,
   {replacements:{tenantId,batchId:input.batchId},type:QueryTypes.SELECT,transaction:tx});
  for(const balance of batchBalances){const next=Math.max(0,Number(balance.on_hand)-Number(balance.reserved)-Number(balance.damaged));
   const delta=next-Number(balance.quarantined);if(delta<=0)continue;
   await sequelize.query(`UPDATE inventory.batch_stock_balances SET quarantined=:next,updated_at=now()
    WHERE tenant_id=:tenantId AND batch_id=:batchId AND location_id=:locationId`,
    {replacements:{tenantId,batchId:input.batchId,locationId:balance.location_id,next},transaction:tx});
   await sequelize.query(`UPDATE inventory.stock_balances SET quarantined=quarantined+:delta::numeric,version=version+1,updated_at=now()
    WHERE tenant_id=:tenantId AND warehouse_id=:warehouseId AND location_id=:locationId AND variant_id=:variantId`,
    {replacements:{tenantId,warehouseId:balance.warehouse_id,locationId:balance.location_id,variantId:balance.variant_id,delta},transaction:tx});
  }
  const serials=await sequelize.query<any>(`SELECT id,status FROM inventory.serial_units WHERE tenant_id=:tenantId AND batch_id=:batchId AND status NOT IN ('written_off','recalled') FOR UPDATE`,
   {replacements:{tenantId,batchId:input.batchId},type:QueryTypes.SELECT,transaction:tx});
  for(const serial of serials)await sequelize.query(`INSERT INTO inventory.serial_unit_events(tenant_id,serial_unit_id,from_status,to_status,reference_type,reference_id,reason,idempotency_key,request_fingerprint,actor_user_id)
   VALUES(:tenantId,:serialId,:from,'recalled','batch_recall',:recallId,:reason,:key,:fp,:actorUserId) ON CONFLICT(tenant_id,idempotency_key) DO NOTHING`,
   {replacements:{tenantId,serialId:serial.id,from:serial.status,recallId:recall[0].id,reason:input.reason,key:`batch-recall:${recall[0].id}:serial:${serial.id}`.slice(0,120),
    fp:fingerprint({recallId:recall[0].id,serialId:serial.id,to:"recalled"}),actorUserId:input.actorUserId},transaction:tx});
  await sequelize.query(`UPDATE inventory.serial_units SET status='recalled',updated_at=now() WHERE tenant_id=:tenantId AND batch_id=:batchId AND status NOT IN ('written_off','recalled')`,
   {replacements:{tenantId,batchId:input.batchId},transaction:tx});
  const impacts:any[]=await sequelize.query<any>(`INSERT INTO inventory.batch_recall_impacts(tenant_id,recall_id,stock_movement_id,reference_type,reference_id,order_id,bill_id,customer_id,quantity,notification_status)
   SELECT :tenantId,:recallId,m.id,m.reference_type,m.reference_id,o.id,bill.id,o.customer_id,abs(m.quantity_delta),
    CASE WHEN o.id IS NOT NULL AND (u.email IS NOT NULL OR u.phone IS NOT NULL) THEN 'queued' ELSE 'not_applicable' END
   FROM inventory.stock_movements m
   LEFT JOIN commerce.orders o ON m.reference_type='ecommerce_order' AND o.id::text=m.reference_id AND o.tenant_id=m.tenant_id
   LEFT JOIN commerce.customers c ON c.id=o.customer_id AND c.tenant_id=o.tenant_id
   LEFT JOIN identity.users u ON u.id=c.user_id
   LEFT JOIN billing.bills bill ON m.reference_type='bill' AND bill.id::text=m.reference_id AND bill.tenant_id=m.tenant_id
   WHERE m.tenant_id=:tenantId AND m.batch_id=:batchId AND m.movement_type='issue'
   ON CONFLICT(tenant_id,recall_id,stock_movement_id) DO NOTHING RETURNING id,order_id,customer_id,reference_type,reference_id,notification_status`,
   {replacements:{tenantId,recallId:recall[0].id,batchId:input.batchId},type:QueryTypes.SELECT,transaction:tx});
  for(const impact of impacts){
   if(impact.order_id){
    await sequelize.query(`INSERT INTO commerce.order_events(tenant_id,order_id,event_type,to_status,metadata)
     VALUES(:tenantId,:orderId,'batch_recall',NULL,CAST(:metadata AS jsonb))`,
     {replacements:{tenantId,orderId:impact.order_id,metadata:JSON.stringify({recallId:recall[0].id,batchId:input.batchId,recallNumber:input.recallNumber})},transaction:tx});
    const recipient=await sequelize.query<any>(`SELECT u.id,u.email,u.phone FROM commerce.orders o JOIN commerce.customers c ON c.id=o.customer_id AND c.tenant_id=o.tenant_id
     JOIN identity.users u ON u.id=c.user_id WHERE o.id=:orderId AND o.tenant_id=:tenantId`,
     {replacements:{tenantId,orderId:impact.order_id},type:QueryTypes.SELECT,transaction:tx});
    if(recipient.length){const channel=recipient[0].email?"email":"sms",destination=recipient[0].email??recipient[0].phone;
     if(destination)await sequelize.query(`INSERT INTO identity.notification_outbox(tenant_id,user_id,channel,template_code,destination,payload,idempotency_key)
      VALUES(:tenantId,:userId,:channel,'inventory.batch_recall',:destination,CAST(:payload AS jsonb),:key) ON CONFLICT(idempotency_key) DO NOTHING`,
      {replacements:{tenantId,userId:recipient[0].id,channel,destination,key:`batch-recall:${recall[0].id}:${impact.order_id}`,
       payload:JSON.stringify({recallId:recall[0].id,recallNumber:input.recallNumber,batchCode:batch[0].batch_code,orderId:impact.order_id,reason:input.reason})},transaction:tx});}
   }
   await sequelize.query(`INSERT INTO inventory.batch_recall_actions(tenant_id,recall_id,action_type,reference_type,reference_id,details,actor_user_id)
    VALUES(:tenantId,:recallId,:actionType,:referenceType,:referenceId,CAST(:details AS jsonb),:actorUserId)`,
    {replacements:{tenantId,recallId:recall[0].id,actionType:impact.notification_status==="queued"?"customer_notification_queued":"store_alerted",referenceType:impact.reference_type,
     referenceId:impact.reference_id,details:JSON.stringify({impactId:impact.id,customerId:impact.customer_id}),actorUserId:input.actorUserId},transaction:tx});
  }
  const administrators=await sequelize.query<any>(`SELECT DISTINCT u.id,u.email,u.phone FROM tenant.tenant_roles tr
   JOIN identity.roles r ON r.id=tr.role_id AND r.code IN ('tenant-owner','store-manager')
   JOIN identity.users u ON u.id=tr.user_id AND u.status='active'
   JOIN tenant.tenant_memberships tm ON tm.tenant_id=tr.tenant_id AND tm.user_id=tr.user_id AND tm.status='active'
   WHERE tr.tenant_id=:tenantId`,{replacements:{tenantId},type:QueryTypes.SELECT,transaction:tx});
  for(const admin of administrators){const channel=admin.email?"email":"sms",destination=admin.email??admin.phone;if(!destination)continue;
   await sequelize.query(`INSERT INTO identity.notification_outbox(tenant_id,user_id,channel,template_code,destination,payload,idempotency_key)
    VALUES(:tenantId,:userId,:channel,'inventory.batch_recall_admin',:destination,CAST(:payload AS jsonb),:key) ON CONFLICT(idempotency_key) DO NOTHING`,
    {replacements:{tenantId,userId:admin.id,channel,destination,key:`batch-recall-admin:${recall[0].id}:${admin.id}`,
     payload:JSON.stringify({recallId:recall[0].id,recallNumber:input.recallNumber,batchCode:batch[0].batch_code,severity:input.severity,
      affectedMovements:impacts.length,affectedOrders:impacts.filter((x:any)=>x.order_id).length,reason:input.reason})},transaction:tx});
  }
  return {recall:recall[0],affectedMovements:impacts.length,affectedOrders:impacts.filter((x:any)=>x.order_id).length,replayed:false};
 });
}

export async function getBatchRecall(tenantId:string,recallId:string) {
 return withTenantTransaction(tenantId,async tx=>{
  const recall=await sequelize.query<any>(`SELECT r.*,b.batch_code,b.variant_id,b.expiry_date FROM inventory.batch_recall_cases r
   JOIN inventory.batches b ON b.id=r.batch_id AND b.tenant_id=r.tenant_id WHERE r.id=:recallId AND r.tenant_id=:tenantId`,
   {replacements:{tenantId,recallId},type:QueryTypes.SELECT,transaction:tx});
  if(!recall.length)throw fail("RECALL_NOT_FOUND",404);
  const impacts=await sequelize.query<any>(`SELECT i.*,o.order_number,b.bill_number FROM inventory.batch_recall_impacts i
   LEFT JOIN commerce.orders o ON o.id=i.order_id AND o.tenant_id=i.tenant_id
   LEFT JOIN billing.bills b ON b.id=i.bill_id AND b.tenant_id=i.tenant_id
   WHERE i.tenant_id=:tenantId AND i.recall_id=:recallId ORDER BY i.created_at`,
   {replacements:{tenantId,recallId},type:QueryTypes.SELECT,transaction:tx});
  return {recall:recall[0],impacts};
 });
}

export async function setBatchExpiryAlertPolicy(tenantId:string,input:{warehouseId:string;enabled:boolean;alertDays:number;repeatAfterDays:number;actorUserId:string}) {
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`INSERT INTO inventory.batch_expiry_alert_policies(tenant_id,warehouse_id,enabled,alert_days,repeat_after_days,updated_by)
   SELECT :tenantId,w.id,:enabled,:alertDays,:repeatAfterDays,:actorUserId FROM store.warehouses w WHERE w.id=:warehouseId AND w.tenant_id=:tenantId
   ON CONFLICT(tenant_id,warehouse_id) DO UPDATE SET enabled=EXCLUDED.enabled,alert_days=EXCLUDED.alert_days,
    repeat_after_days=EXCLUDED.repeat_after_days,updated_by=EXCLUDED.updated_by,updated_at=now()
   RETURNING warehouse_id,enabled,alert_days,repeat_after_days,updated_at`,{replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("WAREHOUSE_NOT_FOUND",404);return rows[0];
 });
}

export async function runBatchExpiryAlerts(tenantId:string,limit=200) {
 const bounded=Math.min(Math.max(Math.trunc(limit)||200,1),1000);
 return withTenantTransaction(tenantId,async tx=>{
  const due=await sequelize.query<any>(`SELECT b.id batch_id,b.batch_code,b.expiry_date,bs.warehouse_id,COALESCE(p.alert_days,vp.expiry_alert_days,30) alert_days,
   (b.expiry_date-CURRENT_DATE) days_to_expiry,SUM(GREATEST(0,bs.on_hand-bs.reserved-bs.damaged-bs.quarantined)) available
   FROM inventory.batch_stock_balances bs JOIN inventory.batches b ON b.id=bs.batch_id AND b.tenant_id=bs.tenant_id
   JOIN inventory.variant_batch_policies vp ON vp.tenant_id=bs.tenant_id AND vp.variant_id=bs.variant_id AND vp.batch_tracking=true
   LEFT JOIN inventory.batch_expiry_alert_policies p ON p.tenant_id=bs.tenant_id AND p.warehouse_id=bs.warehouse_id
   WHERE bs.tenant_id=:tenantId AND COALESCE(p.enabled,true)=true AND b.status='active' AND b.expiry_date IS NOT NULL
    AND b.expiry_date<=CURRENT_DATE+COALESCE(p.alert_days,vp.expiry_alert_days,30) AND b.expiry_date>=CURRENT_DATE AND bs.on_hand>0
    AND NOT EXISTS(SELECT 1 FROM inventory.batch_expiry_alert_events old WHERE old.tenant_id=bs.tenant_id AND old.batch_id=bs.batch_id
      AND old.warehouse_id=bs.warehouse_id AND old.status='queued' AND old.created_at>now()-make_interval(days=>COALESCE(p.repeat_after_days,7)))
   GROUP BY b.id,b.batch_code,b.expiry_date,p.alert_days,vp.expiry_alert_days,bs.warehouse_id ORDER BY b.expiry_date LIMIT :limit`,
   {replacements:{tenantId,limit:bounded},type:QueryTypes.SELECT,transaction:tx});
  let queued=0;
  for(const row of due){
   const event=await sequelize.query<any>(`INSERT INTO inventory.batch_expiry_alert_events(tenant_id,batch_id,warehouse_id,alert_date,days_to_expiry,available_quantity)
    VALUES(:tenantId,:batchId,:warehouseId,CURRENT_DATE,(CAST(:expiryDate AS date)-CURRENT_DATE),:available)
    ON CONFLICT(tenant_id,batch_id,warehouse_id,alert_date) DO UPDATE SET days_to_expiry=EXCLUDED.days_to_expiry,
    available_quantity=EXCLUDED.available_quantity,status='queued' WHERE inventory.batch_expiry_alert_events.status='failed' RETURNING id`,
    {replacements:{tenantId,batchId:row.batch_id,warehouseId:row.warehouse_id,expiryDate:row.expiry_date,available:row.available},type:QueryTypes.SELECT,transaction:tx});
   if(!event.length)continue;
   const recipients=await sequelize.query<any>(`SELECT DISTINCT u.id,u.email,u.phone FROM tenant.tenant_roles tr
    JOIN identity.roles r ON r.id=tr.role_id AND r.code IN ('tenant-owner','store-manager')
    JOIN identity.users u ON u.id=tr.user_id AND u.status='active'
    JOIN tenant.tenant_memberships tm ON tm.tenant_id=tr.tenant_id AND tm.user_id=tr.user_id AND tm.status='active'
    WHERE tr.tenant_id=:tenantId`,{replacements:{tenantId},type:QueryTypes.SELECT,transaction:tx});
   let eventQueued=0;
   for(const user of recipients){const channel=user.email?"email":"sms",destination=user.email??user.phone;if(!destination)continue;
    const inserted=await sequelize.query<any>(`INSERT INTO identity.notification_outbox(tenant_id,user_id,channel,template_code,destination,payload,idempotency_key)
     VALUES(:tenantId,:userId,:channel,'inventory.batch_expiry',:destination,CAST(:payload AS jsonb),:key) ON CONFLICT(idempotency_key) DO NOTHING RETURNING id`,
     {replacements:{tenantId,userId:user.id,channel,destination,key:`batch-expiry:${event[0].id}:${user.id}`,
      payload:JSON.stringify({batchId:row.batch_id,batchCode:row.batch_code,warehouseId:row.warehouse_id,expiryDate:row.expiry_date,
       daysToExpiry:row.days_to_expiry,availableQuantity:row.available})},type:QueryTypes.SELECT,transaction:tx});
    eventQueued+=inserted.length;
   }
   queued+=eventQueued;
   await sequelize.query(`UPDATE inventory.batch_expiry_alert_events SET status=:status,queued_at=CASE WHEN :status='queued' THEN now() ELSE NULL END
    WHERE id=:id AND tenant_id=:tenantId`,{replacements:{tenantId,id:event[0].id,status:eventQueued>0?"queued":"failed"},transaction:tx});
  }
  return {scanned:due.length,notificationsQueued:queued};
 });
}

export async function registerSerialUnit(tenantId:string,input:{variantId:string;batchId?:string|null;serialNumber:string;warehouseId?:string|null;locationId?:string|null;actorUserId?:string|null}) {
 return withTenantTransaction(tenantId,async tx=>{
  const policy=await sequelize.query<any>(`SELECT serial_tracking,batch_tracking FROM inventory.variant_batch_policies WHERE tenant_id=:tenantId AND variant_id=:variantId`,
   {replacements:{tenantId,variantId:input.variantId},type:QueryTypes.SELECT,transaction:tx});
  if(!policy[0]?.serial_tracking)throw fail("SERIAL_TRACKING_NOT_ENABLED",409);
  if(policy[0].batch_tracking&&!input.batchId)throw fail("SERIAL_UNIT_REQUIRES_BATCH",400);
  if(!input.warehouseId||!input.locationId)throw fail("SERIAL_UNIT_REQUIRES_WAREHOUSE_AND_LOCATION",400);
  const rows=await sequelize.query<any>(`INSERT INTO inventory.serial_units(tenant_id,variant_id,batch_id,serial_number,warehouse_id,location_id)
   SELECT :tenantId,v.id,:batchId,:serialNumber,:warehouseId,:locationId FROM catalogue.product_variants v
   WHERE v.id=:variantId AND v.tenant_id=:tenantId AND (:batchId::uuid IS NULL OR EXISTS(SELECT 1 FROM inventory.batches b WHERE b.id=:batchId AND b.tenant_id=:tenantId AND b.variant_id=v.id))
   RETURNING id,variant_id,batch_id,serial_number,status,warehouse_id,location_id`,{replacements:{tenantId,...input,batchId:input.batchId??null,warehouseId:input.warehouseId??null,locationId:input.locationId??null},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("VARIANT_OR_BATCH_NOT_FOUND",404);
  await sequelize.query(`INSERT INTO inventory.serial_unit_events(tenant_id,serial_unit_id,from_status,to_status,reference_type,reference_id,reason,idempotency_key,request_fingerprint,actor_user_id)
   VALUES(:tenantId,:serialId,NULL,'available','registration',:serialNumber,'Serial unit registered',:key,:fp,:actorUserId)`,
   {replacements:{tenantId,serialId:rows[0].id,serialNumber:input.serialNumber,key:`serial-register:${rows[0].id}`,
    fp:fingerprint({operation:"serial_register",serialUnitId:rows[0].id,serialNumber:input.serialNumber}),actorUserId:input.actorUserId??null},transaction:tx});
  return rows[0];
 });
}

export async function transitionSerialUnit(tenantId:string,input:{serialUnitId:string;status:"available"|"reserved"|"sold"|"returned"|"quarantined"|"recalled"|"written_off";referenceType?:string|null;referenceId?:string|null;reason?:string|null;idempotencyKey:string;actorUserId:string}) {
 const fp=fingerprint({serialUnitId:input.serialUnitId,status:input.status,referenceType:input.referenceType??null,referenceId:input.referenceId??null,reason:input.reason??null});
 return withTenantTransaction(tenantId,async tx=>{
  await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:k,0))",{replacements:{k:`${tenantId}:${input.idempotencyKey}`},transaction:tx});
  const prior=await sequelize.query<any>(`SELECT id,request_fingerprint,to_status FROM inventory.serial_unit_events WHERE tenant_id=:tenantId AND idempotency_key=:key`,
   {replacements:{tenantId,key:input.idempotencyKey},type:QueryTypes.SELECT,transaction:tx});
  if(prior.length){if(prior[0].request_fingerprint!==fp)throw fail("SERIAL_IDEMPOTENCY_CONFLICT");return {status:prior[0].to_status,replayed:true};}
  const rows=await sequelize.query<any>(`SELECT id,status FROM inventory.serial_units WHERE tenant_id=:tenantId AND id=:id FOR UPDATE`,
   {replacements:{tenantId,id:input.serialUnitId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("SERIAL_UNIT_NOT_FOUND",404);
  const from=rows[0].status;
  const allowed:Record<string,string[]>={available:["reserved","sold","quarantined","recalled","written_off"],reserved:["available","sold","quarantined","recalled"],
   sold:["returned","recalled"],returned:["available","quarantined","recalled","written_off"],quarantined:["available","recalled","written_off"],recalled:["quarantined","written_off"],written_off:[]};
  if(!allowed[from]?.includes(input.status))throw fail("SERIAL_STATUS_TRANSITION_INVALID");
  await sequelize.query(`UPDATE inventory.serial_units SET status=:status,reference_type=:referenceType,reference_id=:referenceId,updated_at=now()
   WHERE tenant_id=:tenantId AND id=:id`,{replacements:{tenantId,id:input.serialUnitId,status:input.status,referenceType:input.referenceType??null,referenceId:input.referenceId??null},transaction:tx});
  await sequelize.query(`INSERT INTO inventory.serial_unit_events(tenant_id,serial_unit_id,from_status,to_status,reference_type,reference_id,reason,idempotency_key,request_fingerprint,actor_user_id)
   VALUES(:tenantId,:serialUnitId,:from,:to,:referenceType,:referenceId,:reason,:key,:fp,:actorUserId)`,
   {replacements:{tenantId,serialUnitId:input.serialUnitId,from,to:input.status,referenceType:input.referenceType??null,referenceId:input.referenceId??null,
    reason:input.reason??null,key:input.idempotencyKey,fp,actorUserId:input.actorUserId},transaction:tx});
  return {serialUnitId:input.serialUnitId,fromStatus:from,status:input.status,replayed:false};
 });
}

export async function listBatches(tenantId:string,filters:{variantId?:string;status?:string;warehouseId?:string}) {
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT b.id,b.variant_id AS "variantId",b.batch_code AS "batchCode",b.supplier_reference AS "supplierReference",
  b.manufacture_date AS "manufactureDate",b.received_date AS "receivedDate",b.expiry_date AS "expiryDate",b.best_before_date AS "bestBeforeDate",b.status,b.status_reason AS "statusReason",
  COALESCE(SUM(bs.on_hand),0)::text AS "onHand",COALESCE(SUM(bs.reserved),0)::text AS "reserved",
  COALESCE(SUM(bs.damaged),0)::text AS "damaged",COALESCE(SUM(bs.quarantined),0)::text AS "quarantined"
  FROM inventory.batches b LEFT JOIN inventory.batch_stock_balances bs ON bs.batch_id=b.id AND bs.tenant_id=b.tenant_id
   AND (:warehouseId::uuid IS NULL OR bs.warehouse_id=:warehouseId)
  WHERE b.tenant_id=:tenantId AND (:variantId::uuid IS NULL OR b.variant_id=:variantId) AND (:status::text IS NULL OR b.status=:status)
  GROUP BY b.id ORDER BY b.expiry_date NULLS LAST,b.received_date DESC,b.batch_code LIMIT 500`,
  {replacements:{tenantId,variantId:filters.variantId??null,status:filters.status??null,warehouseId:filters.warehouseId??null},type:QueryTypes.SELECT,transaction:tx}));
}
export async function listBatchExpiryAlerts(tenantId:string,warehouseId?:string) {
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT e.id,e.batch_id AS "batchId",b.batch_code AS "batchCode",e.warehouse_id AS "warehouseId",
  e.alert_date AS "alertDate",e.days_to_expiry AS "daysToExpiry",e.available_quantity::text AS "availableQuantity",e.status,e.queued_at AS "queuedAt",e.created_at AS "createdAt"
  FROM inventory.batch_expiry_alert_events e JOIN inventory.batches b ON b.id=e.batch_id AND b.tenant_id=e.tenant_id
  WHERE e.tenant_id=:tenantId AND (:warehouseId::uuid IS NULL OR e.warehouse_id=:warehouseId)
  ORDER BY e.created_at DESC LIMIT 300`,{replacements:{tenantId,warehouseId:warehouseId??null},type:QueryTypes.SELECT,transaction:tx}));
}
export async function listBatchRecalls(tenantId:string) {
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT r.id,r.recall_number AS "recallNumber",r.batch_id AS "batchId",b.batch_code AS "batchCode",
  r.severity,r.reason,r.status,r.initiated_at AS "initiatedAt",COUNT(i.id)::int AS "affectedMovements",COUNT(DISTINCT i.order_id)::int AS "affectedOrders"
  FROM inventory.batch_recall_cases r JOIN inventory.batches b ON b.id=r.batch_id AND b.tenant_id=r.tenant_id
  LEFT JOIN inventory.batch_recall_impacts i ON i.recall_id=r.id AND i.tenant_id=r.tenant_id
  WHERE r.tenant_id=:tenantId GROUP BY r.id,b.batch_code ORDER BY r.initiated_at DESC LIMIT 200`,
  {replacements:{tenantId},type:QueryTypes.SELECT,transaction:tx}));
}

export async function reserveSerialUnitsInTransaction(tenantId:string,tx:any,input:{variantId:string;warehouseId:string;locationId:string;batchId?:string|null;quantity:string;referenceType:string;referenceId:string;idempotencyKey:string;actorUserId?:string|null}) {
 const policy=await sequelize.query<any>(`SELECT serial_tracking FROM inventory.variant_batch_policies WHERE tenant_id=:tenantId AND variant_id=:variantId`,
  {replacements:{tenantId,variantId:input.variantId},type:QueryTypes.SELECT,transaction:tx});
 if(!policy[0]?.serial_tracking)return {serialTracked:false,count:0};
 const quantity=Number(input.quantity);if(!Number.isInteger(quantity)||quantity<=0)throw fail("SERIAL_TRACKED_QUANTITY_MUST_BE_INTEGER",409);
 const rows=await sequelize.query<any>(`SELECT id,status FROM inventory.serial_units WHERE tenant_id=:tenantId AND variant_id=:variantId
  AND warehouse_id=:warehouseId AND location_id=:locationId AND batch_id IS NOT DISTINCT FROM :batchId AND status='available'
  ORDER BY serial_number LIMIT :quantity FOR UPDATE SKIP LOCKED`,
  {replacements:{tenantId,...input,quantity,batchId:input.batchId??null},type:QueryTypes.SELECT,transaction:tx});
 if(rows.length!==quantity)throw fail("INSUFFICIENT_AVAILABLE_SERIAL_UNITS",409);
 for(const row of rows){
  await sequelize.query(`UPDATE inventory.serial_units SET status='reserved',reference_type=:referenceType,reference_id=:referenceId,updated_at=now()
   WHERE tenant_id=:tenantId AND id=:id AND status='available'`,{replacements:{tenantId,id:row.id,referenceType:input.referenceType,referenceId:input.referenceId},transaction:tx});
  await sequelize.query(`INSERT INTO inventory.serial_unit_events(tenant_id,serial_unit_id,from_status,to_status,reference_type,reference_id,reason,idempotency_key,request_fingerprint,actor_user_id)
   VALUES(:tenantId,:serialId,'available','reserved',:referenceType,:referenceId,'FEFO reservation',:key,:fp,:actorUserId)`,
   {replacements:{tenantId,serialId:row.id,referenceType:input.referenceType,referenceId:input.referenceId,key:`serial:${fingerprint({key:input.idempotencyKey,serialId:row.id}).slice(0,56)}`,
    fp:fingerprint({operation:"serial_reserve",referenceType:input.referenceType,referenceId:input.referenceId,serialId:row.id}),actorUserId:input.actorUserId??null},transaction:tx});
 }
 return {serialTracked:true,count:rows.length};
}
export async function fulfillSerialUnitsInTransaction(tenantId:string,tx:any,input:{variantId:string;referenceType:string;referenceId:string;quantity:string;idempotencyKey:string;actorUserId?:string|null;batchId?:string|null}) {
 const policy=await sequelize.query<any>(`SELECT serial_tracking FROM inventory.variant_batch_policies WHERE tenant_id=:tenantId AND variant_id=:variantId`,
  {replacements:{tenantId,variantId:input.variantId},type:QueryTypes.SELECT,transaction:tx});
 if(!policy[0]?.serial_tracking)return {serialTracked:false,count:0};
 const quantity=Number(input.quantity);if(!Number.isInteger(quantity)||quantity<=0)throw fail("SERIAL_TRACKED_QUANTITY_MUST_BE_INTEGER",409);
 const rows=await sequelize.query<any>(`SELECT id FROM inventory.serial_units WHERE tenant_id=:tenantId AND variant_id=:variantId
  AND reference_type=:referenceType AND reference_id=:referenceId AND status='reserved' AND (:batchId::uuid IS NULL OR batch_id=:batchId)
  ORDER BY serial_number FOR UPDATE`,{replacements:{tenantId,...input,batchId:input.batchId??null},type:QueryTypes.SELECT,transaction:tx});
 if(rows.length!==quantity)throw fail("SERIAL_RESERVATION_QUANTITY_MISMATCH",409);
 for(const row of rows){
  await sequelize.query(`UPDATE inventory.serial_units SET status='sold',updated_at=now() WHERE tenant_id=:tenantId AND id=:id`,{replacements:{tenantId,id:row.id},transaction:tx});
  await sequelize.query(`INSERT INTO inventory.serial_unit_events(tenant_id,serial_unit_id,from_status,to_status,reference_type,reference_id,reason,idempotency_key,request_fingerprint,actor_user_id)
   VALUES(:tenantId,:serialId,'reserved','sold',:referenceType,:referenceId,'Sale fulfilled',:key,:fp,:actorUserId)`,
   {replacements:{tenantId,serialId:row.id,referenceType:input.referenceType,referenceId:input.referenceId,key:`serial:${fingerprint({key:input.idempotencyKey,serialId:row.id}).slice(0,56)}`,
    fp:fingerprint({operation:"serial_fulfill",referenceType:input.referenceType,referenceId:input.referenceId,serialId:row.id}),actorUserId:input.actorUserId??null},transaction:tx});
 }
 return {serialTracked:true,count:rows.length};
}
export async function releaseSerialUnitsInTransaction(tenantId:string,tx:any,input:{variantId:string;referenceType:string;referenceId:string;idempotencyKey:string;actorUserId?:string|null;batchId?:string|null;quantity?:string}) {
 const policy=await sequelize.query<any>(`SELECT serial_tracking FROM inventory.variant_batch_policies WHERE tenant_id=:tenantId AND variant_id=:variantId`,
  {replacements:{tenantId,variantId:input.variantId},type:QueryTypes.SELECT,transaction:tx});
 if(!policy[0]?.serial_tracking)return {serialTracked:false,count:0};
 const rows=await sequelize.query<any>(`SELECT id FROM inventory.serial_units WHERE tenant_id=:tenantId AND variant_id=:variantId
  AND reference_type=:referenceType AND reference_id=:referenceId AND status='reserved' AND (:batchId::uuid IS NULL OR batch_id=:batchId)
  ORDER BY serial_number LIMIT COALESCE(:quantity::int,2147483647) FOR UPDATE`,{replacements:{tenantId,...input,batchId:input.batchId??null,quantity:input.quantity?Number(input.quantity):null},type:QueryTypes.SELECT,transaction:tx});
 if(input.quantity&&rows.length!==Number(input.quantity))throw fail("SERIAL_RESERVATION_QUANTITY_MISMATCH",409);
 for(const row of rows){
  await sequelize.query(`UPDATE inventory.serial_units SET status='available',reference_type=NULL,reference_id=NULL,updated_at=now() WHERE tenant_id=:tenantId AND id=:id`,
   {replacements:{tenantId,id:row.id},transaction:tx});
  await sequelize.query(`INSERT INTO inventory.serial_unit_events(tenant_id,serial_unit_id,from_status,to_status,reference_type,reference_id,reason,idempotency_key,request_fingerprint,actor_user_id)
   VALUES(:tenantId,:serialId,'reserved','available',:referenceType,:referenceId,'Reservation released',:key,:fp,:actorUserId)`,
   {replacements:{tenantId,serialId:row.id,referenceType:input.referenceType,referenceId:input.referenceId,key:`serial:${fingerprint({key:input.idempotencyKey,serialId:row.id}).slice(0,56)}`,
    fp:fingerprint({operation:"serial_release",referenceType:input.referenceType,referenceId:input.referenceId,serialId:row.id}),actorUserId:input.actorUserId??null},transaction:tx});
 }
 return {serialTracked:true,count:rows.length};
}
export async function returnSerialUnitsInTransaction(tenantId:string,tx:any,input:{variantId:string;batchId?:string|null;referenceType:string;referenceId:string;returnReferenceId:string;quantity:string;disposition:"sellable"|"damaged"|"quarantine"|"no_restock";idempotencyKey:string;actorUserId?:string|null}) {
 const policy=await sequelize.query<any>(`SELECT serial_tracking FROM inventory.variant_batch_policies WHERE tenant_id=:tenantId AND variant_id=:variantId`,
  {replacements:{tenantId,variantId:input.variantId},type:QueryTypes.SELECT,transaction:tx});
 if(!policy[0]?.serial_tracking)return {serialTracked:false,count:0};
 const quantity=Number(input.quantity);if(!Number.isInteger(quantity)||quantity<=0)throw fail("SERIAL_TRACKED_QUANTITY_MUST_BE_INTEGER",409);
 const nextStatus=input.disposition==="sellable"?"returned":input.disposition==="no_restock"?"written_off":"quarantined";
 const rows=await sequelize.query<any>(`SELECT id FROM inventory.serial_units WHERE tenant_id=:tenantId AND variant_id=:variantId AND batch_id IS NOT DISTINCT FROM :batchId
  AND reference_type=:referenceType AND reference_id=:referenceId AND status='sold' ORDER BY serial_number LIMIT :quantity FOR UPDATE`,
  {replacements:{tenantId,...input,batchId:input.batchId??null},type:QueryTypes.SELECT,transaction:tx});
 if(rows.length!==quantity)throw fail("SERIAL_RETURN_QUANTITY_MISMATCH",409);
 for(const row of rows){
  await sequelize.query(`UPDATE inventory.serial_units SET status=:status,reference_type='bill_adjustment',reference_id=:adjustmentReference,updated_at=now()
   WHERE tenant_id=:tenantId AND id=:id`,{replacements:{tenantId,id:row.id,status:nextStatus,adjustmentReference:input.returnReferenceId},transaction:tx});
  await sequelize.query(`INSERT INTO inventory.serial_unit_events(tenant_id,serial_unit_id,from_status,to_status,reference_type,reference_id,reason,idempotency_key,request_fingerprint,actor_user_id)
   VALUES(:tenantId,:serialId,'sold',:status,'bill_adjustment',:referenceId,:reason,:key,:fp,:actorUserId)`,
   {replacements:{tenantId,serialId:row.id,status:nextStatus,referenceId:input.returnReferenceId,reason:`POS return disposition ${input.disposition}`,
    key:`serial:${fingerprint({key:input.idempotencyKey,serialId:row.id}).slice(0,56)}`,fp:fingerprint({operation:"serial_return",serialId:row.id,adjustmentId:input.returnReferenceId,status:nextStatus}),actorUserId:input.actorUserId??null},transaction:tx});
 }
 return {serialTracked:true,count:rows.length};
}
export async function issueSerialUnitsInTransaction(tenantId:string,tx:any,input:{variantId:string;warehouseId:string;locationId:string;batchId?:string|null;quantity:string;referenceType:string;referenceId:string;idempotencyKey:string;actorUserId?:string|null}) {
 const reserved=await reserveSerialUnitsInTransaction(tenantId,tx,input);
 if(!reserved.serialTracked)return reserved;
 const fulfilled=await fulfillSerialUnitsInTransaction(tenantId,tx,{variantId:input.variantId,referenceType:input.referenceType,referenceId:input.referenceId,
  quantity:input.quantity,idempotencyKey:`${input.idempotencyKey}:fulfill`,actorUserId:input.actorUserId??null,batchId:input.batchId??null});
 return {serialTracked:true,count:fulfilled.count};
}

export async function closeBatchRecall(tenantId:string,input:{recallId:string;actorUserId:string;reason:string}) {
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`UPDATE inventory.batch_recall_cases SET status='closed',closed_at=now()
   WHERE tenant_id=:tenantId AND id=:recallId AND status IN ('open','in_progress') RETURNING id,recall_number,status,closed_at`,
   {replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("RECALL_NOT_FOUND_OR_ALREADY_CLOSED",409);
  await sequelize.query(`INSERT INTO inventory.batch_recall_actions(tenant_id,recall_id,action_type,details,actor_user_id)
   VALUES(:tenantId,:recallId,'case_closed',CAST(:details AS jsonb),:actorUserId)`,
   {replacements:{tenantId,recallId:input.recallId,details:JSON.stringify({reason:input.reason}),actorUserId:input.actorUserId},transaction:tx});
  return rows[0];
 });
}

export async function transitionSerialUnitsForMovementInTransaction(tenantId:string,tx:any,input:{variantId:string;warehouseId:string;locationId:string;batchId?:string|null;
 quantity:string;fromStatus:"available"|"quarantined";toStatus:"sold"|"quarantined"|"written_off"|"available";referenceType:string;referenceId:string;idempotencyKey:string;actorUserId?:string|null;reason:string}) {
 const policy=await sequelize.query<any>(`SELECT serial_tracking FROM inventory.variant_batch_policies WHERE tenant_id=:tenantId AND variant_id=:variantId`,
  {replacements:{tenantId,variantId:input.variantId},type:QueryTypes.SELECT,transaction:tx});
 if(!policy[0]?.serial_tracking)return {serialTracked:false,count:0};
 const quantity=Number(input.quantity);if(!Number.isInteger(quantity)||quantity<=0)throw fail("SERIAL_TRACKED_QUANTITY_MUST_BE_INTEGER",409);
 const rows=await sequelize.query<any>(`SELECT id FROM inventory.serial_units WHERE tenant_id=:tenantId AND variant_id=:variantId
  AND warehouse_id=:warehouseId AND location_id=:locationId AND batch_id IS NOT DISTINCT FROM :batchId AND status=:fromStatus
  ORDER BY serial_number LIMIT :quantity FOR UPDATE`,
  {replacements:{tenantId,...input,batchId:input.batchId??null,quantity},type:QueryTypes.SELECT,transaction:tx});
 if(rows.length!==quantity)throw fail("SERIAL_MOVEMENT_QUANTITY_MISMATCH",409);
 for(const row of rows){
  await sequelize.query(`UPDATE inventory.serial_units SET status=:toStatus,reference_type=:referenceType,reference_id=:referenceId,updated_at=now()
   WHERE tenant_id=:tenantId AND id=:id`,{replacements:{tenantId,id:row.id,toStatus:input.toStatus,referenceType:input.referenceType,referenceId:input.referenceId},transaction:tx});
  await sequelize.query(`INSERT INTO inventory.serial_unit_events(tenant_id,serial_unit_id,from_status,to_status,reference_type,reference_id,reason,idempotency_key,request_fingerprint,actor_user_id)
   VALUES(:tenantId,:serialId,:fromStatus,:toStatus,:referenceType,:referenceId,:reason,:key,:fp,:actorUserId)`,
   {replacements:{tenantId,serialId:row.id,fromStatus:input.fromStatus,toStatus:input.toStatus,referenceType:input.referenceType,referenceId:input.referenceId,
    reason:input.reason,key:`serial:${fingerprint({key:input.idempotencyKey,serialId:row.id}) .slice(0,56)}`,
    fp:fingerprint({operation:"serial_stock_movement",serialId:row.id,from:input.fromStatus,to:input.toStatus,referenceId:input.referenceId}),actorUserId:input.actorUserId??null},transaction:tx});
 }
 return {serialTracked:true,count:rows.length};
}
