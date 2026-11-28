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
export async function createStocktake(tenantId:string,input:{warehouseId:string;stocktakeNumber:string;actorUserId:string;locationId?:string}) {
 return withTenantTransaction(tenantId,async tx=>{
  const [row]=await sequelize.query<any>(`INSERT INTO inventory_reporting.stocktakes(tenant_id,warehouse_id,stocktake_number,scope,created_by)
   VALUES(:tenantId,:warehouseId,:number,CAST(:scope AS jsonb),:actor) RETURNING *`,
   {replacements:{tenantId,warehouseId:input.warehouseId,number:input.stocktakeNumber,actor:input.actorUserId,scope:JSON.stringify({locationId:input.locationId??null})},type:QueryTypes.SELECT,transaction:tx});
  const lines=await sequelize.query(`INSERT INTO inventory_reporting.stocktake_lines(tenant_id,stocktake_id,location_id,variant_id,system_quantity)
   SELECT b.tenant_id,:stocktakeId,b.location_id,b.variant_id,b.on_hand
   FROM inventory.stock_balances b JOIN inventory.stock_locations l
    ON l.id=b.location_id AND l.tenant_id=b.tenant_id
   WHERE b.tenant_id=:tenantId AND b.warehouse_id=:warehouseId AND b.on_hand>0
    AND (:locationId::uuid IS NULL OR b.location_id=:locationId)
   ON CONFLICT(tenant_id,stocktake_id,location_id,variant_id) DO NOTHING`,
   {replacements:{tenantId,stocktakeId:row.id,warehouseId:input.warehouseId,locationId:input.locationId??null},type:QueryTypes.INSERT,transaction:tx});
  return {stocktake:row,seededLines:lines};
 });
}
export async function recordStocktakeCount(tenantId:string,input:{stocktakeId:string;lineId:string;countedQuantity:string;note?:string;actorUserId:string}) {
 return withTenantTransaction(tenantId,async tx=>{
  const [row]=await sequelize.query<any>(`UPDATE inventory_reporting.stocktake_lines l SET counted_quantity=:qty,
   count_note=:note,counted_by=:actor,counted_at=now(),updated_at=now()
   FROM inventory_reporting.stocktakes s WHERE l.stocktake_id=s.id AND l.tenant_id=s.tenant_id
   AND l.tenant_id=:tenantId AND l.id=:lineId AND s.id=:stocktakeId AND s.status IN ('draft','counting')
   RETURNING l.*`,{replacements:{tenantId,lineId:input.lineId,stocktakeId:input.stocktakeId,qty:input.countedQuantity,note:input.note??null,actor:input.actorUserId},type:QueryTypes.SELECT,transaction:tx});
  if(!row) throw Object.assign(new Error("STOCKTAKE_LINE_NOT_FOUND_OR_LOCKED"),{statusCode:409});
  await sequelize.query(`UPDATE inventory_reporting.stocktakes SET status='counting',updated_at=now() WHERE tenant_id=:tenantId AND id=:id AND status='draft'`,
   {replacements:{tenantId,id:input.stocktakeId},type:QueryTypes.UPDATE,transaction:tx});
  return row;
 });
}
export async function submitStocktake(tenantId:string,stocktakeId:string,actorUserId:string) {
 return withTenantTransaction(tenantId,async tx=>{
  const [row]=await sequelize.query<any>(`UPDATE inventory_reporting.stocktakes s SET status='submitted',
   submitted_by=:actor,submitted_at=now(),updated_at=now()
   WHERE s.tenant_id=:tenantId AND s.id=:id AND s.status IN ('draft','counting')
   AND NOT EXISTS(SELECT 1 FROM inventory_reporting.stocktake_lines l WHERE l.tenant_id=s.tenant_id
    AND l.stocktake_id=s.id AND l.counted_quantity IS NULL) RETURNING s.*`,
   {replacements:{tenantId,id:stocktakeId,actor:actorUserId},type:QueryTypes.SELECT,transaction:tx});
  if(!row) throw Object.assign(new Error("STOCKTAKE_INCOMPLETE_OR_INVALID_STATE"),{statusCode:409});
  return row;
 });
}
export async function postStocktake(tenantId:string,stocktakeId:string,actorUserId:string) {
 const lines=await withTenantTransaction(tenantId,tx=>sequelize.query<any>(`
  SELECT l.*,s.warehouse_id FROM inventory_reporting.stocktake_lines l
  JOIN inventory_reporting.stocktakes s ON s.id=l.stocktake_id AND s.tenant_id=l.tenant_id
  WHERE l.tenant_id=:tenantId AND s.id=:id AND s.status='submitted' AND l.posted_movement_id IS NULL
   AND l.counted_quantity<>l.system_quantity ORDER BY l.id`,
  {replacements:{tenantId,id:stocktakeId},type:QueryTypes.SELECT,transaction:tx}));
 const posted:any[]=[];
 for(const line of lines){
  const delta=Number(line.counted_quantity)-Number(line.system_quantity);
  const result:any=await adjustStock(tenantId,{warehouseId:line.warehouse_id,locationId:line.location_id,
   variantId:line.variant_id,quantity:String(Math.abs(delta)),adjustmentDirection:delta>0?"increase":"decrease",
   idempotencyKey:`stocktake:${stocktakeId}:${line.id}`,referenceType:"stocktake",referenceId:stocktakeId,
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
   AND counted_quantity<>system_quantity AND posted_movement_id IS NULL)`,
  {replacements:{tenantId,id:stocktakeId,actor:actorUserId},type:QueryTypes.UPDATE,transaction:tx}));
 return {stocktakeId,postedVariances:posted};
}
export async function getStocktake(tenantId:string,id:string) {
 return withTenantTransaction(tenantId,async tx=>{
  const [stocktake]=await sequelize.query(`SELECT * FROM inventory_reporting.stocktakes WHERE tenant_id=:tenantId AND id=:id`,
   {replacements:{tenantId,id},type:QueryTypes.SELECT,transaction:tx});
  const lines=await sequelize.query(`SELECT * FROM inventory_reporting.stocktake_lines WHERE tenant_id=:tenantId AND stocktake_id=:id ORDER BY location_id,variant_id`,
   {replacements:{tenantId,id},type:QueryTypes.SELECT,transaction:tx});
  return {stocktake,lines};
 });
}
