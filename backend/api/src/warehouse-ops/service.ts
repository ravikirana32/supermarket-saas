import { QueryTypes } from "sequelize";
import { createHash } from "node:crypto";
import { sequelize } from "../db/index.js";
import { withTenantTransaction } from "../tenancy/context.js";
import { receiveStock, transferStock, issueStock, fulfillReservation } from "../inventory/service.js";
import { reserveSerialUnitsInTransaction,releaseSerialUnitsInTransaction } from "../inventory/batch-operations-service.js";

export async function createZone(tenantId:string,input:{warehouseId:string;code:string;name:string;zoneType:string}) {
 return withTenantTransaction(tenantId,async transaction=>{
  const rows=await sequelize.query(
   `INSERT INTO warehouse_ops.zones(tenant_id,warehouse_id,code,name,zone_type)
    SELECT :tenantId,w.id,:code,:name,:zoneType FROM store.warehouses w
    WHERE w.id=:warehouseId AND w.tenant_id=:tenantId AND w.status='active'
    RETURNING id,warehouse_id,code,name,zone_type,status`,
   {replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction});
  if(!rows.length) throw Object.assign(new Error("ACTIVE_WAREHOUSE_NOT_FOUND"),{statusCode:404});
  return rows[0];
 });
}
export async function createBin(tenantId:string,input:{warehouseId:string;zoneId:string;stockLocationId:string;code:string;capacityQuantity?:string|null}) {
 return withTenantTransaction(tenantId,async transaction=>{
  const rows=await sequelize.query(
   `INSERT INTO warehouse_ops.bins(tenant_id,warehouse_id,zone_id,stock_location_id,code,capacity_quantity)
    SELECT :tenantId,z.warehouse_id,z.id,l.id,:code,:capacityQuantity
      FROM warehouse_ops.zones z JOIN inventory.stock_locations l
        ON l.id=:stockLocationId AND l.tenant_id=z.tenant_id AND l.warehouse_id=z.warehouse_id
     WHERE z.id=:zoneId AND z.warehouse_id=:warehouseId AND z.tenant_id=:tenantId
       AND z.status='active' AND l.status='active'
    RETURNING id,warehouse_id,zone_id,stock_location_id,code,status`,
   {replacements:{tenantId,...input,capacityQuantity:input.capacityQuantity??null},type:QueryTypes.SELECT,transaction});
  if(!rows.length) throw Object.assign(new Error("ZONE_OR_LOCATION_NOT_FOUND"),{statusCode:404});
  return rows[0];
 });
}
export async function createReceipt(tenantId:string,input:{warehouseId:string;receiptNumber:string;supplierReference?:string|null;notes?:string|null;purchaseOrderId?:string|null;actorUserId:string}) {
 return withTenantTransaction(tenantId,async transaction=>{
  const rows=await sequelize.query(
   `INSERT INTO warehouse_ops.receipts(tenant_id,warehouse_id,receipt_number,supplier_reference,notes,purchase_order_id,created_by)
    SELECT :tenantId,w.id,:receiptNumber,:supplierReference,:notes,po.id,:actorUserId
      FROM store.warehouses w LEFT JOIN procurement.purchase_orders po
        ON po.id=:purchaseOrderId AND po.tenant_id=w.tenant_id AND po.warehouse_id=w.id
        AND po.status IN ('approved','submitted','partially_received')
      WHERE w.id=:warehouseId AND w.tenant_id=:tenantId AND w.status='active'
        AND (:purchaseOrderId::uuid IS NULL OR po.id IS NOT NULL)
    RETURNING id,receipt_number,status,purchase_order_id`,
   {replacements:{tenantId,...input,supplierReference:input.supplierReference??null,notes:input.notes??null,
    purchaseOrderId:input.purchaseOrderId??null},type:QueryTypes.SELECT,transaction});
  if(!rows.length) throw Object.assign(new Error("ACTIVE_WAREHOUSE_NOT_FOUND"),{statusCode:404});
  return rows[0];
 });
}
export async function addReceiptLine(tenantId:string,input:{receiptId:string;variantId:string;receivingLocationId:string;expectedQuantity:string;purchaseOrderLineId?:string|null;qualityRequired?:boolean}) {
 return withTenantTransaction(tenantId,async transaction=>{
  const rows=await sequelize.query(
   `INSERT INTO warehouse_ops.receipt_lines(tenant_id,receipt_id,variant_id,receiving_location_id,expected_quantity,purchase_order_line_id,quality_required)
    SELECT :tenantId,r.id,v.id,l.id,:expectedQuantity,pol.id,:qualityRequired
      FROM warehouse_ops.receipts r
      JOIN catalogue.product_variants v ON v.id=:variantId AND v.tenant_id=r.tenant_id AND v.status='active'
      JOIN inventory.stock_locations l ON l.id=:receivingLocationId AND l.tenant_id=r.tenant_id
       AND l.warehouse_id=r.warehouse_id AND l.status='active'
      LEFT JOIN procurement.purchase_order_lines pol ON pol.id=:purchaseOrderLineId
       AND pol.tenant_id=r.tenant_id AND pol.variant_id=v.id
       AND pol.purchase_order_id=r.purchase_order_id
       AND pol.received_quantity+:expectedQuantity::numeric+
         COALESCE((SELECT sum(existing.expected_quantity-existing.received_quantity)
           FROM warehouse_ops.receipt_lines existing
          WHERE existing.purchase_order_line_id=pol.id AND existing.tenant_id=pol.tenant_id),0)
         <=pol.ordered_quantity
     WHERE r.id=:receiptId AND r.tenant_id=:tenantId AND r.status IN ('draft','submitted')
       AND ( :purchaseOrderLineId::uuid IS NULL OR pol.id IS NOT NULL )
    RETURNING id,variant_id,expected_quantity,received_quantity`,
   {replacements:{tenantId,...input,purchaseOrderLineId:input.purchaseOrderLineId??null,qualityRequired:input.qualityRequired??false},type:QueryTypes.SELECT,transaction});
  if(!rows.length) throw Object.assign(new Error("RECEIPT_OR_LOCATION_NOT_AVAILABLE"),{statusCode:409});
  return rows[0];
 });
}
export async function receiveReceiptLine(tenantId:string,input:{receiptLineId:string;quantity:string;idempotencyKey:string;batchId?:string|null;actorUserId:string}) {
 const receiptFingerprint=warehouseFingerprint({receiptLineId:input.receiptLineId,quantity:input.quantity,batchId:input.batchId??null});
 const priorPosting=await withTenantTransaction(tenantId,transaction=>sequelize.query<any>(
  `SELECT p.id,p.receipt_line_id,p.request_fingerprint,o.id AS outbox_id,o.status AS outbox_status FROM warehouse_ops.receipt_postings p
   LEFT JOIN warehouse_ops.operation_outbox o ON o.tenant_id=p.tenant_id AND o.idempotency_key=p.idempotency_key
   WHERE p.tenant_id=:tenantId AND p.idempotency_key=:idempotencyKey`,
  {replacements:{tenantId,idempotencyKey:input.idempotencyKey},type:QueryTypes.SELECT,transaction}));
 if(priorPosting.length) {
  if(priorPosting[0].receipt_line_id!==input.receiptLineId ||
     priorPosting[0].request_fingerprint!==receiptFingerprint)
   throw Object.assign(new Error("RECEIPT_IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_REQUEST"),{statusCode:409});
  if(priorPosting[0].outbox_id) await processWarehouseOutboxBatch(tenantId,10);
  const latest=priorPosting[0].outbox_id?await withTenantTransaction(tenantId,transaction=>sequelize.query<any>(
   `SELECT status,last_error FROM warehouse_ops.operation_outbox WHERE id=:id AND tenant_id=:tenantId`,
   {replacements:{tenantId,id:priorPosting[0].outbox_id},type:QueryTypes.SELECT,transaction})): [];
  return {replayed:true,outboxId:priorPosting[0].outbox_id??null,
   outboxStatus:latest[0]?.status??priorPosting[0].outbox_status??"legacy_posted",
   error:latest[0]?.last_error??null};
 }
 const context=await withTenantTransaction(tenantId,async transaction=>{
  const rows=await sequelize.query<any>(
   `SELECT rl.id,rl.variant_id,rl.receiving_location_id,rl.received_quantity::text,rl.batch_id,rl.quality_required,
      rl.purchase_order_line_id,r.warehouse_id,r.id AS receipt_id,r.status
    FROM warehouse_ops.receipt_lines rl JOIN warehouse_ops.receipts r
      ON r.id=rl.receipt_id AND r.tenant_id=rl.tenant_id
    WHERE rl.id=:receiptLineId AND rl.tenant_id=:tenantId FOR UPDATE`,
   {replacements:{tenantId,...input,batchId:input.batchId??null},type:QueryTypes.SELECT,transaction});
  const row=rows[0];
  if(!row || !["draft","submitted","receiving"].includes(row.status))
   throw Object.assign(new Error("RECEIPT_NOT_RECEIVABLE"),{statusCode:409});
  const batchPolicy=await sequelize.query<any>(
   `SELECT batch_tracking FROM inventory.variant_batch_policies WHERE tenant_id=:tenantId AND variant_id=:variantId`,
   {replacements:{tenantId,variantId:row.variant_id},type:QueryTypes.SELECT,transaction});
  const effectiveBatchId=input.batchId??row.batch_id;
  if(batchPolicy[0]?.batch_tracking&&!effectiveBatchId)
   throw Object.assign(new Error("BATCH_ID_REQUIRED"),{statusCode:400});
  if(effectiveBatchId) {
   const batch=await sequelize.query<any>(
    `SELECT id FROM inventory.batches WHERE id=:batchId AND tenant_id=:tenantId AND variant_id=:variantId AND status='active'`,
    {replacements:{tenantId,batchId:effectiveBatchId,variantId:row.variant_id},type:QueryTypes.SELECT,transaction});
   if(!batch.length) throw Object.assign(new Error("BATCH_NOT_FOUND_OR_INACTIVE"),{statusCode:409});
  }
  return row;
 });
 const queued=await withTenantTransaction(tenantId,async transaction=>{
  await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:lockKey,0))",
   {replacements:{lockKey:`${tenantId}:${input.idempotencyKey}`},transaction});
  const prior=await sequelize.query<any>(
   `SELECT id,receipt_line_id,request_fingerprint FROM warehouse_ops.receipt_postings
    WHERE tenant_id=:tenantId AND idempotency_key=:idempotencyKey`,
   {replacements:{tenantId,idempotencyKey:input.idempotencyKey},type:QueryTypes.SELECT,transaction});
  if(prior.length) {
   // Recheck under the idempotency advisory lock. The optimistic lookup above
   // can race with another request that commits while this request is waiting.
   if(prior[0].receipt_line_id!==input.receiptLineId || prior[0].request_fingerprint!==receiptFingerprint)
    throw Object.assign(new Error("RECEIPT_IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_REQUEST"),{statusCode:409});
   const out=await sequelize.query<any>(`SELECT id,status FROM warehouse_ops.operation_outbox
    WHERE tenant_id=:tenantId AND idempotency_key=:idempotencyKey`,
    {replacements:{tenantId,idempotencyKey:input.idempotencyKey},type:QueryTypes.SELECT,transaction});
   return out[0]?{...out[0],replayed:true}:{id:null,status:"legacy_replay",replayed:true};
  }
  const rows=await sequelize.query<any>(
   `UPDATE warehouse_ops.receipt_lines SET received_quantity=received_quantity+:quantity::numeric,
      batch_id=COALESCE(batch_id,:batchId),updated_at=now()
    WHERE id=:receiptLineId AND tenant_id=:tenantId
      AND (batch_id IS NULL OR :batchId IS NULL OR batch_id=:batchId)
      AND received_quantity+:quantity::numeric<=expected_quantity
    RETURNING received_quantity::text`,
   {replacements:{tenantId,...input,batchId:input.batchId??null},type:QueryTypes.SELECT,transaction});
  if(!rows.length) throw Object.assign(new Error("RECEIPT_QUANTITY_EXCEEDS_EXPECTED"),{statusCode:409});
  await sequelize.query(
   `INSERT INTO warehouse_ops.receipt_postings(tenant_id,receipt_line_id,idempotency_key,quantity,request_fingerprint)
    VALUES(:tenantId,:receiptLineId,:idempotencyKey,:quantity,:receiptFingerprint)`,
   {replacements:{tenantId,...input,receiptFingerprint},transaction});
  await sequelize.query(`UPDATE warehouse_ops.receipts SET status='receiving',updated_at=now()
   WHERE id=:receiptId AND tenant_id=:tenantId`,
   {replacements:{tenantId,receiptId:context.receipt_id},transaction});
  const event=await insertWarehouseOutboxInTransaction(tenantId,{
   operationType:"stock_receive",aggregateType:"receipt_line",aggregateId:input.receiptLineId,
   idempotencyKey:input.idempotencyKey,finalizeAction:"receipt_posted",
   payload:context.quality_required?{skipStockPost:true}:{warehouseId:context.warehouse_id,
    locationId:context.receiving_location_id,variantId:context.variant_id,batchId:input.batchId??context.batch_id,
    quantity:input.quantity,idempotencyKey:input.idempotencyKey,referenceType:"grn_line",
    referenceId:input.receiptLineId,actorUserId:input.actorUserId,notes:"GRN receipt stock posting"},
   finalizePayload:{purchaseOrderLineId:context.purchase_order_line_id??null,receivedQuantity:input.quantity}
  },transaction);
  return event;
 });
 if(queued.id) await processWarehouseOutboxBatch(tenantId,10);
 const status=queued.id?await withTenantTransaction(tenantId,transaction=>sequelize.query<any>(
  `SELECT status,last_error FROM warehouse_ops.operation_outbox WHERE id=:id AND tenant_id=:tenantId`,
  {replacements:{tenantId,id:queued.id},type:QueryTypes.SELECT,transaction})): [{status:queued.status}];
 return {replayed:queued.replayed??false,receivedQuantity:input.quantity,outboxId:queued.id,
  outboxStatus:status[0]?.status,error:status[0]?.last_error??null,
  stockPostingDeferred:context.quality_required===true};
}

