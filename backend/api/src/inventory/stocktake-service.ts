import { createHash } from "node:crypto";
import { QueryTypes } from "sequelize";
import { sequelize } from "../db/index.js";
import { withTenantTransaction } from "../tenancy/context.js";

const stocktakeFingerprint=(value:unknown)=>createHash("sha256").update(JSON.stringify(value)).digest("hex");

const quantityPattern = /^\d{1,15}(\.\d{1,3})?$/;

export async function createStocktake(tenantId:string,input:{
  warehouseId:string;stocktakeNumber:string;notes?:string|null;actorUserId:string;
}) {
  return withTenantTransaction(tenantId,async transaction=>{
    const rows=await sequelize.query<any>(
      `INSERT INTO inventory.stocktakes(tenant_id,warehouse_id,stocktake_number,notes,created_by)
       SELECT :tenantId,w.id,:stocktakeNumber,:notes,:actorUserId
       FROM store.warehouses w WHERE w.id=:warehouseId AND w.tenant_id=:tenantId
       RETURNING id,warehouse_id,stocktake_number,status,created_at`,
      {replacements:{tenantId,...input,notes:input.notes??null},type:QueryTypes.SELECT,transaction});
    if(!rows.length) throw Object.assign(new Error("WAREHOUSE_NOT_FOUND"),{statusCode:404});
    const stocktake=rows[0];
    await sequelize.query(
      `INSERT INTO inventory.stocktake_lines(tenant_id,stocktake_id,location_id,variant_id,expected_quantity)
       SELECT b.tenant_id,:stocktakeId,b.location_id,b.variant_id,b.on_hand
       FROM inventory.stock_balances b
       JOIN inventory.stock_locations l ON l.id=b.location_id AND l.tenant_id=b.tenant_id
       WHERE b.tenant_id=:tenantId AND b.warehouse_id=:warehouseId AND l.status='active'
       ON CONFLICT (tenant_id,stocktake_id,location_id,variant_id) DO NOTHING`,
      {replacements:{tenantId,stocktakeId:stocktake.id,warehouseId:input.warehouseId},transaction});
    return stocktake;
  });
}

export async function recordStocktakeCount(tenantId:string,input:{
  stocktakeId:string;lineId:string;countedQuantity:string;actorUserId:string;
}) {
  if(!quantityPattern.test(input.countedQuantity)) throw Object.assign(new Error("INVALID_COUNT_QUANTITY"),{statusCode:400});
  return withTenantTransaction(tenantId,async transaction=>{
    const rows=await sequelize.query<any>(
      `UPDATE inventory.stocktake_lines l SET counted_quantity=:countedQuantity,
         variance_quantity=:countedQuantity-l.expected_quantity,counted_by=:actorUserId,counted_at=now()
       FROM inventory.stocktakes s
       WHERE l.id=:lineId AND l.stocktake_id=:stocktakeId AND l.tenant_id=:tenantId
         AND s.id=l.stocktake_id AND s.tenant_id=l.tenant_id AND s.status='counting'
       RETURNING l.id,l.expected_quantity,l.counted_quantity,l.variance_quantity,l.counted_at`,
      {replacements:{tenantId,...input},type:QueryTypes.UPDATE,transaction});
    if(!rows.length) throw Object.assign(new Error("STOCKTAKE_LINE_NOT_COUNTABLE"),{statusCode:409});
    return rows[0];
  });
}

