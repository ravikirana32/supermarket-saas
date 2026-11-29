import { QueryTypes } from "sequelize";
import { sequelize } from "../db/index.js";
import { withTenantTransaction } from "../tenancy/context.js";
import { adjustStock } from "../inventory/service.js";

type Filters = { warehouseId?: string; locationId?: string; variantId?: string; from?: string; to?: string; days?: number; limit?: number };

export async function stockPosition(tenantId:string, f:Filters={}) {
 return withTenantTransaction(tenantId, tx => sequelize.query(`
  SELECT b.warehouse_id AS "warehouseId", b.location_id AS "locationId", b.variant_id AS "variantId",
   b.on_hand AS "onHand", b.reserved, b.damaged, b.quarantined,
   (b.on_hand-b.reserved-b.damaged-b.quarantined) AS available, b.updated_at AS "updatedAt"
  FROM inventory.stock_balances b
  WHERE (:warehouseId::uuid IS NULL OR b.warehouse_id=:warehouseId)
   AND (:locationId::uuid IS NULL OR b.location_id=:locationId)
   AND (:variantId::uuid IS NULL OR b.variant_id=:variantId)
  ORDER BY b.warehouse_id,b.location_id,b.variant_id`,{ replacements:{...f,warehouseId:f.warehouseId??null,locationId:f.locationId??null,variantId:f.variantId??null},type:QueryTypes.SELECT,transaction:tx }));
}
export async function movementReport(tenantId:string,f:Filters={}) {
 return withTenantTransaction(tenantId, tx => sequelize.query(`
  SELECT id,warehouse_id AS "warehouseId",location_id AS "locationId",variant_id AS "variantId",
   movement_type AS "movementType",quantity_delta AS "quantityDelta",on_hand_after AS "onHandAfter",
   reserved_after AS "reservedAfter",reference_type AS "referenceType",reference_id AS "referenceId",
   notes,actor_user_id AS "actorUserId",occurred_at AS "occurredAt"
  FROM inventory.stock_movements
  WHERE (:warehouseId::uuid IS NULL OR warehouse_id=:warehouseId)
   AND (:locationId::uuid IS NULL OR location_id=:locationId)
   AND (:variantId::uuid IS NULL OR variant_id=:variantId)
   AND (:fromDate::timestamptz IS NULL OR occurred_at>=:fromDate)
   AND (:toDate::timestamptz IS NULL OR occurred_at<(:toDate::date + INTERVAL '1 day'))
  ORDER BY occurred_at DESC LIMIT :limit`,{replacements:{warehouseId:f.warehouseId??null,locationId:f.locationId??null,variantId:f.variantId??null,fromDate:f.from??null,toDate:f.to??null,limit:f.limit??500},type:QueryTypes.SELECT,transaction:tx}));
}
export async function expiryExposure(tenantId:string,days=30,warehouseId?:string) {
 return withTenantTransaction(tenantId,tx=>sequelize.query(`
  SELECT b.id AS "batchId",b.batch_code AS "batchCode",b.variant_id AS "variantId",
   s.warehouse_id AS "warehouseId",s.location_id AS "locationId",b.expiry_date AS "expiryDate",
   s.on_hand,s.reserved,(s.on_hand-s.reserved) AS available,
   (b.expiry_date-CURRENT_DATE) AS "daysToExpiry"
  FROM inventory.batches b JOIN inventory.batch_stock_balances s
   ON s.batch_id=b.id AND s.tenant_id=b.tenant_id
  WHERE b.status='active' AND b.expiry_date IS NOT NULL AND s.on_hand>0
   AND b.expiry_date<=CURRENT_DATE + (:days * INTERVAL '1 day')
   AND (:warehouseId::uuid IS NULL OR s.warehouse_id=:warehouseId)
  ORDER BY b.expiry_date,s.warehouse_id,s.location_id`,{replacements:{days,warehouseId:warehouseId??null},type:QueryTypes.SELECT,transaction:tx}));
}
export async function stockAging(tenantId:string,days=90,warehouseId?:string) {
 return withTenantTransaction(tenantId,tx=>sequelize.query(`
  SELECT b.warehouse_id AS "warehouseId",b.location_id AS "locationId",b.variant_id AS "variantId",
   b.on_hand,b.reserved,(b.on_hand-b.reserved-b.damaged-b.quarantined) AS available,
   MAX(m.occurred_at) AS "lastMovementAt",
   EXTRACT(DAY FROM (now()-COALESCE(MAX(m.occurred_at),b.updated_at)))::int AS "daysSinceMovement",
   CASE WHEN MAX(m.occurred_at) IS NULL AND b.updated_at IS NULL THEN 'unknown'
    WHEN now()-COALESCE(MAX(m.occurred_at),b.updated_at)>=INTERVAL '180 days' THEN 'dead'
    WHEN now()-COALESCE(MAX(m.occurred_at),b.updated_at)>=INTERVAL '90 days' THEN 'non_moving'
    WHEN now()-COALESCE(MAX(m.occurred_at),b.updated_at)>=INTERVAL '30 days' THEN 'slow'
    ELSE 'recent' END AS classification
  FROM inventory.stock_balances b LEFT JOIN inventory.stock_movements m
   ON m.tenant_id=b.tenant_id AND m.location_id=b.location_id AND m.variant_id=b.variant_id
  WHERE b.on_hand>0 AND (:warehouseId::uuid IS NULL OR b.warehouse_id=:warehouseId)
  GROUP BY b.warehouse_id,b.location_id,b.variant_id,b.on_hand,b.reserved,b.damaged,b.quarantined,b.updated_at
  HAVING now()-COALESCE(MAX(m.occurred_at),b.updated_at)>=(:days * INTERVAL '1 day')
  ORDER BY "daysSinceMovement" DESC`,{replacements:{days,warehouseId:warehouseId??null},type:QueryTypes.SELECT,transaction:tx}));
}
export async function estimatedValuation(tenantId:string,warehouseId?:string) {
 return withTenantTransaction(tenantId,tx=>sequelize.query(`
  WITH latest_cost AS (
   SELECT sp.tenant_id,sprod.variant_id,sp.unit_price,sp.currency_code,
    ROW_NUMBER() OVER(PARTITION BY sp.tenant_id,sprod.variant_id ORDER BY sp.effective_from DESC,sp.created_at DESC) rn
   FROM procurement.supplier_prices sp JOIN procurement.supplier_products sprod
    ON sprod.id=sp.supplier_product_id AND sprod.tenant_id=sp.tenant_id
   WHERE sp.effective_from<=CURRENT_DATE AND (sp.effective_to IS NULL OR sp.effective_to>=CURRENT_DATE)
  )
  SELECT b.warehouse_id AS "warehouseId",b.variant_id AS "variantId",SUM(b.on_hand) AS "onHand",
   lc.unit_price AS "estimatedUnitCost",lc.currency_code AS "currencyCode",
   CASE WHEN lc.unit_price IS NULL THEN NULL ELSE SUM(b.on_hand)*lc.unit_price END AS "estimatedValue",
   'latest-effective-supplier-price-estimate' AS "valuationBasis"
  FROM inventory.stock_balances b LEFT JOIN latest_cost lc
   ON lc.tenant_id=b.tenant_id AND lc.variant_id=b.variant_id AND lc.rn=1
  WHERE (:warehouseId::uuid IS NULL OR b.warehouse_id=:warehouseId)
  GROUP BY b.warehouse_id,b.variant_id,lc.unit_price,lc.currency_code
  ORDER BY b.warehouse_id,b.variant_id`,{replacements:{warehouseId:warehouseId??null},type:QueryTypes.SELECT,transaction:tx}));
}
export async function replenishmentSummary(tenantId:string,warehouseId?:string) {
 return withTenantTransaction(tenantId,tx=>sequelize.query(`
  SELECT r.id AS "runId",r.run_number AS "runNumber",r.warehouse_id AS "warehouseId",
   r.status,r.as_of_date AS "asOfDate",COUNT(l.id)::int AS "lineCount",
   SUM(l.suggested_quantity) AS "suggestedQuantity",SUM(l.ordered_quantity) AS "orderedQuantity",
   COUNT(*) FILTER(WHERE l.status='skipped')::int AS "skippedLines"
  FROM replenishment.runs r LEFT JOIN replenishment.run_lines l
   ON l.run_id=r.id AND l.tenant_id=r.tenant_id
  WHERE (:warehouseId::uuid IS NULL OR r.warehouse_id=:warehouseId)
  GROUP BY r.id ORDER BY r.created_at DESC`,{replacements:{warehouseId:warehouseId??null},type:QueryTypes.SELECT,transaction:tx}));
}
export async function createStocktake(tenantId:string,input:{
 warehouseId:string;stocktakeNumber:string;actorUserId:string;locationId?:string;
 includeZeroStock?:boolean;blindCount?:boolean;freezeMovements?:boolean;notes?:string|null;
}) {
 return withTenantTransaction(tenantId,async tx=>{
  const [stocktake]=await sequelize.query<any>(`INSERT INTO inventory_reporting.stocktakes
   (tenant_id,warehouse_id,stocktake_number,scope,created_by,blind_count,freeze_movements,snapshot_at,notes)
   SELECT :tenantId,w.id,:stocktakeNumber,CAST(:scope AS jsonb),:actorUserId,:blindCount,:freezeMovements,now(),:notes
   FROM store.warehouses w WHERE w.id=:warehouseId AND w.tenant_id=:tenantId AND w.status='active'
   RETURNING id,warehouse_id,stocktake_number,status,blind_count,freeze_movements,snapshot_at,created_at`,
   {replacements:{tenantId,...input,blindCount:input.blindCount??false,freezeMovements:input.freezeMovements??false,
    scope:JSON.stringify({locationId:input.locationId??null,includeZeroStock:input.includeZeroStock??false}),notes:input.notes??null},
    type:QueryTypes.SELECT,transaction:tx});
  if(!stocktake) throw Object.assign(new Error("WAREHOUSE_NOT_FOUND"),{statusCode:404});
  await sequelize.query(`INSERT INTO inventory_reporting.stocktake_lines
    (tenant_id,stocktake_id,location_id,variant_id,system_quantity)
    SELECT l.tenant_id,:stocktakeId,l.id,v.id,COALESCE(b.on_hand,0)
    FROM inventory.stock_locations l
    JOIN catalogue.product_variants v ON v.tenant_id=l.tenant_id AND v.status='active'
    LEFT JOIN inventory.stock_balances b ON b.tenant_id=l.tenant_id AND b.location_id=l.id AND b.variant_id=v.id
    WHERE l.tenant_id=:tenantId AND l.warehouse_id=:warehouseId AND l.status='active'
      AND (:locationId::uuid IS NULL OR l.id=:locationId)
      AND (:includeZeroStock OR COALESCE(b.on_hand,0)>0)
    ON CONFLICT(tenant_id,stocktake_id,location_id,variant_id) DO NOTHING`,
    {replacements:{tenantId,stocktakeId:stocktake.id,warehouseId:input.warehouseId,
      locationId:input.locationId??null,includeZeroStock:input.includeZeroStock??false},transaction:tx});
  await sequelize.query(`INSERT INTO inventory_reporting.stocktake_batch_lines
    (tenant_id,stocktake_id,stocktake_line_id,batch_id,system_quantity)
    SELECT l.tenant_id,l.stocktake_id,l.id,bb.batch_id,bb.on_hand
    FROM inventory_reporting.stocktake_lines l
    JOIN inventory.batch_stock_balances bb ON bb.tenant_id=l.tenant_id
      AND bb.location_id=l.location_id AND bb.variant_id=l.variant_id AND bb.on_hand>0
    WHERE l.tenant_id=:tenantId AND l.stocktake_id=:stocktakeId
    ON CONFLICT(tenant_id,stocktake_id,stocktake_line_id,batch_id) DO NOTHING`,
    {replacements:{tenantId,stocktakeId:stocktake.id},transaction:tx});
  const [counts]=await sequelize.query<any>(`SELECT count(*)::int AS line_count FROM inventory_reporting.stocktake_lines
    WHERE tenant_id=:tenantId AND stocktake_id=:stocktakeId`,
    {replacements:{tenantId,stocktakeId:stocktake.id},type:QueryTypes.SELECT,transaction:tx});
  return {...stocktake,seededLines:counts.line_count};
 });
}