export async function completeReceipt(tenantId:string,receiptId:string,actorUserId:string) {
 return withTenantTransaction(tenantId,async transaction=>{
  const rows=await sequelize.query<any>(
   `UPDATE warehouse_ops.receipts r SET status='received',received_by=:actorUserId,received_at=now(),updated_at=now()
     WHERE r.id=:receiptId AND r.tenant_id=:tenantId AND r.status IN ('receiving','submitted')
       AND EXISTS(SELECT 1 FROM warehouse_ops.receipt_lines l WHERE l.receipt_id=r.id AND l.tenant_id=r.tenant_id)
       AND NOT EXISTS(SELECT 1 FROM warehouse_ops.receipt_lines l WHERE l.receipt_id=r.id AND l.tenant_id=r.tenant_id
          AND l.received_quantity<l.expected_quantity)
       AND NOT EXISTS(SELECT 1 FROM warehouse_ops.receipt_lines l WHERE l.receipt_id=r.id AND l.tenant_id=r.tenant_id
          AND l.quality_required AND l.inspected_quantity<l.received_quantity)
     RETURNING id,receipt_number,status,received_at`,
   {replacements:{tenantId,receiptId,actorUserId},type:QueryTypes.UPDATE,transaction});
  if(!rows.length) throw Object.assign(new Error("RECEIPT_NOT_COMPLETE"),{statusCode:409});
  return rows[0];
 });
}
export async function createPutawayTask(tenantId:string,input:{receiptLineId:string;destinationLocationId:string;quantity:string}) {
 return withTenantTransaction(tenantId,async transaction=>{
  const lines=await sequelize.query<any>(
   `SELECT rl.id,rl.receiving_location_id,rl.received_quantity::text,rl.accepted_quantity::text,
     rl.putaway_quantity::text,rl.pending_putaway_quantity::text,rl.quality_required,r.warehouse_id
    FROM warehouse_ops.receipt_lines rl JOIN warehouse_ops.receipts r
     ON r.id=rl.receipt_id AND r.tenant_id=rl.tenant_id
    WHERE rl.id=:receiptLineId AND rl.tenant_id=:tenantId FOR UPDATE`,
   {replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction});
  const line=lines[0];
  if(!line) throw Object.assign(new Error("RECEIPT_LINE_NOT_FOUND"),{statusCode:404});
  const eligible=Number(line.quality_required?line.accepted_quantity:line.received_quantity)-
   Number(line.putaway_quantity)-Number(line.pending_putaway_quantity);
  if(eligible<Number(input.quantity))
   throw Object.assign(new Error("PUTAWAY_QUANTITY_OR_DESTINATION_INVALID"),{statusCode:409});
  const destinations=await sequelize.query<any>(
   `SELECT id FROM inventory.stock_locations WHERE id=:destinationLocationId AND tenant_id=:tenantId
    AND warehouse_id=:warehouseId AND status='active' AND id<>:sourceLocationId`,
   {replacements:{tenantId,destinationLocationId:input.destinationLocationId,
    warehouseId:line.warehouse_id,sourceLocationId:line.receiving_location_id},
    type:QueryTypes.SELECT,transaction});
  if(!destinations.length) throw Object.assign(new Error("PUTAWAY_DESTINATION_INVALID"),{statusCode:409});
  const rows=await sequelize.query<any>(
   `INSERT INTO warehouse_ops.putaway_tasks(tenant_id,receipt_line_id,source_location_id,destination_location_id,quantity)
    VALUES(:tenantId,:receiptLineId,:sourceLocationId,:destinationLocationId,:quantity)
    RETURNING id,quantity,status`,
   {replacements:{tenantId,receiptLineId:input.receiptLineId,sourceLocationId:line.receiving_location_id,
    destinationLocationId:input.destinationLocationId,quantity:input.quantity},type:QueryTypes.SELECT,transaction});
  await sequelize.query(`UPDATE warehouse_ops.receipt_lines SET
   pending_putaway_quantity=pending_putaway_quantity+:quantity::numeric,updated_at=now()
   WHERE id=:receiptLineId AND tenant_id=:tenantId`,
   {replacements:{tenantId,receiptLineId:input.receiptLineId,quantity:input.quantity},transaction});
  return rows[0];
 });
}

export async function completePutaway(tenantId:string,input:{taskId:string;idempotencyKey:string;actorUserId:string}) {
 const queued=await withTenantTransaction(tenantId,async transaction=>{
  const rows=await sequelize.query<any>(
   `SELECT t.id,t.quantity::text,t.source_location_id,t.destination_location_id,t.status,
     rl.variant_id,rl.batch_id,r.warehouse_id,rl.id AS receipt_line_id
    FROM warehouse_ops.putaway_tasks t
    JOIN warehouse_ops.receipt_lines rl ON rl.id=t.receipt_line_id AND rl.tenant_id=t.tenant_id
    JOIN warehouse_ops.receipts r ON r.id=rl.receipt_id AND r.tenant_id=rl.tenant_id
    WHERE t.id=:taskId AND t.tenant_id=:tenantId FOR UPDATE`,
   {replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction});
  if(!rows.length) throw Object.assign(new Error("PUTAWAY_TASK_NOT_FOUND"),{statusCode:404});
  const task=rows[0];
  const prior=await sequelize.query<any>(`SELECT id,request_fingerprint FROM warehouse_ops.operation_outbox
   WHERE tenant_id=:tenantId AND aggregate_type='putaway_task' AND aggregate_id=:taskId
    AND idempotency_key=:idempotencyKey`,
   {replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction});
  if(task.status==="completed"&&prior.length) {
   const expectedFingerprint=warehouseFingerprint({operationType:"stock_transfer",aggregateType:"putaway_task",
    aggregateId:task.id,payload:{fromWarehouseId:task.warehouse_id,fromLocationId:task.source_location_id,
     toWarehouseId:task.warehouse_id,toLocationId:task.destination_location_id,variantId:task.variant_id,
     batchId:task.batch_id??null,quantity:task.quantity,idempotencyKey:input.idempotencyKey,
     actorUserId:input.actorUserId,notes:"Warehouse put-away"},finalizeAction:"putaway_completed",
    finalizePayload:{taskId:task.id,receiptLineId:task.receipt_line_id}});
   if(prior[0].request_fingerprint!==expectedFingerprint)
    throw Object.assign(new Error("WAREHOUSE_OUTBOX_IDEMPOTENCY_CONFLICT"),{statusCode:409});
   return {id:prior[0].id,status:"completed",replayed:true};
  }
  if(task.status==="processing"&&!prior.length)
   throw Object.assign(new Error("PUTAWAY_TASK_ALREADY_PROCESSING"),{statusCode:409});
  if(task.status!=="open"&&task.status!=="processing")
   throw Object.assign(new Error("PUTAWAY_TASK_NOT_OPEN"),{statusCode:409});
  if(task.status==="open") await sequelize.query(
   `UPDATE warehouse_ops.putaway_tasks SET status='processing',updated_at=now()
    WHERE id=:taskId AND tenant_id=:tenantId AND status='open'`,
   {replacements:{tenantId,taskId:task.id},transaction});
  return insertWarehouseOutboxInTransaction(tenantId,{operationType:"stock_transfer",aggregateType:"putaway_task",
   aggregateId:task.id,idempotencyKey:input.idempotencyKey,finalizeAction:"putaway_completed",
   payload:{fromWarehouseId:task.warehouse_id,fromLocationId:task.source_location_id,
    toWarehouseId:task.warehouse_id,toLocationId:task.destination_location_id,variantId:task.variant_id,
    batchId:task.batch_id??null,quantity:task.quantity,idempotencyKey:input.idempotencyKey,
    actorUserId:input.actorUserId,notes:"Warehouse put-away"},
   finalizePayload:{taskId:task.id,receiptLineId:task.receipt_line_id}},transaction);
 });
 if(queued.replayed&&queued.status==="completed") return {taskId:input.taskId,status:"completed",replayed:true};
 await processWarehouseOutboxBatch(tenantId,10);
 const status=await withTenantTransaction(tenantId,transaction=>sequelize.query<any>(
  `SELECT status,last_error FROM warehouse_ops.operation_outbox WHERE id=:id AND tenant_id=:tenantId`,
  {replacements:{tenantId,id:queued.id},type:QueryTypes.SELECT,transaction}));
 return {taskId:input.taskId,status:status[0]?.status==="completed"?"completed":"pending",
  outboxId:queued.id,outboxStatus:status[0]?.status,error:status[0]?.last_error??null};
}