export async function finalizeStocktake(tenantId:string,input:{
  stocktakeId:string;actorUserId:string;
}) {
  return withTenantTransaction(tenantId,async transaction=>{
    const headers=await sequelize.query<any>(
      `SELECT id,warehouse_id,status FROM inventory.stocktakes
       WHERE id=:stocktakeId AND tenant_id=:tenantId FOR UPDATE`,
      {replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction});
    const header=headers[0];
    if(!header) throw Object.assign(new Error("STOCKTAKE_NOT_FOUND"),{statusCode:404});
    if(header.status!=="counting") throw Object.assign(new Error("STOCKTAKE_NOT_COUNTING"),{statusCode:409});
    const lines=await sequelize.query<any>(
      `SELECT id,location_id,variant_id,expected_quantity::text,counted_quantity::text,
         variance_quantity::text
       FROM inventory.stocktake_lines
       WHERE tenant_id=:tenantId AND stocktake_id=:stocktakeId
       ORDER BY location_id,variant_id FOR UPDATE`,
      {replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction});
    if(!lines.length || lines.some((line:any)=>line.counted_quantity===null))
      throw Object.assign(new Error("STOCKTAKE_COUNTS_INCOMPLETE"),{statusCode:409});
    let adjusted=0;
    for(const line of lines) {
      const variance=Number(line.variance_quantity);
      const balances=await sequelize.query<any>(
        `SELECT b.on_hand::text,b.reserved::text,b.damaged::text,b.quarantined::text
         FROM inventory.stock_balances b
         WHERE b.tenant_id=:tenantId AND b.location_id=:locationId AND b.variant_id=:variantId
         FOR UPDATE`,
        {replacements:{tenantId,locationId:line.location_id,variantId:line.variant_id},
         type:QueryTypes.SELECT,transaction});
      const balance=balances[0];
      if(balance && Number(balance.on_hand)!==Number(line.expected_quantity))
        throw Object.assign(new Error("STOCK_CHANGED_DURING_STOCKTAKE"),{statusCode:409});
      if(!variance) continue;
      if(!balance) {
        if(variance<0) throw Object.assign(new Error("STOCKTAKE_NEGATIVE_WITHOUT_BALANCE"),{statusCode:409});
        await sequelize.query(
          `INSERT INTO inventory.stock_balances(tenant_id,warehouse_id,location_id,variant_id,on_hand)
           VALUES (:tenantId,:warehouseId,:locationId,:variantId,:counted)`,
          {replacements:{tenantId,warehouseId:header.warehouse_id,locationId:line.location_id,
            variantId:line.variant_id,counted:line.counted_quantity},transaction});
      } else {
        const next=Number(balance.on_hand)+variance;
        const protectedQty=Number(balance.reserved)+Number(balance.damaged)+Number(balance.quarantined);
        if(next<protectedQty) throw Object.assign(new Error("STOCKTAKE_VARIANCE_CONFLICTS_WITH_PROTECTED_STOCK"),{statusCode:409});
        await sequelize.query(
          `UPDATE inventory.stock_balances SET on_hand=:next,version=version+1,updated_at=now()
           WHERE tenant_id=:tenantId AND location_id=:locationId AND variant_id=:variantId`,
          {replacements:{tenantId,locationId:line.location_id,variantId:line.variant_id,next},transaction});
      }
      await sequelize.query(
        `INSERT INTO inventory.stock_movements
         (tenant_id,warehouse_id,location_id,variant_id,movement_type,quantity_delta,on_hand_after,
          reserved_after,idempotency_key,reference_type,reference_id,notes,actor_user_id,reason_code,request_fingerprint)
         VALUES (:tenantId,:warehouseId,:locationId,:variantId,'adjustment',:variance,:counted,
          :reserved,:idempotencyKey,'stocktake',:stocktakeId,:notes,:actorUserId,'cycle_count',:fingerprint)`,
        {replacements:{tenantId,warehouseId:header.warehouse_id,locationId:line.location_id,
          variantId:line.variant_id,variance,onHand:line.counted_quantity,counted:line.counted_quantity,
          reserved:balance?.reserved??"0",idempotencyKey:`stocktake:${input.stocktakeId}:${line.id}`,
          stocktakeId:input.stocktakeId,notes:"Stocktake variance adjustment",actorUserId:input.actorUserId,
          fingerprint:stocktakeFingerprint({stocktakeId:input.stocktakeId,lineId:line.id,variance:line.variance_quantity})},transaction});
      adjusted++;
    }
    await sequelize.query(
      `UPDATE inventory.stocktakes SET status='completed',completed_by=:actorUserId,completed_at=now()
       WHERE id=:stocktakeId AND tenant_id=:tenantId`,
      {replacements:{tenantId,...input},transaction});
    return {stocktakeId:input.stocktakeId,status:"completed",lineCount:lines.length,adjustedLines:adjusted};
  });
}

export async function getStocktake(tenantId:string,stocktakeId:string) {
  return withTenantTransaction(tenantId,async transaction=>{
    const headers=await sequelize.query<any>(
      `SELECT id,warehouse_id,stocktake_number,status,notes,created_at,completed_at
       FROM inventory.stocktakes WHERE id=:stocktakeId AND tenant_id=:tenantId`,
      {replacements:{tenantId,stocktakeId},type:QueryTypes.SELECT,transaction});
    if(!headers.length) throw Object.assign(new Error("STOCKTAKE_NOT_FOUND"),{statusCode:404});
    const lines=await sequelize.query<any>(
      `SELECT l.id,l.location_id,sl.code AS location_code,l.variant_id,v.sku,
        l.expected_quantity,l.counted_quantity,l.variance_quantity,l.counted_at
       FROM inventory.stocktake_lines l
       JOIN inventory.stock_locations sl ON sl.id=l.location_id AND sl.tenant_id=l.tenant_id
       JOIN catalogue.product_variants v ON v.id=l.variant_id AND v.tenant_id=l.tenant_id
       WHERE l.tenant_id=:tenantId AND l.stocktake_id=:stocktakeId
       ORDER BY sl.code,v.sku`,
      {replacements:{tenantId,stocktakeId},type:QueryTypes.SELECT,transaction});
    return {...headers[0],lines};
  });
}