export async function recordStocktakeCount(tenantId:string,input:{
 stocktakeId:string;lineId:string;countedQuantity:string;note?:string;actorUserId:string;
}) {
 return withTenantTransaction(tenantId,async tx=>{
  const [row]=await sequelize.query<any>(`UPDATE inventory_reporting.stocktake_lines l SET counted_quantity=:qty,
   count_note=:note,counted_by=:actor,counted_at=now(),updated_at=now()
   FROM inventory_reporting.stocktakes s WHERE l.stocktake_id=s.id AND l.tenant_id=s.tenant_id
   AND l.tenant_id=:tenantId AND l.id=:lineId AND s.id=:stocktakeId AND s.status IN ('draft','counting')
   RETURNING l.id,CASE WHEN s.blind_count AND s.status IN ('draft','counting') THEN NULL ELSE l.system_quantity END AS system_quantity,
    l.counted_quantity,l.counted_at`,
   {replacements:{tenantId,lineId:input.lineId,stocktakeId:input.stocktakeId,qty:input.countedQuantity,
    note:input.note??null,actor:input.actorUserId},type:QueryTypes.SELECT,transaction:tx});
  if(!row) throw Object.assign(new Error("STOCKTAKE_LINE_NOT_FOUND_OR_LOCKED"),{statusCode:409});
  await sequelize.query(`UPDATE inventory_reporting.stocktakes SET status='counting',updated_at=now()
    WHERE tenant_id=:tenantId AND id=:id AND status='draft'`,
    {replacements:{tenantId,id:input.stocktakeId},transaction:tx});
  return row;
 });
}