export async function createPickWave(tenantId:string,input:{warehouseId:string;waveNumber:string;actorUserId:string}) {
 return withTenantTransaction(tenantId,async transaction=>{
  const rows=await sequelize.query(
   `INSERT INTO warehouse_ops.pick_waves(tenant_id,warehouse_id,wave_number,created_by)
    SELECT :tenantId,w.id,:waveNumber,:actorUserId FROM store.warehouses w
     WHERE w.id=:warehouseId AND w.tenant_id=:tenantId AND w.status='active'
    RETURNING id,wave_number,status`,
   {replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction});
  if(!rows.length) throw Object.assign(new Error("ACTIVE_WAREHOUSE_NOT_FOUND"),{statusCode:404});
  return rows[0];
 });
}
export async function addPickTask(tenantId:string,input:{waveId:string;locationId:string;variantId:string;quantity:string;idempotencyKey:string;actorUserId:string}) {
 const requested=Number(input.quantity);
 if(!Number.isFinite(requested)||requested<=0)throw Object.assign(new Error("PICK_QUANTITY_INVALID"),{statusCode:400});
 return withTenantTransaction(tenantId,async transaction=>{
  const requestFingerprint=warehouseFingerprint({operation:"add_pick_task",waveId:input.waveId,locationId:input.locationId,variantId:input.variantId,quantity:input.quantity});
  await sequelize.query(`SELECT pg_advisory_xact_lock(hashtextextended(:scope,0))`,{replacements:{scope:`${tenantId}:pick-task:${input.idempotencyKey}`},transaction});
  const prior=await sequelize.query<any>(`SELECT request_fingerprint,response FROM warehouse_ops.pick_task_requests WHERE tenant_id=:tenantId AND idempotency_key=:key`,
   {replacements:{tenantId,key:input.idempotencyKey},type:QueryTypes.SELECT,transaction});
  if(prior.length){if(prior[0].request_fingerprint!==requestFingerprint)throw Object.assign(new Error("PICK_TASK_IDEMPOTENCY_CONFLICT"),{statusCode:409});
   return {...prior[0].response,replayed:true};}
  const context=await sequelize.query<any>(`SELECT w.id,w.warehouse_id,l.id location_id,v.id variant_id
   FROM warehouse_ops.pick_waves w JOIN inventory.stock_locations l ON l.id=:locationId AND l.tenant_id=w.tenant_id AND l.warehouse_id=w.warehouse_id
   JOIN catalogue.product_variants v ON v.id=:variantId AND v.tenant_id=w.tenant_id AND v.status='active'
   WHERE w.id=:waveId AND w.tenant_id=:tenantId AND w.status='draft' AND l.status='active' FOR UPDATE OF w`,
   {replacements:{tenantId,waveId:input.waveId,locationId:input.locationId,variantId:input.variantId},type:QueryTypes.SELECT,transaction});
  if(!context.length)throw Object.assign(new Error("PICK_WAVE_OR_LOCATION_INVALID"),{statusCode:409});
  const policy=await sequelize.query<any>(`SELECT batch_tracking,require_expiry FROM inventory.variant_batch_policies
   WHERE tenant_id=:tenantId AND variant_id=:variantId`,{replacements:{tenantId,variantId:input.variantId},type:QueryTypes.SELECT,transaction});
  const createReservedTask=async(batchId:string|null,quantity:string,batchCode?:string,expiryDate?:string)=>{
   const task=await sequelize.query<any>(`INSERT INTO warehouse_ops.pick_tasks(tenant_id,wave_id,warehouse_id,location_id,variant_id,batch_id,requested_quantity)
    VALUES(:tenantId,:waveId,:warehouseId,:locationId,:variantId,:batchId,:quantity) RETURNING id,requested_quantity::text,status,batch_id`,
    {replacements:{tenantId,waveId:input.waveId,warehouseId:context[0].warehouse_id,locationId:input.locationId,variantId:input.variantId,batchId,quantity},type:QueryTypes.SELECT,transaction});
   const balance=await sequelize.query<any>(`UPDATE inventory.stock_balances SET reserved=reserved+:quantity::numeric,version=version+1,updated_at=now()
    WHERE tenant_id=:tenantId AND warehouse_id=:warehouseId AND location_id=:locationId AND variant_id=:variantId
     AND on_hand-reserved-damaged-quarantined>=:quantity::numeric RETURNING on_hand::text,reserved::text`,
    {replacements:{tenantId,warehouseId:context[0].warehouse_id,locationId:input.locationId,variantId:input.variantId,quantity},type:QueryTypes.SELECT,transaction});
   if(!balance.length)throw Object.assign(new Error("INSUFFICIENT_AVAILABLE_STOCK_FOR_PICK"),{statusCode:409});
   if(batchId){
    const batchBalance=await sequelize.query<any>(`UPDATE inventory.batch_stock_balances SET reserved=reserved+:quantity::numeric,updated_at=now()
     WHERE tenant_id=:tenantId AND batch_id=:batchId AND warehouse_id=:warehouseId AND location_id=:locationId
      AND on_hand-reserved-damaged-quarantined>=:quantity::numeric RETURNING id`,
     {replacements:{tenantId,batchId,warehouseId:context[0].warehouse_id,locationId:input.locationId,quantity},type:QueryTypes.SELECT,transaction});
    if(!batchBalance.length)throw Object.assign(new Error("INSUFFICIENT_BATCH_AVAILABLE_STOCK_FOR_PICK"),{statusCode:409});
   }
   const reservation=await sequelize.query<any>(`INSERT INTO inventory.stock_reservations(tenant_id,warehouse_id,location_id,variant_id,batch_id,reference_type,reference_id,quantity,status)
    VALUES(:tenantId,:warehouseId,:locationId,:variantId,:batchId,'pick_task',:taskId,:quantity,'active') RETURNING id`,
    {replacements:{tenantId,warehouseId:context[0].warehouse_id,locationId:input.locationId,variantId:input.variantId,batchId,taskId:task[0].id,quantity},type:QueryTypes.SELECT,transaction});
   await sequelize.query(`UPDATE warehouse_ops.pick_tasks SET reservation_id=:reservationId WHERE id=:taskId AND tenant_id=:tenantId`,
    {replacements:{tenantId,taskId:task[0].id,reservationId:reservation[0].id},transaction});
   await sequelize.query(`INSERT INTO inventory.stock_movements(tenant_id,warehouse_id,location_id,variant_id,batch_id,movement_type,quantity_delta,on_hand_after,reserved_after,
    reference_type,reference_id,idempotency_key,notes,actor_user_id,request_fingerprint)
    VALUES(:tenantId,:warehouseId,:locationId,:variantId,:batchId,'reserve',0,:onHand,:reserved,'pick_task',:taskId,:key,
     'Warehouse pick task stock reservation',:actor,:fingerprint)`,
    {replacements:{tenantId,warehouseId:context[0].warehouse_id,locationId:input.locationId,variantId:input.variantId,batchId,onHand:balance[0].on_hand,reserved:balance[0].reserved,
     taskId:task[0].id,key:`pick-task:${task[0].id}:reserve`,actor:input.actorUserId,
     fingerprint:warehouseFingerprint({operation:"pick_task_reserve",taskId:task[0].id,batchId,quantity})},transaction});
   await reserveSerialUnitsInTransaction(tenantId,transaction,{variantId:input.variantId,warehouseId:context[0].warehouse_id,locationId:input.locationId,
    batchId,quantity,referenceType:"pick_task",referenceId:task[0].id,idempotencyKey:`pick-task:${task[0].id}:serial`,actorUserId:input.actorUserId});
   return {...task[0],reservationId:reservation[0].id,batchCode:batchCode??null,expiryDate:expiryDate??null};
  };
  const allocations:any[]=[];
  if(policy[0]?.batch_tracking){
   await sequelize.query(`SELECT id FROM inventory.batches WHERE tenant_id=:tenantId AND variant_id=:variantId AND status='active'
    AND (expiry_date IS NULL OR expiry_date>=CURRENT_DATE) ORDER BY expiry_date NULLS LAST,received_date FOR SHARE`,
    {replacements:{tenantId,variantId:input.variantId},type:QueryTypes.SELECT,transaction});
   const batches=await sequelize.query<any>(`SELECT bs.batch_id,b.batch_code,b.expiry_date,
    GREATEST(0,bs.on_hand-bs.reserved-bs.damaged-bs.quarantined)::text available
    FROM inventory.batch_stock_balances bs JOIN inventory.batches b ON b.id=bs.batch_id AND b.tenant_id=bs.tenant_id
    WHERE bs.tenant_id=:tenantId AND bs.warehouse_id=:warehouseId AND bs.location_id=:locationId AND bs.variant_id=:variantId
     AND b.status='active' AND (b.expiry_date IS NULL OR b.expiry_date>=CURRENT_DATE)
     AND (NOT :requireExpiry OR b.expiry_date IS NOT NULL)
     AND bs.on_hand>bs.reserved+bs.damaged+bs.quarantined
    ORDER BY b.expiry_date ASC NULLS LAST,b.received_date ASC,b.batch_code FOR UPDATE OF bs`,
    {replacements:{tenantId,warehouseId:context[0].warehouse_id,locationId:input.locationId,variantId:input.variantId,requireExpiry:Boolean(policy[0].require_expiry)},type:QueryTypes.SELECT,transaction});
   let remaining=requested;
   for(const batch of batches){if(remaining<=0.0005)break;const take=Math.min(remaining,Number(batch.available));if(take<=0)continue;
    allocations.push(await createReservedTask(batch.batch_id,take.toFixed(3),batch.batch_code,batch.expiry_date));remaining-=take;
   }
   if(remaining>0.0005)throw Object.assign(new Error("INSUFFICIENT_FEFO_BATCH_STOCK"),{statusCode:409});
  }else allocations.push(await createReservedTask(null,input.quantity));
  const response={tasks:allocations,batchAllocated:Boolean(policy[0]?.batch_tracking),reserved:true,replayed:false};
  await sequelize.query(`INSERT INTO warehouse_ops.pick_task_requests(tenant_id,idempotency_key,request_fingerprint,response)
   VALUES(:tenantId,:key,:fingerprint,CAST(:response AS jsonb))`,
   {replacements:{tenantId,key:input.idempotencyKey,fingerprint:requestFingerprint,response:JSON.stringify(response)},transaction});
  return response;
 });
}

export async function releasePickWave(tenantId:string,waveId:string) {
 return withTenantTransaction(tenantId,async transaction=>{
  const rows=await sequelize.query<any>(
   `UPDATE warehouse_ops.pick_waves SET status='released',released_at=now(),updated_at=now()
     WHERE id=:waveId AND tenant_id=:tenantId AND status='draft'
       AND EXISTS(SELECT 1 FROM warehouse_ops.pick_tasks t WHERE t.wave_id=:waveId AND t.tenant_id=:tenantId)
     RETURNING id,status`,
   {replacements:{tenantId,waveId},type:QueryTypes.SELECT,transaction});
  if(!rows.length) throw Object.assign(new Error("PICK_WAVE_NOT_RELEASABLE"),{statusCode:409});
  return rows[0];
 });
}
export async function cancelPickWave(tenantId:string,input:{waveId:string;actorUserId:string;reason:string}) {
 return withTenantTransaction(tenantId,async transaction=>{
  const waves=await sequelize.query<any>(`SELECT id,status FROM warehouse_ops.pick_waves WHERE tenant_id=:tenantId AND id=:waveId FOR UPDATE`,
   {replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction});
  if(!waves.length)throw Object.assign(new Error("PICK_WAVE_NOT_FOUND"),{statusCode:404});
  if(!["draft","released"].includes(waves[0].status))throw Object.assign(new Error("PICK_WAVE_NOT_CANCELLABLE"),{statusCode:409});
  const active=await sequelize.query<any>(`SELECT count(*)::int count FROM warehouse_ops.pick_tasks
   WHERE tenant_id=:tenantId AND wave_id=:waveId AND status NOT IN ('open','assigned','cancelled')`,
   {replacements:{tenantId,waveId:input.waveId},type:QueryTypes.SELECT,transaction});
  if(Number(active[0].count)>0)throw Object.assign(new Error("PICK_WAVE_HAS_CONFIRMED_TASKS"),{statusCode:409});
  const tasks=await sequelize.query<any>(`SELECT id,status,reservation_id FROM warehouse_ops.pick_tasks
   WHERE tenant_id=:tenantId AND wave_id=:waveId AND status IN ('open','assigned') FOR UPDATE`,
   {replacements:{tenantId,waveId:input.waveId},type:QueryTypes.SELECT,transaction});
  for(const task of tasks){
   if(task.reservation_id){
    const reservations=await sequelize.query<any>(`SELECT id,warehouse_id,location_id,variant_id,batch_id,quantity::text,status
     FROM inventory.stock_reservations WHERE tenant_id=:tenantId AND id=:id FOR UPDATE`,
     {replacements:{tenantId,id:task.reservation_id},type:QueryTypes.SELECT,transaction});
    const reservation=reservations[0];
    if(reservation?.status==='active'){
     const balance=await sequelize.query<any>(`UPDATE inventory.stock_balances SET reserved=reserved-:q::numeric,version=version+1,updated_at=now()
      WHERE tenant_id=:tenantId AND warehouse_id=:warehouseId AND location_id=:locationId AND variant_id=:variantId AND reserved>=:q::numeric
      RETURNING on_hand::text,reserved::text`,{replacements:{tenantId,warehouseId:reservation.warehouse_id,locationId:reservation.location_id,variantId:reservation.variant_id,q:reservation.quantity},type:QueryTypes.SELECT,transaction});
     if(!balance.length)throw Object.assign(new Error("PICK_RESERVATION_BALANCE_MISMATCH"),{statusCode:409});
     if(reservation.batch_id){const bb=await sequelize.query<any>(`UPDATE inventory.batch_stock_balances SET reserved=reserved-:q::numeric,updated_at=now()
      WHERE tenant_id=:tenantId AND batch_id=:batchId AND location_id=:locationId AND reserved>=:q::numeric RETURNING id`,
      {replacements:{tenantId,batchId:reservation.batch_id,locationId:reservation.location_id,q:reservation.quantity},type:QueryTypes.SELECT,transaction});
      if(!bb.length)throw Object.assign(new Error("PICK_BATCH_RESERVATION_BALANCE_MISMATCH"),{statusCode:409});}
     await releaseSerialUnitsInTransaction(tenantId,transaction,{variantId:reservation.variant_id,referenceType:"pick_task",referenceId:task.id,
      idempotencyKey:`pick-task:${task.id}:cancel:serial`,batchId:reservation.batch_id??null,quantity:reservation.quantity,actorUserId:input.actorUserId});
     await sequelize.query(`UPDATE inventory.stock_reservations SET status='released',updated_at=now() WHERE tenant_id=:tenantId AND id=:id`,
      {replacements:{tenantId,id:reservation.id},transaction});
     await sequelize.query(`INSERT INTO inventory.stock_movements(tenant_id,warehouse_id,location_id,variant_id,batch_id,movement_type,quantity_delta,on_hand_after,reserved_after,
      reference_type,reference_id,idempotency_key,notes,actor_user_id,request_fingerprint)
      VALUES(:tenantId,:warehouseId,:locationId,:variantId,:batchId,'release',0,:onHand,:reserved,'pick_task',:taskId,:key,:notes,:actor,:fingerprint)`,
      {replacements:{tenantId,warehouseId:reservation.warehouse_id,locationId:reservation.location_id,variantId:reservation.variant_id,batchId:reservation.batch_id??null,onHand:balance[0].on_hand,
       reserved:balance[0].reserved,taskId:task.id,key:`pick-task:${task.id}:cancel`,notes:input.reason,actor:input.actorUserId,
       fingerprint:warehouseFingerprint({operation:"pick_task_cancel_release",taskId:task.id,reason:input.reason})},transaction});
    }
   }
   await sequelize.query(`UPDATE warehouse_ops.pick_tasks SET status='cancelled',updated_at=now() WHERE tenant_id=:tenantId AND id=:taskId`,
    {replacements:{tenantId,taskId:task.id},transaction});
  }
  await sequelize.query(`UPDATE warehouse_ops.pick_waves SET status='cancelled',updated_at=now() WHERE tenant_id=:tenantId AND id=:waveId`,
   {replacements:{tenantId,waveId:input.waveId},transaction});
  return {waveId:input.waveId,status:"cancelled",cancelledTasks:tasks.length};
 });
}

export async function confirmPick(tenantId:string,input:{taskId:string;pickedQuantity:string;idempotencyKey:string;actorUserId:string}) {
 const status=Number(input.pickedQuantity);
 if(!Number.isFinite(status)||status<=0)
  throw Object.assign(new Error("PICK_QUANTITY_INVALID"),{statusCode:400});
 const queued=await withTenantTransaction(tenantId,async transaction=>{
  const rows=await sequelize.query<any>(
   `SELECT t.*,w.status AS wave_status FROM warehouse_ops.pick_tasks t
    JOIN warehouse_ops.pick_waves w ON w.id=t.wave_id AND w.tenant_id=t.tenant_id
    WHERE t.id=:taskId AND t.tenant_id=:tenantId FOR UPDATE`,
   {replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction});
  if(!rows.length) throw Object.assign(new Error("PICK_TASK_NOT_FOUND"),{statusCode:404});
  const task=rows[0];
  const prior=await sequelize.query<any>(`SELECT id FROM warehouse_ops.operation_outbox
   WHERE tenant_id=:tenantId AND aggregate_type='pick_task' AND aggregate_id=:taskId
    AND idempotency_key=:idempotencyKey`,
   {replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction});
  if(status>Number(task.requested_quantity))
   throw Object.assign(new Error("PICK_QUANTITY_INVALID"),{statusCode:400});
  if(["open","assigned"].includes(task.status)) {
   if(!["released","picking"].includes(task.wave_status))
    throw Object.assign(new Error("PICK_TASK_NOT_READY"),{statusCode:409});
   await sequelize.query(`UPDATE warehouse_ops.pick_tasks SET status='processing',updated_at=now()
    WHERE id=:taskId AND tenant_id=:tenantId AND status IN ('open','assigned')`,
    {replacements:{tenantId,taskId:input.taskId},transaction});
  } else if(!["processing","picked","short"].includes(task.status)||!prior.length) {
   throw Object.assign(new Error("PICK_TASK_ALREADY_CONFIRMED_OR_PROCESSING"),{statusCode:409});
  }
  if(!prior.length&&task.reservation_id){
   const reservation=await sequelize.query<any>(`SELECT id,warehouse_id,location_id,variant_id,batch_id,reference_type,reference_id,quantity::text
    FROM inventory.stock_reservations WHERE tenant_id=:tenantId AND id=:id AND status='active' FOR UPDATE`,
    {replacements:{tenantId,id:task.reservation_id},type:QueryTypes.SELECT,transaction});
   if(!reservation.length)throw Object.assign(new Error("PICK_TASK_RESERVATION_MISSING"),{statusCode:409});
   const reservedQuantity=Number(reservation[0].quantity),releaseQuantity=reservedQuantity-status;
   if(releaseQuantity>0.0005){
    await sequelize.query(`UPDATE inventory.stock_reservations SET quantity=:pickedQuantity::numeric,updated_at=now() WHERE tenant_id=:tenantId AND id=:id`,
     {replacements:{tenantId,id:task.reservation_id,pickedQuantity:input.pickedQuantity},transaction});
    const released=await sequelize.query<any>(`UPDATE inventory.stock_balances SET reserved=reserved-:quantity::numeric,version=version+1,updated_at=now()
     WHERE tenant_id=:tenantId AND warehouse_id=:warehouseId AND location_id=:locationId AND variant_id=:variantId AND reserved>=:quantity::numeric
     RETURNING on_hand::text,reserved::text`,{replacements:{tenantId,warehouseId:reservation[0].warehouse_id,locationId:reservation[0].location_id,
      variantId:reservation[0].variant_id,quantity:releaseQuantity.toFixed(3)},type:QueryTypes.SELECT,transaction});
    if(!released.length)throw Object.assign(new Error("PICK_RESERVATION_RELEASE_CONFLICT"),{statusCode:409});
    if(reservation[0].batch_id){
     const batchReleased=await sequelize.query<any>(`UPDATE inventory.batch_stock_balances SET reserved=reserved-:quantity::numeric,updated_at=now()
      WHERE tenant_id=:tenantId AND batch_id=:batchId AND location_id=:locationId AND reserved>=:quantity::numeric RETURNING id`,
      {replacements:{tenantId,batchId:reservation[0].batch_id,locationId:reservation[0].location_id,quantity:releaseQuantity.toFixed(3)},type:QueryTypes.SELECT,transaction});
     if(!batchReleased.length)throw Object.assign(new Error("PICK_BATCH_RESERVATION_RELEASE_CONFLICT"),{statusCode:409});
    }
    await releaseSerialUnitsInTransaction(tenantId,transaction,{variantId:reservation[0].variant_id,referenceType:"pick_task",referenceId:task.id,
     idempotencyKey:`pick-task:${task.id}:short-release:serial`,batchId:reservation[0].batch_id??null,quantity:releaseQuantity.toFixed(3),actorUserId:input.actorUserId});
    await sequelize.query(`INSERT INTO inventory.stock_movements(tenant_id,warehouse_id,location_id,variant_id,batch_id,movement_type,quantity_delta,on_hand_after,reserved_after,
     reference_type,reference_id,idempotency_key,notes,request_fingerprint)
     VALUES(:tenantId,:warehouseId,:locationId,:variantId,:batchId,'release',0,:onHand,:reserved,'pick_task',:taskId,:key,
      'Unpicked quantity released from pick task',:fingerprint)`,
     {replacements:{tenantId,warehouseId:reservation[0].warehouse_id,locationId:reservation[0].location_id,variantId:reservation[0].variant_id,batchId:reservation[0].batch_id,
      onHand:released[0].on_hand,reserved:released[0].reserved,taskId:task.id,key:`pick-task:${task.id}:short-release`,
      fingerprint:warehouseFingerprint({operation:"pick_task_short_release",taskId:task.id,quantity:releaseQuantity})},transaction});
   }
  }
  const finalStatus=status===Number(task.requested_quantity)?"picked":"short";
  return insertWarehouseOutboxInTransaction(tenantId,{operationType:"stock_issue",aggregateType:"pick_task",
   aggregateId:task.id,idempotencyKey:input.idempotencyKey,finalizeAction:"pick_completed",
   payload:{warehouseId:task.warehouse_id,locationId:task.location_id,variantId:task.variant_id,batchId:task.batch_id??null,
    reservationId:task.reservation_id??null,quantity:input.pickedQuantity,idempotencyKey:input.idempotencyKey,referenceType:"pick_task",
    referenceId:input.taskId,actorUserId:input.actorUserId,notes:"Warehouse pick confirmation"},
   finalizePayload:{taskId:task.id,waveId:task.wave_id,pickedQuantity:input.pickedQuantity,
    status:finalStatus,actorUserId:input.actorUserId}},transaction);
 });
 await processWarehouseOutboxBatch(tenantId,10);
 const result=await withTenantTransaction(tenantId,transaction=>sequelize.query<any>(
  `SELECT o.status,o.last_error,t.status AS task_status FROM warehouse_ops.operation_outbox o
   LEFT JOIN warehouse_ops.pick_tasks t ON t.id=o.aggregate_id AND t.tenant_id=o.tenant_id
   WHERE o.id=:id AND o.tenant_id=:tenantId`,
  {replacements:{tenantId,id:queued.id},type:QueryTypes.SELECT,transaction}));
 return {status:result[0]?.status==="completed"?result[0]?.task_status:"posting_pending",
  outboxId:queued.id,outboxStatus:result[0]?.status,error:result[0]?.last_error??null,replayed:queued.replayed};
}