export async function recordStocktakeBatchCount(tenantId:string,input:{
 stocktakeId:string;batchLineId:string;countedQuantity:string;note?:string;actorUserId:string;
}) {
 return withTenantTransaction(tenantId,async tx=>{
  const [row]=await sequelize.query<any>(`UPDATE inventory_reporting.stocktake_batch_lines bl
   SET counted_quantity=:qty,count_note=:note,counted_by=:actor,counted_at=now(),updated_at=now()
   FROM inventory_reporting.stocktakes s
   WHERE bl.stocktake_id=s.id AND bl.tenant_id=s.tenant_id AND bl.tenant_id=:tenantId
    AND bl.id=:batchLineId AND s.id=:stocktakeId AND s.status IN ('draft','counting')
   RETURNING bl.id,bl.batch_id,CASE WHEN s.blind_count AND s.status IN ('draft','counting')
    THEN NULL ELSE bl.system_quantity END AS system_quantity,bl.counted_quantity,bl.counted_at`,
   {replacements:{tenantId,batchLineId:input.batchLineId,stocktakeId:input.stocktakeId,
    qty:input.countedQuantity,note:input.note??null,actor:input.actorUserId},type:QueryTypes.SELECT,transaction:tx});
  if(!row) throw Object.assign(new Error("STOCKTAKE_BATCH_LINE_NOT_FOUND_OR_LOCKED"),{statusCode:409});
  await sequelize.query(`UPDATE inventory_reporting.stocktakes SET status='counting',updated_at=now()
   WHERE tenant_id=:tenantId AND id=:id AND status='draft'`,
   {replacements:{tenantId,id:input.stocktakeId},transaction:tx});
  return row;
 });
}