export async function dispatchWave(tenantId:string,input:{waveId:string;dispatchNumber:string;actorUserId:string}) {
 return withTenantTransaction(tenantId,async transaction=>{
  const wave=await sequelize.query<any>(
   `SELECT id,status FROM warehouse_ops.pick_waves WHERE id=:waveId AND tenant_id=:tenantId FOR UPDATE`,
   {replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction});
  if(!wave.length||!["released","picking","picked"].includes(wave[0].status)) throw Object.assign(new Error("WAVE_NOT_DISPATCHABLE"),{statusCode:409});
  const pending=await sequelize.query<any>(
   `SELECT count(*)::int AS count FROM warehouse_ops.pick_tasks
     WHERE wave_id=:waveId AND tenant_id=:tenantId AND status NOT IN ('picked','short','cancelled')`,
   {replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction});
  if(pending[0].count) throw Object.assign(new Error("PICK_TASKS_PENDING"),{statusCode:409});
  const rows=await sequelize.query<any>(
   `INSERT INTO warehouse_ops.dispatches(tenant_id,wave_id,dispatch_number,dispatched_by,status,dispatched_at)
    VALUES(:tenantId,:waveId,:dispatchNumber,:actorUserId,'dispatched',now())
    RETURNING id,dispatch_number,status,dispatched_at`,
   {replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction});
  await sequelize.query(`UPDATE warehouse_ops.pick_waves SET status='dispatched',completed_at=now(),updated_at=now()
    WHERE id=:waveId AND tenant_id=:tenantId`,{replacements:{tenantId,...input},transaction});
  return rows[0];
 });
}
export async function createTransferOrder(tenantId:string,input:any) {
 return withTenantTransaction(tenantId,async transaction=>{
  const rows=await sequelize.query<any>(
   `INSERT INTO warehouse_ops.transfer_orders
    (tenant_id,transfer_number,from_warehouse_id,from_location_id,to_warehouse_id,to_location_id,variant_id,batch_id,quantity,idempotency_key,created_by)
    SELECT :tenantId,:transferNumber,fw.id,fl.id,tw.id,tl.id,v.id,:batchId,:quantity,:idempotencyKey,:actorUserId
      FROM store.warehouses fw,store.warehouses tw,inventory.stock_locations fl,inventory.stock_locations tl,
           catalogue.product_variants v LEFT JOIN inventory.batches b ON b.id=:batchId AND b.tenant_id=:tenantId AND b.variant_id=v.id AND b.status='active'
     WHERE fw.id=:fromWarehouseId AND fw.tenant_id=:tenantId AND fw.status='active'
       AND tw.id=:toWarehouseId AND tw.tenant_id=:tenantId AND tw.status='active'
       AND fl.id=:fromLocationId AND fl.tenant_id=:tenantId AND fl.warehouse_id=fw.id
       AND tl.id=:toLocationId AND tl.tenant_id=:tenantId AND tl.warehouse_id=tw.id
       AND v.id=:variantId AND v.tenant_id=:tenantId AND v.status='active'
       AND (:batchId::uuid IS NULL OR b.id IS NOT NULL)
       AND (NOT EXISTS(SELECT 1 FROM inventory.variant_batch_policies bp
         WHERE bp.tenant_id=:tenantId AND bp.variant_id=v.id AND bp.batch_tracking) OR b.id IS NOT NULL)
       AND fl.id<>tl.id
    RETURNING id,transfer_number,status`,
   {replacements:{tenantId,...input,batchId:input.batchId??null},type:QueryTypes.SELECT,transaction});
  if(!rows.length) throw Object.assign(new Error("TRANSFER_REFERENCE_INVALID"),{statusCode:400});
  return rows[0];
 });
}
export async function transitionTransfer(tenantId:string,input:{transferId:string;action:"approve"|"dispatch"|"receive"|"cancel";actorUserId:string}) {
 const t=await withTenantTransaction(tenantId,async transaction=>{
  const rows=await sequelize.query<any>(
   `SELECT * FROM warehouse_ops.transfer_orders WHERE id=:transferId AND tenant_id=:tenantId FOR UPDATE`,
   {replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction});
  if(!rows.length) throw Object.assign(new Error("TRANSFER_NOT_FOUND"),{statusCode:404});
  return rows[0];
 });
 if(input.action==="approve") {
  return withTenantTransaction(tenantId,async transaction=>{
   const changed=await sequelize.query<any>(`UPDATE warehouse_ops.transfer_orders
    SET status='approved',approved_by=:actorUserId,updated_at=now()
    WHERE id=:transferId AND tenant_id=:tenantId AND status='draft' RETURNING id`,
    {replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction});
   if(!changed.length) throw Object.assign(new Error("TRANSFER_STATE_INVALID"),{statusCode:409});
   await sequelize.query(`INSERT INTO warehouse_ops.transfer_events
    (tenant_id,transfer_id,event_type,quantity,idempotency_key,request_fingerprint,actor_user_id)
    VALUES(:tenantId,:transferId,'approved',0,:key,:fingerprint,:actorUserId)`,
    {replacements:{tenantId,transferId:t.id,key:`approved:${t.id}`,
     fingerprint:warehouseFingerprint({transferId:t.id,action:"approve"}),actorUserId:input.actorUserId},transaction});
   return {status:"approved"};
  });
 }
 if(input.action==="dispatch") {
  const key=warehouseDerivedKey(t.idempotency_key,"dispatch");
  const queued=await withTenantTransaction(tenantId,async transaction=>{
   const rows=await sequelize.query<any>(`SELECT * FROM warehouse_ops.transfer_orders
    WHERE id=:transferId AND tenant_id=:tenantId FOR UPDATE`,
    {replacements:{tenantId,transferId:t.id},type:QueryTypes.SELECT,transaction});
   const current=rows[0];
   const prior=await sequelize.query<any>(`SELECT id FROM warehouse_ops.operation_outbox
    WHERE tenant_id=:tenantId AND aggregate_type='transfer' AND aggregate_id=:transferId AND idempotency_key=:key`,
    {replacements:{tenantId,transferId:t.id,key},type:QueryTypes.SELECT,transaction});
   if(current.status==="approved"&&!prior.length) {
    const transitioned=await sequelize.query<any>(`UPDATE warehouse_ops.transfer_orders SET status='dispatching',updated_at=now()
     WHERE id=:transferId AND tenant_id=:tenantId AND status='approved' RETURNING id`,
     {replacements:{tenantId,transferId:t.id},type:QueryTypes.SELECT,transaction});
    if(!transitioned.length) throw Object.assign(new Error("TRANSFER_STATE_INVALID"),{statusCode:409});
   } else if(!prior.length) throw Object.assign(new Error("TRANSFER_STATE_INVALID"),{statusCode:409});
   return insertWarehouseOutboxInTransaction(tenantId,{operationType:"stock_issue",aggregateType:"transfer",
    aggregateId:current.id,idempotencyKey:key,finalizeAction:"transfer_dispatched",
    payload:{warehouseId:current.from_warehouse_id,locationId:current.from_location_id,variantId:current.variant_id,
     batchId:current.batch_id??null,quantity:String(current.quantity),idempotencyKey:key,actorUserId:input.actorUserId,
     referenceType:"warehouse_transfer",referenceId:current.id,notes:`Dispatch ${current.transfer_number}`},
    finalizePayload:{transferId:current.id,quantity:String(current.quantity),actorUserId:input.actorUserId}},transaction);
  });
  await processWarehouseOutboxBatch(tenantId,10);
  const status=await withTenantTransaction(tenantId,transaction=>sequelize.query<any>(
   `SELECT status,last_error FROM warehouse_ops.operation_outbox WHERE id=:id AND tenant_id=:tenantId`,
   {replacements:{tenantId,id:queued.id},type:QueryTypes.SELECT,transaction}));
  return {status:status[0]?.status==="completed"?"in_transit":"dispatch_pending",outboxId:queued.id,
   outboxStatus:status[0]?.status,error:status[0]?.last_error??null};
 }
 if(input.action==="receive") {
  const key=warehouseDerivedKey(t.idempotency_key,"receive");
  const queued=await withTenantTransaction(tenantId,async transaction=>{
   const rows=await sequelize.query<any>(`SELECT * FROM warehouse_ops.transfer_orders
    WHERE id=:transferId AND tenant_id=:tenantId FOR UPDATE`,
    {replacements:{tenantId,transferId:t.id},type:QueryTypes.SELECT,transaction});
   const current=rows[0];
   const prior=await sequelize.query<any>(`SELECT id,payload FROM warehouse_ops.operation_outbox
    WHERE tenant_id=:tenantId AND aggregate_type='transfer' AND aggregate_id=:transferId AND idempotency_key=:key`,
    {replacements:{tenantId,transferId:t.id,key},type:QueryTypes.SELECT,transaction});
   let receiveQuantity:string;
   if(prior.length) {
    receiveQuantity=String(prior[0].payload?.quantity??current.quantity);
   } else {
    if(!["in_transit","partially_received"].includes(current.status))
     throw Object.assign(new Error("TRANSFER_STATE_INVALID"),{statusCode:409});
    const outstanding=Number(current.quantity)-Number(current.received_quantity??0)-
     Number(current.damaged_quantity??0)-Number(current.lost_quantity??0)-Number(current.pending_receive_quantity??0);
    if(outstanding<=0) throw Object.assign(new Error("TRANSFER_HAS_NO_OUTSTANDING_QUANTITY"),{statusCode:409});
    receiveQuantity=String(outstanding);
    const reserved=await sequelize.query<any>(`UPDATE warehouse_ops.transfer_orders
     SET pending_receive_quantity=pending_receive_quantity+:quantity::numeric,updated_at=now()
     WHERE id=:transferId AND tenant_id=:tenantId
      AND received_quantity+damaged_quantity+lost_quantity+pending_receive_quantity+:quantity::numeric<=quantity
     RETURNING id`,
     {replacements:{tenantId,transferId:t.id,quantity:receiveQuantity},type:QueryTypes.SELECT,transaction});
    if(!reserved.length) throw Object.assign(new Error("TRANSFER_RECEIVE_RESERVATION_CONFLICT"),{statusCode:409});
   }
   return insertWarehouseOutboxInTransaction(tenantId,{operationType:"stock_receive",aggregateType:"transfer",
    aggregateId:current.id,idempotencyKey:key,finalizeAction:"transfer_received",
    payload:{warehouseId:current.to_warehouse_id,locationId:current.to_location_id,variantId:current.variant_id,
     batchId:current.batch_id??null,quantity:receiveQuantity,idempotencyKey:key,actorUserId:input.actorUserId,
     referenceType:"warehouse_transfer",referenceId:current.id,notes:`Receive ${current.transfer_number}`},
    finalizePayload:{transferId:current.id,quantity:receiveQuantity,actorUserId:input.actorUserId}},transaction);
  });
  await processWarehouseOutboxBatch(tenantId,10);
  const status=await withTenantTransaction(tenantId,transaction=>sequelize.query<any>(
   `SELECT status,last_error FROM warehouse_ops.operation_outbox WHERE id=:id AND tenant_id=:tenantId`,
   {replacements:{tenantId,id:queued.id},type:QueryTypes.SELECT,transaction}));
  return {status:status[0]?.status==="completed"?"received":"receipt_pending",outboxId:queued.id,
   outboxStatus:status[0]?.status,error:status[0]?.last_error??null};
 }
 if(input.action==="cancel") {
  return withTenantTransaction(tenantId,async transaction=>{
   const changed=await sequelize.query<any>(`UPDATE warehouse_ops.transfer_orders SET status='cancelled',updated_at=now()
    WHERE id=:transferId AND tenant_id=:tenantId AND status IN ('draft','approved') RETURNING id`,
    {replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction});
   if(!changed.length) throw Object.assign(new Error("TRANSFER_CANNOT_CANCEL"),{statusCode:409});
   await sequelize.query(`INSERT INTO warehouse_ops.transfer_events
    (tenant_id,transfer_id,event_type,quantity,idempotency_key,request_fingerprint,actor_user_id)
    VALUES(:tenantId,:transferId,'cancelled',0,:key,:fingerprint,:actorUserId)`,
    {replacements:{tenantId,transferId:t.id,key:`cancelled:${t.id}`,
     fingerprint:warehouseFingerprint({transferId:t.id,action:"cancel"}),actorUserId:input.actorUserId},transaction});
   return {status:"cancelled"};
  });
 }
 throw Object.assign(new Error("TRANSFER_ACTION_INVALID"),{statusCode:400});
}


/** Reconcile a dispatched transfer in one idempotent business operation.
 * Good units become destination on-hand; damaged/lost units remain explicit
 * in the transfer event ledger and are not silently received as saleable stock.
 */
export async function reconcileTransfer(tenantId:string,input:{
 transferId:string;receivedQuantity:string;damagedQuantity:string;lostQuantity:string;
 idempotencyKey:string;reasonCode?:string|null;notes?:string|null;actorUserId:string
}) {
 const amounts=[input.receivedQuantity,input.damagedQuantity,input.lostQuantity].map(Number);
 if(amounts.some(v=>!Number.isFinite(v)||v<0)||amounts.every(v=>v===0))
  throw Object.assign(new Error("TRANSFER_RECONCILIATION_QUANTITY_INVALID"),{statusCode:400});
 if((amounts[1]>0||amounts[2]>0)&&!input.reasonCode)
  throw Object.assign(new Error("TRANSFER_DISCREPANCY_REASON_REQUIRED"),{statusCode:400});
 const fingerprint=warehouseFingerprint({transferId:input.transferId,receivedQuantity:input.receivedQuantity,
  damagedQuantity:input.damagedQuantity,lostQuantity:input.lostQuantity,
  reasonCode:input.reasonCode??null,notes:input.notes??null});
 const queued=await withTenantTransaction(tenantId,async transaction=>{
  const rows=await sequelize.query<any>(`SELECT * FROM warehouse_ops.transfer_orders
   WHERE id=:transferId AND tenant_id=:tenantId FOR UPDATE`,
   {replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction});
  if(!rows.length) throw Object.assign(new Error("TRANSFER_NOT_FOUND"),{statusCode:404});
  const t=rows[0];
  const prior=await sequelize.query<any>(`SELECT id FROM warehouse_ops.operation_outbox
   WHERE tenant_id=:tenantId AND aggregate_type='transfer' AND aggregate_id=:transferId
    AND idempotency_key=:idempotencyKey`,
   {replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction});
  if(!prior.length) {
   if(!["in_transit","partially_received","exception"].includes(t.status))
    throw Object.assign(new Error("TRANSFER_NOT_RECEIVABLE"),{statusCode:409});
   const outstanding=Number(t.quantity)-Number(t.received_quantity)-Number(t.damaged_quantity)-
    Number(t.lost_quantity)-Number(t.pending_receive_quantity??0);
   if(amounts.reduce((a,b)=>a+b,0)>outstanding+0.000001)
    throw Object.assign(new Error("TRANSFER_RECONCILIATION_EXCEEDS_OUTSTANDING"),{statusCode:409});
   const reserved=await sequelize.query<any>(`UPDATE warehouse_ops.transfer_orders
    SET pending_receive_quantity=pending_receive_quantity+:totalQuantity::numeric,updated_at=now()
    WHERE id=:transferId AND tenant_id=:tenantId
     AND received_quantity+damaged_quantity+lost_quantity+pending_receive_quantity+:totalQuantity::numeric<=quantity
    RETURNING id`,
    {replacements:{tenantId,transferId:t.id,totalQuantity:String(amounts.reduce((a,b)=>a+b,0))},type:QueryTypes.SELECT,transaction});
   if(!reserved.length) throw Object.assign(new Error("TRANSFER_RECONCILIATION_RESERVATION_CONFLICT"),{statusCode:409});
  }
  const payload:any={skipStockPost:amounts[0]===0};
  if(amounts[0]>0) Object.assign(payload,{warehouseId:t.to_warehouse_id,locationId:t.to_location_id,
   variantId:t.variant_id,batchId:t.batch_id??null,quantity:input.receivedQuantity,
   idempotencyKey:warehouseDerivedKey(input.idempotencyKey,"good"),actorUserId:input.actorUserId,
   referenceType:"warehouse_transfer",referenceId:t.id,notes:`Receive ${t.transfer_number}`});
  return insertWarehouseOutboxInTransaction(tenantId,{operationType:"stock_receive",aggregateType:"transfer",
   aggregateId:t.id,idempotencyKey:input.idempotencyKey,payload,finalizeAction:"transfer_reconciled",
   finalizePayload:{transferId:t.id,receivedQuantity:input.receivedQuantity,damagedQuantity:input.damagedQuantity,
    lostQuantity:input.lostQuantity,idempotencyKey:input.idempotencyKey,fingerprint,
    reasonCode:input.reasonCode??null,notes:input.notes??null,actorUserId:input.actorUserId}},transaction);
 });
 await processWarehouseOutboxBatch(tenantId,10);
 const status=await withTenantTransaction(tenantId,transaction=>sequelize.query<any>(
  `SELECT status,last_error FROM warehouse_ops.operation_outbox WHERE id=:id AND tenant_id=:tenantId`,
  {replacements:{tenantId,id:queued.id},type:QueryTypes.SELECT,transaction}));
 const transfer=await getTransfer(tenantId,input.transferId);
 return {replayed:queued.replayed,outboxId:queued.id,outboxStatus:status[0]?.status,
  pending:status[0]?.status!=="completed",error:status[0]?.last_error??null,transfer};
}