export async function submitStocktake(tenantId:string,stocktakeId:string,actorUserId:string) {
 return withTenantTransaction(tenantId,async tx=>{
  const [row]=await sequelize.query<any>(`UPDATE inventory_reporting.stocktakes s SET status='submitted',
   submitted_by=:actor,submitted_at=now(),updated_at=now()
   WHERE s.tenant_id=:tenantId AND s.id=:id AND s.status IN ('draft','counting')
   AND NOT EXISTS(SELECT 1 FROM inventory_reporting.stocktake_lines l WHERE l.tenant_id=s.tenant_id
    AND l.stocktake_id=s.id AND l.counted_quantity IS NULL)
   AND NOT EXISTS(SELECT 1 FROM inventory_reporting.stocktake_batch_lines bl WHERE bl.tenant_id=s.tenant_id
    AND bl.stocktake_id=s.id AND bl.counted_quantity IS NULL)
   AND NOT EXISTS(SELECT 1 FROM inventory_reporting.stocktake_lines l
    WHERE l.tenant_id=s.tenant_id AND l.stocktake_id=s.id
      AND EXISTS(SELECT 1 FROM inventory_reporting.stocktake_batch_lines bl
        WHERE bl.tenant_id=l.tenant_id AND bl.stocktake_line_id=l.id)
      AND l.counted_quantity<>(SELECT COALESCE(sum(bl.counted_quantity),0)
        FROM inventory_reporting.stocktake_batch_lines bl
        WHERE bl.tenant_id=l.tenant_id AND bl.stocktake_line_id=l.id))
   RETURNING s.*`,
   {replacements:{tenantId,id:stocktakeId,actor:actorUserId},type:QueryTypes.SELECT,transaction:tx});
  if(!row) throw Object.assign(new Error("STOCKTAKE_INCOMPLETE_OR_BATCH_TOTAL_MISMATCH"),{statusCode:409});
  return row;
 });
}

export async function cancelStocktake(tenantId:string,input:{stocktakeId:string;actorUserId:string;reason:string}) {
 return withTenantTransaction(tenantId,async tx=>{
  const [row]=await sequelize.query<any>(`UPDATE inventory_reporting.stocktakes
   SET status='cancelled',cancelled_by=:actor,cancelled_at=now(),cancel_reason=:reason,updated_at=now()
   WHERE tenant_id=:tenantId AND id=:stocktakeId AND status IN ('draft','counting')
   RETURNING id,status,cancel_reason,cancelled_at`,
   {replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction:tx});
  if(!row) throw Object.assign(new Error("STOCKTAKE_NOT_CANCELLABLE"),{statusCode:409});
  return row;
 });
}

export async function postStocktake(tenantId:string,stocktakeId:string,actorUserId:string) {
 const headerRows=await withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT id,warehouse_id,status
  FROM inventory_reporting.stocktakes WHERE tenant_id=:tenantId AND id=:id AND status='submitted'`,
  {replacements:{tenantId,id:stocktakeId},type:QueryTypes.SELECT,transaction:tx}));
 if(!headerRows.length) throw Object.assign(new Error("STOCKTAKE_NOT_SUBMITTED"),{statusCode:409});
 const header=headerRows[0];
 const lines=await withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT l.*,s.warehouse_id
  FROM inventory_reporting.stocktake_lines l JOIN inventory_reporting.stocktakes s
   ON s.id=l.stocktake_id AND s.tenant_id=l.tenant_id
  WHERE l.tenant_id=:tenantId AND s.id=:id AND s.status='submitted'
   AND l.posted_movement_id IS NULL ORDER BY l.id`,
  {replacements:{tenantId,id:stocktakeId},type:QueryTypes.SELECT,transaction:tx}));
 const posted:any[]=[];
 for(const line of lines){
  const batchLines=await withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT * FROM inventory_reporting.stocktake_batch_lines
   WHERE tenant_id=:tenantId AND stocktake_id=:stocktakeId AND stocktake_line_id=:lineId
   ORDER BY batch_id`,{replacements:{tenantId,stocktakeId,lineId:line.id},type:QueryTypes.SELECT,transaction:tx}));
  if(batchLines.length){
   const total= batchLines.reduce((sum:any,item:any)=>sum+Number(item.counted_quantity),0);
   if(total!==Number(line.counted_quantity)) throw Object.assign(new Error("STOCKTAKE_BATCH_TOTAL_MISMATCH"),{statusCode:409});
   const aggregate=await withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT COALESCE(sum(on_hand),0)::text AS on_hand
    FROM inventory.batch_stock_balances WHERE tenant_id=:tenantId AND location_id=:locationId AND variant_id=:variantId`,
    {replacements:{tenantId,locationId:line.location_id,variantId:line.variant_id},type:QueryTypes.SELECT,transaction:tx}));
   if(Number(aggregate[0]?.on_hand??0)!==Number(line.system_quantity))
    throw Object.assign(new Error("STOCKTAKE_BATCH_AGGREGATE_CHANGED_SINCE_SNAPSHOT"),{statusCode:409});
   const movementIds:string[]=[];
   for(const batch of batchLines){
    const delta=Number(batch.counted_quantity)-Number(batch.system_quantity);
    if(!delta) continue;
    const idempotencyKey=`stocktake:${stocktakeId}:batch:${batch.id}`;
    const prior=await withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT id FROM inventory.stock_movements
      WHERE tenant_id=:tenantId AND idempotency_key=:idempotencyKey`,
      {replacements:{tenantId,idempotencyKey},type:QueryTypes.SELECT,transaction:tx}));
    if(!prior.length){
     const current=await withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT on_hand::text FROM inventory.batch_stock_balances
      WHERE tenant_id=:tenantId AND batch_id=:batchId AND location_id=:locationId FOR UPDATE`,
      {replacements:{tenantId,batchId:batch.batch_id,locationId:line.location_id},type:QueryTypes.SELECT,transaction:tx}));
     const currentQty=Number(current[0]?.on_hand??0);
     if(currentQty!==Number(batch.system_quantity)) throw Object.assign(new Error("STOCKTAKE_BATCH_CHANGED_SINCE_SNAPSHOT"),{statusCode:409});
    }
    const result:any=await adjustStock(tenantId,{warehouseId:header.warehouse_id,locationId:line.location_id,
      variantId:line.variant_id,batchId:batch.batch_id,quantity:String(Math.abs(delta)),
      adjustmentDirection:delta>0?"increase":"decrease",idempotencyKey,
      referenceType:"stocktake",referenceId:stocktakeId,notes:"Batch-level stocktake variance",actorUserId});
    const movementId=result?.movement?.id??result?.id??null;
    await withTenantTransaction(tenantId,tx=>sequelize.query(`UPDATE inventory_reporting.stocktake_batch_lines
      SET posted_movement_id=:movementId,updated_at=now() WHERE tenant_id=:tenantId AND id=:id AND posted_movement_id IS NULL`,
      {replacements:{tenantId,id:batch.id,movementId},type:QueryTypes.UPDATE,transaction:tx}));
    movementIds.push(movementId);
    posted.push({lineId:line.id,batchId:batch.batch_id,delta,movementId});
   }
   await withTenantTransaction(tenantId,tx=>sequelize.query(`UPDATE inventory_reporting.stocktake_lines
    SET posted_movement_id=:movementId,updated_at=now() WHERE tenant_id=:tenantId AND id=:lineId AND posted_movement_id IS NULL`,
    {replacements:{tenantId,lineId:line.id,movementId:movementIds[0]??null},type:QueryTypes.UPDATE,transaction:tx}));
   continue;
  }
  const delta=Number(line.counted_quantity)-Number(line.system_quantity);
  if(!delta){continue;}
  const idempotencyKey=`stocktake:${stocktakeId}:${line.id}`;
  const prior=await withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT id FROM inventory.stock_movements
   WHERE tenant_id=:tenantId AND idempotency_key=:idempotencyKey`,
   {replacements:{tenantId,idempotencyKey},type:QueryTypes.SELECT,transaction:tx}));
  if(!prior.length){
   const current=await withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT on_hand::text FROM inventory.stock_balances
    WHERE tenant_id=:tenantId AND location_id=:locationId AND variant_id=:variantId FOR UPDATE`,
    {replacements:{tenantId,locationId:line.location_id,variantId:line.variant_id},type:QueryTypes.SELECT,transaction:tx}));
   const currentQty=Number(current[0]?.on_hand??0);
   if(currentQty!==Number(line.system_quantity)) throw Object.assign(new Error("STOCKTAKE_CHANGED_SINCE_SNAPSHOT"),{statusCode:409});
  }
  const result:any=await adjustStock(tenantId,{warehouseId:header.warehouse_id,locationId:line.location_id,
   variantId:line.variant_id,quantity:String(Math.abs(delta)),adjustmentDirection:delta>0?"increase":"decrease",
   idempotencyKey,referenceType:"stocktake",referenceId:stocktakeId,
   notes:`Stocktake variance: counted ${line.counted_quantity}, snapshot ${line.system_quantity}`,actorUserId});
  const movementId=result?.movement?.id??result?.id??null;
  await withTenantTransaction(tenantId,tx=>sequelize.query(`UPDATE inventory_reporting.stocktake_lines
   SET posted_movement_id=:movementId,updated_at=now() WHERE tenant_id=:tenantId AND id=:lineId AND posted_movement_id IS NULL`,
   {replacements:{tenantId,lineId:line.id,movementId},type:QueryTypes.UPDATE,transaction:tx}));
  posted.push({lineId:line.id,delta,movementId});
 }
 await withTenantTransaction(tenantId,tx=>sequelize.query(`UPDATE inventory_reporting.stocktakes SET status='posted',
  posted_by=:actor,posted_at=now(),updated_at=now() WHERE tenant_id=:tenantId AND id=:id AND status='submitted'
  AND NOT EXISTS(SELECT 1 FROM inventory_reporting.stocktake_lines WHERE tenant_id=:tenantId AND stocktake_id=:id
   AND counted_quantity<>system_quantity AND posted_movement_id IS NULL)
  AND NOT EXISTS(SELECT 1 FROM inventory_reporting.stocktake_batch_lines WHERE tenant_id=:tenantId AND stocktake_id=:id
   AND counted_quantity<>system_quantity AND posted_movement_id IS NULL)`,
  {replacements:{tenantId,id:stocktakeId,actor:actorUserId},type:QueryTypes.UPDATE,transaction:tx}));
 return {stocktakeId,postedVariances:posted};
}