export async function getTransfer(tenantId:string,transferId:string) {
 return withTenantTransaction(tenantId,async transaction=>{
  const transfers=await sequelize.query<any>(
   `SELECT id,transfer_number,from_warehouse_id,from_location_id,to_warehouse_id,to_location_id,
    variant_id,batch_id,quantity::text,status,received_quantity::text,damaged_quantity::text,lost_quantity::text,pending_receive_quantity::text,
    dispatched_at,received_at,created_at,updated_at
    FROM warehouse_ops.transfer_orders WHERE id=:transferId AND tenant_id=:tenantId`,
   {replacements:{tenantId,transferId},type:QueryTypes.SELECT,transaction});
  if(!transfers.length) throw Object.assign(new Error("TRANSFER_NOT_FOUND"),{statusCode:404});
  const events=await sequelize.query<any>(
   `SELECT event_type,quantity::text,idempotency_key,reason_code,notes,actor_user_id,created_at
    FROM warehouse_ops.transfer_events WHERE transfer_id=:transferId AND tenant_id=:tenantId
    ORDER BY created_at,id`,
   {replacements:{tenantId,transferId},type:QueryTypes.SELECT,transaction});
  return {...transfers[0],events};
 });
}

export async function listTransfers(tenantId:string,input:{status?:string;limit?:number}) {
 return withTenantTransaction(tenantId,async transaction=>sequelize.query<any>(
  `SELECT id,transfer_number,from_warehouse_id,to_warehouse_id,variant_id,batch_id,quantity::text,status,
   received_quantity::text,damaged_quantity::text,lost_quantity::text,pending_receive_quantity::text,dispatched_at,received_at,created_at
   FROM warehouse_ops.transfer_orders WHERE tenant_id=:tenantId
   AND (:status IS NULL OR status=:status) ORDER BY created_at DESC LIMIT :limit`,
  {replacements:{tenantId,status:input.status??null,limit:Math.min(Math.max(input.limit??50,1),200)},
   type:QueryTypes.SELECT,transaction}));
}


/** Quality-required GRN lines hold stock outside saleable inventory until inspected.
 * Accepted units are posted to inventory; rejected units remain off-ledger for supplier disposition.
 */
export async function inspectReceiptLine(tenantId:string,input:{
 receiptId:string;receiptLineId:string;acceptedQuantity:string;rejectedQuantity:string;idempotencyKey:string;
 reasonCode?:string|null;notes?:string|null;actorUserId:string
}) {
 const accepted=Number(input.acceptedQuantity),rejected=Number(input.rejectedQuantity);
 if(!Number.isFinite(accepted)||!Number.isFinite(rejected)||accepted<0||rejected<0||accepted+rejected<=0)
  throw Object.assign(new Error("INSPECTION_QUANTITY_INVALID"),{statusCode:400});
 if(rejected>0&&!input.reasonCode)
  throw Object.assign(new Error("REJECTION_REASON_REQUIRED"),{statusCode:400});
 const fingerprint=createHash("sha256").update(JSON.stringify({
  receiptId:input.receiptId,receiptLineId:input.receiptLineId,acceptedQuantity:input.acceptedQuantity,
  rejectedQuantity:input.rejectedQuantity,reasonCode:input.reasonCode??null,notes:input.notes??null
 })).digest("hex");
 const reservation=await withTenantTransaction(tenantId,async transaction=>{
  const prior=await sequelize.query<any>(
   `SELECT request_fingerprint,accepted_quantity::text,rejected_quantity::text
    FROM warehouse_ops.receipt_inspections WHERE tenant_id=:tenantId AND idempotency_key=:idempotencyKey`,
   {replacements:{tenantId,idempotencyKey:input.idempotencyKey},type:QueryTypes.SELECT,transaction});
  if(prior.length) {
   if(prior[0].request_fingerprint!==fingerprint)
    throw Object.assign(new Error("IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_REQUEST"),{statusCode:409});
   const existingOutbox=await sequelize.query<any>(
    `SELECT id,status FROM warehouse_ops.operation_outbox WHERE tenant_id=:tenantId AND idempotency_key=:key`,
    {replacements:{tenantId,key:`${input.idempotencyKey}:accepted`},type:QueryTypes.SELECT,transaction});
   return {replayed:true,acceptedQuantity:Number(prior[0].accepted_quantity),
    rejectedQuantity:Number(prior[0].rejected_quantity),outboxId:existingOutbox[0]?.id??null};
  }
  const rows=await sequelize.query<any>(
   `SELECT rl.id,rl.variant_id,rl.batch_id,rl.receiving_location_id,rl.quality_required,
      rl.received_quantity::text,rl.inspected_quantity::text,rl.rejected_quantity::text,r.warehouse_id
    FROM warehouse_ops.receipt_lines rl JOIN warehouse_ops.receipts r
     ON r.id=rl.receipt_id AND r.tenant_id=rl.tenant_id
    WHERE rl.id=:receiptLineId AND r.id=:receiptId AND rl.tenant_id=:tenantId FOR UPDATE`,
   {replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction});
  const line=rows[0];
  if(!line) throw Object.assign(new Error("RECEIPT_LINE_NOT_FOUND"),{statusCode:404});
  if(!line.quality_required) throw Object.assign(new Error("QUALITY_INSPECTION_NOT_REQUIRED"),{statusCode:409});
  if(accepted+rejected>Number(line.received_quantity)-Number(line.inspected_quantity)+0.000001)
   throw Object.assign(new Error("INSPECTION_EXCEEDS_UNINSPECTED_RECEIPT"),{statusCode:409});
  const inspected=Number(line.inspected_quantity)+accepted+rejected;
  const cumulativeRejected=Number(line.rejected_quantity??0)+rejected;
  const status=inspected>=Number(line.received_quantity)-0.000001?(cumulativeRejected>0?"failed":"passed"):"partial";
  await sequelize.query(
   `UPDATE warehouse_ops.receipt_lines SET inspected_quantity=inspected_quantity+:delta::numeric,
     accepted_quantity=accepted_quantity+:acceptedQuantity::numeric,
     rejected_quantity=rejected_quantity+:rejectedQuantity::numeric,inspection_status=:status,updated_at=now()
    WHERE id=:receiptLineId AND tenant_id=:tenantId`,
   {replacements:{tenantId,...input,delta:accepted+rejected,status},transaction});
  await sequelize.query(
   `INSERT INTO warehouse_ops.receipt_inspections
    (tenant_id,receipt_line_id,accepted_quantity,rejected_quantity,reason_code,notes,idempotency_key,
     request_fingerprint,inspected_by)
    VALUES(:tenantId,:receiptLineId,:acceptedQuantity,:rejectedQuantity,:reasonCode,:notes,
     :idempotencyKey,:fingerprint,:actorUserId)`,
   {replacements:{tenantId,...input,fingerprint,reasonCode:input.reasonCode??null,notes:input.notes??null},transaction});
  const key=warehouseDerivedKey(input.idempotencyKey,"accepted");
  const event=await insertWarehouseOutboxInTransaction(tenantId,{
   operationType:"stock_receive",aggregateType:"receipt_inspection",aggregateId:input.receiptLineId,
   idempotencyKey:key,finalizeAction:"none",
   payload:accepted===0?{skipStockPost:true}:{warehouseId:line.warehouse_id,locationId:line.receiving_location_id,
    variantId:line.variant_id,batchId:line.batch_id??null,quantity:String(accepted),idempotencyKey:key,
    referenceType:"grn_inspection",referenceId:input.receiptLineId,actorUserId:input.actorUserId,
    notes:"Quality-inspected accepted quantity"}
  },transaction);
  return {replayed:false,acceptedQuantity:accepted,rejectedQuantity:rejected,outboxId:event.id};
 });
 if(reservation.outboxId) await processWarehouseOutboxBatch(tenantId,10);
 const status=reservation.outboxId?await withTenantTransaction(tenantId,transaction=>sequelize.query<any>(
  `SELECT status,last_error FROM warehouse_ops.operation_outbox WHERE id=:id AND tenant_id=:tenantId`,
  {replacements:{tenantId,id:reservation.outboxId},type:QueryTypes.SELECT,transaction})): [];
 return {replayed:reservation.replayed,acceptedQuantity:reservation.acceptedQuantity,
  rejectedQuantity:reservation.rejectedQuantity,status:reservation.replayed?"replayed":
   (status[0]?.status==="completed"?"recorded":"posting_pending"),
  outboxId:reservation.outboxId,outboxStatus:status[0]?.status,error:status[0]?.last_error??null};
}


type WarehouseOutboxInput = {
 operationType:"stock_issue"|"stock_receive"|"stock_transfer";
 aggregateType:string;aggregateId:string;idempotencyKey:string;
 payload:Record<string,any>;finalizeAction:"none"|"transfer_dispatched"|"transfer_received"|
  "transfer_reconciled"|"putaway_completed"|"receipt_posted"|"pick_completed";
 finalizePayload?:Record<string,any>;
};
const warehouseFingerprint=(value:unknown)=>createHash("sha256").update(JSON.stringify(value)).digest("hex");
const warehouseDerivedKey=(key:string,suffix:string)=>`${suffix}:${createHash("sha256").update(key).digest("hex").slice(0,40)}`;

async function insertWarehouseOutboxInTransaction(tenantId:string,input:WarehouseOutboxInput,transaction:any) {
 const fingerprint=warehouseFingerprint({operationType:input.operationType,aggregateType:input.aggregateType,
  aggregateId:input.aggregateId,payload:input.payload,finalizeAction:input.finalizeAction,
  finalizePayload:input.finalizePayload??{}});
 await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:key,0))",
  {replacements:{key:`warehouse-outbox:${tenantId}:${input.idempotencyKey}`},transaction});
 const prior=await sequelize.query<any>(
  `SELECT id,request_fingerprint,status FROM warehouse_ops.operation_outbox
   WHERE tenant_id=:tenantId AND idempotency_key=:idempotencyKey`,
  {replacements:{tenantId,idempotencyKey:input.idempotencyKey},type:QueryTypes.SELECT,transaction});
 if(prior.length) {
  if(prior[0].request_fingerprint!==fingerprint)
   throw Object.assign(new Error("WAREHOUSE_OUTBOX_IDEMPOTENCY_CONFLICT"),{statusCode:409});
  return {id:prior[0].id,status:prior[0].status,replayed:true};
 }
 const rows=await sequelize.query<any>(
  `INSERT INTO warehouse_ops.operation_outbox
   (tenant_id,operation_type,aggregate_type,aggregate_id,idempotency_key,request_fingerprint,
    payload,finalize_action,finalize_payload)
   VALUES(:tenantId,:operationType,:aggregateType,:aggregateId,:idempotencyKey,:fingerprint,
    CAST(:payload AS jsonb),:finalizeAction,CAST(:finalizePayload AS jsonb))
   RETURNING id,status`,
  {replacements:{tenantId,...input,fingerprint,payload:JSON.stringify(input.payload),
   finalizePayload:JSON.stringify(input.finalizePayload??{})},type:QueryTypes.SELECT,transaction});
 return {id:rows[0].id,status:rows[0].status,replayed:false};
}
export async function enqueueWarehouseOperation(tenantId:string,input:WarehouseOutboxInput) {
 return withTenantTransaction(tenantId,transaction=>insertWarehouseOutboxInTransaction(tenantId,input,transaction));
}

async function finalizeWarehouseOperation(tenantId:string,event:any,transaction:any) {
 const p=event.finalize_payload??{};
 if(event.finalize_action==="transfer_dispatched") {
  const changed=await sequelize.query<any>(`UPDATE warehouse_ops.transfer_orders SET status='in_transit',
   dispatched_at=COALESCE(dispatched_at,now()),updated_at=now()
   WHERE id=:id AND tenant_id=:tenantId AND status='dispatching' RETURNING id`,
   {replacements:{tenantId,id:p.transferId},type:QueryTypes.SELECT,transaction});
  if(!changed.length) throw Object.assign(new Error("TRANSFER_DISPATCH_FINALIZE_CONFLICT"),{statusCode:409});
  await sequelize.query(`INSERT INTO warehouse_ops.transfer_events
   (tenant_id,transfer_id,event_type,quantity,idempotency_key,request_fingerprint,actor_user_id)
   VALUES(:tenantId,:id,'dispatched',:quantity,:key,:fingerprint,:actorUserId)`,
   {replacements:{tenantId,id:p.transferId,quantity:p.quantity,key:`event:${event.id}`,
    fingerprint:event.request_fingerprint,actorUserId:p.actorUserId??null},transaction});
 }
 if(event.finalize_action==="transfer_received") {
  const changed=await sequelize.query<any>(`UPDATE warehouse_ops.transfer_orders SET
   received_quantity=received_quantity+:quantity::numeric,
   pending_receive_quantity=pending_receive_quantity-:quantity::numeric,
   status=CASE WHEN received_quantity+:quantity::numeric+damaged_quantity+lost_quantity>=quantity
    THEN 'received' ELSE 'partially_received' END,
   received_at=CASE WHEN received_quantity+:quantity::numeric+damaged_quantity+lost_quantity>=quantity
    THEN COALESCE(received_at,now()) ELSE received_at END,
   closed_at=CASE WHEN received_quantity+:quantity::numeric+damaged_quantity+lost_quantity>=quantity
    THEN now() ELSE closed_at END,updated_at=now()
   WHERE id=:id AND tenant_id=:tenantId AND status IN ('in_transit','partially_received')
    AND pending_receive_quantity>=:quantity::numeric
    AND received_quantity+:quantity::numeric+damaged_quantity+lost_quantity<=quantity RETURNING id`,
   {replacements:{tenantId,id:p.transferId,quantity:p.quantity},type:QueryTypes.SELECT,transaction});
  if(!changed.length) throw Object.assign(new Error("TRANSFER_RECEIVE_FINALIZE_CONFLICT"),{statusCode:409});
  await sequelize.query(`INSERT INTO warehouse_ops.transfer_events
   (tenant_id,transfer_id,event_type,quantity,idempotency_key,request_fingerprint,actor_user_id)
   VALUES(:tenantId,:id,'received',:quantity,:key,:fingerprint,:actorUserId)`,
   {replacements:{tenantId,id:p.transferId,quantity:p.quantity,key:`event:${event.id}`,
    fingerprint:event.request_fingerprint,actorUserId:p.actorUserId??null},transaction});
 }
 if(event.finalize_action==="transfer_reconciled") {
  const amounts=[Number(p.receivedQuantity),Number(p.damagedQuantity),Number(p.lostQuantity)];
  const current=await sequelize.query<any>(
   `SELECT * FROM warehouse_ops.transfer_orders WHERE id=:transferId AND tenant_id=:tenantId FOR UPDATE`,
   {replacements:{tenantId,transferId:p.transferId},type:QueryTypes.SELECT,transaction});
  if(!current.length) throw new Error("TRANSFER_NOT_FOUND_DURING_OUTBOX_FINALIZE");
  const t=current[0];
  const reservedTotal=amounts.reduce((a,b)=>a+b,0);
  if(reservedTotal>Number(t.pending_receive_quantity??0)+0.000001)
   throw Object.assign(new Error("TRANSFER_RECONCILIATION_RESERVATION_LOST"),{statusCode:409});
  const common={tenantId,transferId:p.transferId,idempotencyKey:p.idempotencyKey,
   fingerprint:p.fingerprint,reasonCode:p.reasonCode??null,notes:p.notes??null,actorUserId:p.actorUserId};
  await sequelize.query(`INSERT INTO warehouse_ops.transfer_events
   (tenant_id,transfer_id,event_type,quantity,idempotency_key,request_fingerprint,reason_code,notes,actor_user_id)
   VALUES(:tenantId,:transferId,'received',:receivedQuantity,:idempotencyKey,:fingerprint,:reasonCode,:notes,:actorUserId)`,
   {replacements:{...common,receivedQuantity:p.receivedQuantity},transaction});
  if(amounts[1]>0) await sequelize.query(`INSERT INTO warehouse_ops.transfer_events
   (tenant_id,transfer_id,event_type,quantity,idempotency_key,request_fingerprint,reason_code,notes,actor_user_id)
   VALUES(:tenantId,:transferId,'damage_reported',:damagedQuantity,:eventKey,:fingerprint,:reasonCode,:notes,:actorUserId)`,
   {replacements:{...common,damagedQuantity:p.damagedQuantity,eventKey:warehouseDerivedKey(p.idempotencyKey,"damage")},transaction});
  if(amounts[2]>0) await sequelize.query(`INSERT INTO warehouse_ops.transfer_events
   (tenant_id,transfer_id,event_type,quantity,idempotency_key,request_fingerprint,reason_code,notes,actor_user_id)
   VALUES(:tenantId,:transferId,'loss_reported',:lostQuantity,:eventKey,:fingerprint,:reasonCode,:notes,:actorUserId)`,
   {replacements:{...common,lostQuantity:p.lostQuantity,eventKey:warehouseDerivedKey(p.idempotencyKey,"loss")},transaction});
  const updated=await sequelize.query<any>(`UPDATE warehouse_ops.transfer_orders SET
   received_quantity=received_quantity+:receivedQuantity::numeric,
   damaged_quantity=damaged_quantity+:damagedQuantity::numeric,
   lost_quantity=lost_quantity+:lostQuantity::numeric,
   pending_receive_quantity=pending_receive_quantity-(:receivedQuantity::numeric+:damagedQuantity::numeric+:lostQuantity::numeric),
   status=CASE WHEN received_quantity+:receivedQuantity::numeric+damaged_quantity+:damagedQuantity::numeric+
    lost_quantity+:lostQuantity::numeric>=quantity THEN 'received' ELSE 'partially_received' END,
   received_at=CASE WHEN received_quantity+:receivedQuantity::numeric+damaged_quantity+:damagedQuantity::numeric+
    lost_quantity+:lostQuantity::numeric>=quantity THEN COALESCE(received_at,now()) ELSE received_at END,
   closed_at=CASE WHEN received_quantity+:receivedQuantity::numeric+damaged_quantity+:damagedQuantity::numeric+
    lost_quantity+:lostQuantity::numeric>=quantity THEN now() ELSE closed_at END,updated_at=now()
   WHERE id=:transferId AND tenant_id=:tenantId
    AND pending_receive_quantity>=(:receivedQuantity::numeric+:damagedQuantity::numeric+:lostQuantity::numeric)
   RETURNING id,transfer_number,status,quantity::text,received_quantity::text,damaged_quantity::text,lost_quantity::text`,
   {replacements:{...common,receivedQuantity:p.receivedQuantity,damagedQuantity:p.damagedQuantity,lostQuantity:p.lostQuantity},type:QueryTypes.SELECT,transaction});
  if(!updated.length) throw Object.assign(new Error("TRANSFER_OUTBOX_FINALIZE_CONFLICT"),{statusCode:409});
  event.result={transfer:updated[0]};
 }
 if(event.finalize_action==="pick_completed") {
  const changed=await sequelize.query<any>(`UPDATE warehouse_ops.pick_tasks SET
   picked_quantity=:pickedQuantity,status=:status,picked_by=:actorUserId,picked_at=COALESCE(picked_at,now()),updated_at=now()
   WHERE id=:taskId AND tenant_id=:tenantId AND status='processing' RETURNING id`,
   {replacements:{tenantId,...p},type:QueryTypes.SELECT,transaction});
  if(!changed.length) throw Object.assign(new Error("PICK_TASK_FINALIZE_CONFLICT"),{statusCode:409});
  await sequelize.query(`UPDATE warehouse_ops.pick_waves SET status='picking',updated_at=now()
   WHERE id=:waveId AND tenant_id=:tenantId AND status='released'`,
   {replacements:{tenantId,waveId:p.waveId},transaction});
 }
 if(event.finalize_action==="putaway_completed") {
  const task=await sequelize.query<any>(
   `UPDATE warehouse_ops.putaway_tasks SET status='completed',completed_at=COALESCE(completed_at,now()),updated_at=now()
    WHERE id=:taskId AND tenant_id=:tenantId AND status='processing' RETURNING id,receipt_line_id,quantity::text`,
   {replacements:{tenantId,taskId:p.taskId},type:QueryTypes.SELECT,transaction});
  if(!task.length) throw Object.assign(new Error("PUTAWAY_TASK_FINALIZE_CONFLICT"),{statusCode:409});
  const line=await sequelize.query<any>(
   `UPDATE warehouse_ops.receipt_lines SET putaway_quantity=putaway_quantity+:quantity::numeric,
     pending_putaway_quantity=pending_putaway_quantity-:quantity::numeric,updated_at=now()
    WHERE id=:lineId AND tenant_id=:tenantId AND pending_putaway_quantity>=:quantity::numeric
    RETURNING id`,
   {replacements:{tenantId,lineId:task[0].receipt_line_id,quantity:task[0].quantity},type:QueryTypes.SELECT,transaction});
  if(!line.length) throw Object.assign(new Error("PUTAWAY_QUANTITY_FINALIZE_CONFLICT"),{statusCode:409});
 }
 if(event.finalize_action==="receipt_posted" && p.purchaseOrderLineId) {
  const updatedLine=await sequelize.query<any>(`UPDATE procurement.purchase_order_lines SET received_quantity=received_quantity+:receivedQuantity::numeric,
   status=CASE WHEN received_quantity+:receivedQuantity::numeric>=ordered_quantity THEN 'received' ELSE 'partial' END
   WHERE id=:lineId AND tenant_id=:tenantId AND received_quantity+:receivedQuantity::numeric<=ordered_quantity
   RETURNING id`,
   {replacements:{tenantId,lineId:p.purchaseOrderLineId,receivedQuantity:p.receivedQuantity},type:QueryTypes.SELECT,transaction});
  if(!updatedLine.length) throw Object.assign(new Error("PURCHASE_ORDER_RECEIPT_FINALIZE_CONFLICT"),{statusCode:409});
  await sequelize.query(`UPDATE procurement.purchase_orders po SET status=CASE
   WHEN NOT EXISTS(SELECT 1 FROM procurement.purchase_order_lines l WHERE l.purchase_order_id=po.id
    AND l.tenant_id=po.tenant_id AND l.status<>'received') THEN 'received' ELSE 'partially_received' END,updated_at=now()
   WHERE po.id=(SELECT purchase_order_id FROM procurement.purchase_order_lines WHERE id=:lineId AND tenant_id=:tenantId)
    AND po.tenant_id=:tenantId`,
   {replacements:{tenantId,lineId:p.purchaseOrderLineId},transaction});
 }
}