export async function getStocktake(tenantId:string,id:string) {
 return withTenantTransaction(tenantId,async tx=>{
  const [stocktake]=await sequelize.query<any>(`SELECT * FROM inventory_reporting.stocktakes WHERE tenant_id=:tenantId AND id=:id`,
   {replacements:{tenantId,id},type:QueryTypes.SELECT,transaction:tx});
  if(!stocktake) throw Object.assign(new Error("STOCKTAKE_NOT_FOUND"),{statusCode:404});
  const lines=await sequelize.query<any>(`SELECT l.id,l.location_id,l.variant_id,
   CASE WHEN s.blind_count AND s.status IN ('draft','counting') THEN NULL ELSE l.system_quantity END AS system_quantity,
   l.counted_quantity,l.count_note,l.counted_at,l.posted_movement_id
   FROM inventory_reporting.stocktake_lines l JOIN inventory_reporting.stocktakes s
    ON s.id=l.stocktake_id AND s.tenant_id=l.tenant_id
   WHERE l.tenant_id=:tenantId AND l.stocktake_id=:id ORDER BY l.location_id,l.variant_id`,
   {replacements:{tenantId,id},type:QueryTypes.SELECT,transaction:tx});
  const batchLines=await sequelize.query<any>(`SELECT bl.id,bl.stocktake_line_id,bl.batch_id,
   CASE WHEN s.blind_count AND s.status IN ('draft','counting') THEN NULL ELSE bl.system_quantity END AS system_quantity,
   bl.counted_quantity,bl.count_note,bl.counted_at,bl.posted_movement_id
   FROM inventory_reporting.stocktake_batch_lines bl JOIN inventory_reporting.stocktakes s
    ON s.id=bl.stocktake_id AND s.tenant_id=bl.tenant_id
   WHERE bl.tenant_id=:tenantId AND bl.stocktake_id=:id ORDER BY bl.stocktake_line_id,bl.batch_id`,
   {replacements:{tenantId,id},type:QueryTypes.SELECT,transaction:tx});
  return {...stocktake,lines,batchLines};
 });
}