export async function processWarehouseOutboxItem(tenantId:string,workerId="warehouse-api",outboxId?:string) {
 const event=await withTenantTransaction(tenantId,async transaction=>{
  await sequelize.query(`WITH exhausted AS (
    UPDATE warehouse_ops.operation_outbox SET status='dead_letter',
     locked_at=NULL,locked_by=NULL,last_error=COALESCE(last_error,'Worker lease expired after maximum attempts'),updated_at=now()
    WHERE tenant_id=:tenantId AND status='processing' AND attempts>=max_attempts
     AND locked_at<now()-interval '5 minutes'
    RETURNING id,attempts,locked_by
   )
   INSERT INTO warehouse_ops.operation_outbox_attempts
    (tenant_id,outbox_id,attempt_number,outcome,error_message,worker_id)
   SELECT :tenantId,id,attempts,'dead_letter','Worker lease expired after maximum attempts',:workerId
    FROM exhausted ON CONFLICT(tenant_id,outbox_id,attempt_number,outcome) DO NOTHING`,
   {replacements:{tenantId,workerId},transaction});
  const rows=await sequelize.query<any>(
   `WITH candidate AS (
      SELECT id FROM warehouse_ops.operation_outbox
      WHERE tenant_id=:tenantId AND attempts<max_attempts
       AND (:outboxId::uuid IS NULL OR id=:outboxId)
       AND ((status='pending' AND available_at<=now()) OR (status='processing' AND locked_at<now()-interval '5 minutes'))
      ORDER BY created_at,id LIMIT 1 FOR UPDATE SKIP LOCKED
    )
    UPDATE warehouse_ops.operation_outbox o SET status='processing',attempts=o.attempts+1,
      locked_at=now(),locked_by=:workerId,updated_at=now()
    FROM candidate c WHERE o.id=c.id AND o.tenant_id=:tenantId
    RETURNING o.*`,
   {replacements:{tenantId,workerId,outboxId:outboxId??null},type:QueryTypes.SELECT,transaction});
  if(!rows.length) return null;
  const e=rows[0];
  await sequelize.query(`INSERT INTO warehouse_ops.operation_outbox_attempts
   (tenant_id,outbox_id,attempt_number,outcome,worker_id)
   VALUES(:tenantId,:id,:attempt,'started',:workerId)`,
   {replacements:{tenantId,id:e.id,attempt:e.attempts,workerId},transaction});
  return e;
 });
 if(!event) return {processed:false};
 try {
  const payload=event.payload??{};
  if(!payload.skipStockPost) {
   if(event.operation_type==="stock_issue") {
    if(payload.reservationId) await fulfillReservation(tenantId,{reservationId:payload.reservationId,idempotencyKey:payload.idempotencyKey,actorUserId:payload.actorUserId});
    else await issueStock(tenantId,payload);
   }
   else if(event.operation_type==="stock_receive") await receiveStock(tenantId,payload);
   else if(event.operation_type==="stock_transfer") await transferStock(tenantId,payload);
  }
  await withTenantTransaction(tenantId,async transaction=>{
   // Fence stale workers: a reclaimed lease changes locked_by and attempts.
   // A worker that lost ownership must never finalize domain state.
   const lease=await sequelize.query<any>(`SELECT id FROM warehouse_ops.operation_outbox
    WHERE id=:id AND tenant_id=:tenantId AND status='processing'
     AND locked_by=:workerId AND attempts=:attempts FOR UPDATE`,
    {replacements:{tenantId,id:event.id,workerId,attempts:event.attempts},type:QueryTypes.SELECT,transaction});
   if(!lease.length) throw Object.assign(new Error("WAREHOUSE_OUTBOX_LEASE_LOST"),{statusCode:409});
   await finalizeWarehouseOperation(tenantId,event,transaction);
   const completed=await sequelize.query<any>(`UPDATE warehouse_ops.operation_outbox SET status='completed',completed_at=now(),
    locked_at=NULL,locked_by=NULL,last_error=NULL,updated_at=now()
    WHERE id=:id AND tenant_id=:tenantId AND status='processing' AND locked_by=:workerId AND attempts=:attempts
    RETURNING id`,
    {replacements:{tenantId,id:event.id,workerId,attempts:event.attempts},type:QueryTypes.SELECT,transaction});
   if(!completed.length) throw Object.assign(new Error("WAREHOUSE_OUTBOX_LEASE_LOST"),{statusCode:409});
   await sequelize.query(`INSERT INTO warehouse_ops.operation_outbox_attempts
    (tenant_id,outbox_id,attempt_number,outcome,worker_id)
    VALUES(:tenantId,:id,:attempt,'succeeded',:workerId)`,
    {replacements:{tenantId,id:event.id,attempt:event.attempts,workerId},transaction});
  });
  return {processed:true,id:event.id,status:"completed"};
 } catch(error:any) {
  const message=String(error?.message??error).slice(0,2000);
  let leaseRetained=false;
  await withTenantTransaction(tenantId,async transaction=>{
   const released=await sequelize.query<any>(`UPDATE warehouse_ops.operation_outbox SET
    status=CASE WHEN attempts>=max_attempts THEN 'dead_letter' ELSE 'pending' END,
    available_at=now()+make_interval(secs=>LEAST(3600,POWER(2,LEAST(attempts,10))::int)),
    locked_at=NULL,locked_by=NULL,last_error=:message,updated_at=now()
    WHERE id=:id AND tenant_id=:tenantId AND status='processing'
     AND locked_by=:workerId AND attempts=:attempts RETURNING id`,
    {replacements:{tenantId,id:event.id,message,workerId,attempts:event.attempts},type:QueryTypes.SELECT,transaction});
   leaseRetained=released.length>0;
   if(leaseRetained) await sequelize.query(`INSERT INTO warehouse_ops.operation_outbox_attempts
    (tenant_id,outbox_id,attempt_number,outcome,error_message,worker_id)
    VALUES(:tenantId,:id,:attempt,:outcome,:message,:workerId)`,
    {replacements:{tenantId,id:event.id,attempt:event.attempts,
     outcome:event.attempts>=event.max_attempts?"dead_letter":"retry",message,workerId},transaction});
  });
  if(!leaseRetained) return {processed:true,id:event.id,status:"lease_lost",error:"WAREHOUSE_OUTBOX_LEASE_LOST"};
  return {processed:true,id:event.id,status:"retry",error:message};
 }
}

export async function processWarehouseOutboxBatch(tenantId:string,limit=50,workerId="warehouse-api") {
 const max=Math.min(Math.max(Math.floor(limit),1),200);
 let processed=0,completed=0,retried=0;
 for(let i=0;i<max;i++) {
  const result=await processWarehouseOutboxItem(tenantId,workerId);
  if(!result.processed) break;
  processed++;
  if(result.status==="completed") completed++; else retried++;
 }
 return {processed,completed,retried};
}

export async function getWarehouseOutboxSummary(tenantId:string) {
 return withTenantTransaction(tenantId,async transaction=>{
  const [counts,dead,stuck,pending]=await Promise.all([
   sequelize.query<any>(`SELECT status,count(*)::int AS count FROM warehouse_ops.operation_outbox
    WHERE tenant_id=:tenantId GROUP BY status`,{replacements:{tenantId},type:QueryTypes.SELECT,transaction}),
   sequelize.query<any>(`SELECT id,aggregate_type,aggregate_id,operation_type,idempotency_key,attempts,max_attempts,
    last_error,created_at,updated_at FROM warehouse_ops.operation_outbox
    WHERE tenant_id=:tenantId AND status='dead_letter' ORDER BY updated_at DESC LIMIT 50`,
    {replacements:{tenantId},type:QueryTypes.SELECT,transaction}),
   sequelize.query<any>(`SELECT id,aggregate_type,aggregate_id,operation_type,idempotency_key,attempts,locked_at,created_at
    FROM warehouse_ops.operation_outbox WHERE tenant_id=:tenantId AND status='processing'
     AND locked_at<now()-interval '5 minutes' ORDER BY locked_at LIMIT 50`,
    {replacements:{tenantId},type:QueryTypes.SELECT,transaction}),
   sequelize.query<any>(`SELECT id,aggregate_type,aggregate_id,operation_type,idempotency_key,status,attempts,
    available_at,last_error,created_at FROM warehouse_ops.operation_outbox
    WHERE tenant_id=:tenantId AND status IN ('pending','processing')
    ORDER BY available_at,created_at LIMIT 100`,
    {replacements:{tenantId},type:QueryTypes.SELECT,transaction})
  ]);
  return {counts,deadLetters:dead,staleProcessing:stuck,pendingItems:pending};
 });
}

export async function retryWarehouseOutboxItem(tenantId:string,outboxId:string) {
 return withTenantTransaction(tenantId,async transaction=>{
  const rows=await sequelize.query<any>(`UPDATE warehouse_ops.operation_outbox SET status='pending',
   max_attempts=max_attempts+12,available_at=now(),locked_at=NULL,locked_by=NULL,last_error=NULL,updated_at=now()
   WHERE id=:outboxId AND tenant_id=:tenantId AND status='dead_letter' RETURNING id,status,attempts,max_attempts`,
   {replacements:{tenantId,outboxId},type:QueryTypes.SELECT,transaction});
  if(!rows.length) throw Object.assign(new Error("OUTBOX_ITEM_NOT_DEAD_LETTER"),{statusCode:409});
  return rows[0];
 });
}


export async function getWarehouseOperationsDashboard(tenantId:string,warehouseId?:string|null) {
 return withTenantTransaction(tenantId,async transaction=>{
  const [receipts,putaway,transfers,picks,outbox]=await Promise.all([
   sequelize.query<any>(`SELECT r.id,r.receipt_number,r.status,r.created_at,
     count(rl.id)::int AS line_count,COALESCE(sum(rl.expected_quantity-rl.received_quantity),0)::text AS remaining_expected,
     COALESCE(sum(CASE WHEN rl.quality_required THEN rl.received_quantity-rl.inspected_quantity ELSE 0 END),0)::text AS pending_inspection
    FROM warehouse_ops.receipts r LEFT JOIN warehouse_ops.receipt_lines rl
     ON rl.receipt_id=r.id AND rl.tenant_id=r.tenant_id
    WHERE r.tenant_id=:tenantId AND (:warehouseId::uuid IS NULL OR r.warehouse_id=:warehouseId)
     AND r.status IN ('draft','submitted','receiving')
    GROUP BY r.id ORDER BY r.created_at DESC LIMIT 50`,
    {replacements:{tenantId,warehouseId:warehouseId??null},type:QueryTypes.SELECT,transaction}),
   sequelize.query<any>(`SELECT t.id,t.quantity::text,t.status,t.created_at,rl.variant_id,rl.batch_id,
      r.receipt_number,src.code AS source_location,dst.code AS destination_location
    FROM warehouse_ops.putaway_tasks t JOIN warehouse_ops.receipt_lines rl
     ON rl.id=t.receipt_line_id AND rl.tenant_id=t.tenant_id
    JOIN warehouse_ops.receipts r ON r.id=rl.receipt_id AND r.tenant_id=rl.tenant_id
    JOIN inventory.stock_locations src ON src.id=t.source_location_id AND src.tenant_id=t.tenant_id
    JOIN inventory.stock_locations dst ON dst.id=t.destination_location_id AND dst.tenant_id=t.tenant_id
    WHERE t.tenant_id=:tenantId AND (:warehouseId::uuid IS NULL OR r.warehouse_id=:warehouseId)
     AND t.status IN ('open','assigned','processing') ORDER BY t.created_at LIMIT 50`,
    {replacements:{tenantId,warehouseId:warehouseId??null},type:QueryTypes.SELECT,transaction}),
   sequelize.query<any>(`SELECT id,transfer_number,status,quantity::text,received_quantity::text,
     damaged_quantity::text,lost_quantity::text,created_at
    FROM warehouse_ops.transfer_orders WHERE tenant_id=:tenantId
     AND (:warehouseId::uuid IS NULL OR from_warehouse_id=:warehouseId OR to_warehouse_id=:warehouseId)
     AND status IN ('approved','dispatching','in_transit','partially_received','exception')
    ORDER BY created_at DESC LIMIT 50`,
    {replacements:{tenantId,warehouseId:warehouseId??null},type:QueryTypes.SELECT,transaction}),
   sequelize.query<any>(`SELECT w.id,w.wave_number,w.status,w.created_at,count(t.id)::int AS task_count,
     count(t.id) FILTER(WHERE t.status IN ('open','short','processing'))::int AS remaining_tasks
    FROM warehouse_ops.pick_waves w LEFT JOIN warehouse_ops.pick_tasks t
     ON t.wave_id=w.id AND t.tenant_id=w.tenant_id
    WHERE w.tenant_id=:tenantId AND (:warehouseId::uuid IS NULL OR w.warehouse_id=:warehouseId)
     AND w.status IN ('released','picking','picked')
    GROUP BY w.id ORDER BY w.created_at DESC LIMIT 50`,
    {replacements:{tenantId,warehouseId:warehouseId??null},type:QueryTypes.SELECT,transaction}),
   sequelize.query<any>(`SELECT status,count(*)::int AS count FROM warehouse_ops.operation_outbox
    WHERE tenant_id=:tenantId GROUP BY status`,{replacements:{tenantId},type:QueryTypes.SELECT,transaction})
  ]);
  return {receipts,openPutawayTasks:putaway,activeTransfers:transfers,activePickWaves:picks,outbox};
 });
}
