import { createHash } from "node:crypto";
import { QueryTypes } from "sequelize";
import { sequelize } from "../db/index.js";
import { withTenantTransaction } from "../tenancy/context.js";
import { releaseSerialUnitsInTransaction,reserveSerialUnitsInTransaction,fulfillSerialUnitsInTransaction,issueSerialUnitsInTransaction,transitionSerialUnitsForMovementInTransaction } from "./batch-operations-service.js";

type MovementType = "receipt" | "issue" | "adjustment" | "damage" | "quarantine" | "quarantine_release" | "write_off";
interface StockMutation {
  warehouseId: string; locationId: string; variantId: string; batchId?: string | null;
  movementType: MovementType; quantity: string; idempotencyKey: string; adjustmentDirection?: "increase" | "decrease";
  referenceType?: string | null; referenceId?: string | null; notes?: string | null;
  actorUserId?: string | null; reasonCode?: string | null;
}
const decimalPattern = /^\d{1,15}(\.\d{1,3})?$/;

function requestFingerprint(value:unknown):string {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

async function applyMovement(tenantId: string, input: StockMutation) {
  if (!decimalPattern.test(input.quantity) || Number(input.quantity) <= 0) {
    throw Object.assign(new Error("INVALID_STOCK_QUANTITY"), { statusCode: 400 });
  }
  const fingerprint=requestFingerprint({
    warehouseId:input.warehouseId,locationId:input.locationId,variantId:input.variantId,
    batchId:input.batchId??null,movementType:input.movementType,quantity:input.quantity,
    adjustmentDirection:input.adjustmentDirection??"increase",referenceType:input.referenceType??null,
    referenceId:input.referenceId??null,notes:input.notes??null,reasonCode:input.reasonCode??null
  });
  return withTenantTransaction(tenantId, async transaction => {
    await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:lockKey, 0))",
      { replacements: { lockKey: `${tenantId}:${input.idempotencyKey}` }, transaction });
    const existing = await sequelize.query<{ id: string; movement_type: string; on_hand_after: string; request_fingerprint:string|null }>(
      `SELECT id,movement_type,on_hand_after::text,request_fingerprint FROM inventory.stock_movements
        WHERE tenant_id=:tenantId AND idempotency_key=:idempotencyKey`,
      { replacements: { tenantId, idempotencyKey: input.idempotencyKey }, type: QueryTypes.SELECT, transaction }
    );
    if (existing.length) {
      if(existing[0].request_fingerprint!==fingerprint)
        throw Object.assign(new Error("IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_REQUEST"),{statusCode:409});
      return { ...existing[0], replayed: true };
    }

    const location = await sequelize.query<{ id: string }>(
      `SELECT sl.id FROM inventory.stock_locations sl
        JOIN store.warehouses w ON w.id=sl.warehouse_id AND w.tenant_id=sl.tenant_id
       WHERE sl.id=:locationId AND sl.warehouse_id=:warehouseId
         AND sl.tenant_id=:tenantId AND sl.status='active' AND w.status='active'
       FOR UPDATE`,
      { replacements: { ...input, tenantId }, type: QueryTypes.SELECT, transaction }
    );
    if (!location.length) throw Object.assign(new Error("ACTIVE_STOCK_LOCATION_NOT_FOUND"), { statusCode: 404 });

    const variant = await sequelize.query<{ id: string }>(
      `SELECT id FROM catalogue.product_variants
        WHERE id=:variantId AND tenant_id=:tenantId AND status='active'`,
      { replacements: { variantId: input.variantId, tenantId }, type: QueryTypes.SELECT, transaction }
    );
    if (!variant.length) throw Object.assign(new Error("ACTIVE_VARIANT_NOT_FOUND"), { statusCode: 404 });

    await sequelize.query(
      `INSERT INTO inventory.stock_balances
        (tenant_id,warehouse_id,location_id,variant_id)
       VALUES (:tenantId,:warehouseId,:locationId,:variantId)
       ON CONFLICT (tenant_id,location_id,variant_id) DO NOTHING`,
      { replacements: { tenantId, ...input }, transaction }
    );
    const balances = await sequelize.query<{
      on_hand: string; reserved: string; damaged: string; quarantined: string;
    }>(
      `SELECT on_hand::text,reserved::text,damaged::text,quarantined::text
         FROM inventory.stock_balances
        WHERE tenant_id=:tenantId AND location_id=:locationId AND variant_id=:variantId
        FOR UPDATE`,
      { replacements: { tenantId, ...input }, type: QueryTypes.SELECT, transaction }
    );
    const b=balances[0];
    const policyRows=await sequelize.query<any>(
      `SELECT batch_tracking,require_expiry,serial_tracking FROM inventory.variant_batch_policies
        WHERE tenant_id=:tenantId AND variant_id=:variantId`,
      {replacements:{tenantId,variantId:input.variantId},type:QueryTypes.SELECT,transaction});
    const policy=policyRows[0];
    if(policy?.batch_tracking && !input.batchId &&
       ["receipt","issue","write_off","damage","quarantine","quarantine_release","adjustment"].includes(input.movementType))
      throw Object.assign(new Error("BATCH_ID_REQUIRED"),{statusCode:400});
    let batchRow:any=null;
    if(input.batchId){
      const batches=await sequelize.query<any>(
        `SELECT id,status,expiry_date FROM inventory.batches
          WHERE id=:batchId AND tenant_id=:tenantId AND variant_id=:variantId FOR UPDATE`,
        {replacements:{tenantId,batchId:input.batchId,variantId:input.variantId},type:QueryTypes.SELECT,transaction});
      batchRow=batches[0];
      if(!batchRow) throw Object.assign(new Error("BATCH_NOT_FOUND_FOR_VARIANT"),{statusCode:404});
      const permitted=batchRow.status==="active" || ["damage","quarantine","write_off"].includes(input.movementType) ||
        (input.movementType==="adjustment" && input.adjustmentDirection==="decrease");
      if(!permitted) throw Object.assign(new Error("BATCH_NOT_ISSUABLE_FOR_MOVEMENT"),{statusCode:409});
      if(batchRow.expiry_date && new Date(batchRow.expiry_date)<new Date(new Date().toISOString().slice(0,10)))
        throw Object.assign(new Error("EXPIRED_BATCH_BLOCKED"),{statusCode:409});
      if(policy?.require_expiry && !batchRow.expiry_date)
        throw Object.assign(new Error("BATCH_EXPIRY_REQUIRED"),{statusCode:400});
      await sequelize.query(
        `INSERT INTO inventory.batch_stock_balances(tenant_id,batch_id,warehouse_id,location_id,variant_id)
         VALUES(:tenantId,:batchId,:warehouseId,:locationId,:variantId)
         ON CONFLICT(tenant_id,batch_id,location_id) DO NOTHING`,
        {replacements:{tenantId,...input},transaction});
      const bb=await sequelize.query<any>(
        `SELECT on_hand::text,reserved::text,damaged::text,quarantined::text
           FROM inventory.batch_stock_balances
          WHERE tenant_id=:tenantId AND batch_id=:batchId AND location_id=:locationId FOR UPDATE`,
        {replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction});
      const available=Number(bb[0].on_hand)-Number(bb[0].reserved)-Number(bb[0].damaged)-Number(bb[0].quarantined);
      if(["issue","write_off","damage","quarantine"].includes(input.movementType) && available<Number(input.quantity))
        throw Object.assign(new Error("INSUFFICIENT_BATCH_AVAILABLE_STOCK"),{statusCode:409});
      const delta=["issue","write_off"].includes(input.movementType) ||
        (input.movementType==="adjustment" && input.adjustmentDirection==="decrease") ? -Number(input.quantity) :
        ["receipt","adjustment"].includes(input.movementType) ? Number(input.quantity) : 0;
      if(delta!==0 || input.movementType==="damage" || input.movementType==="quarantine" || input.movementType==="quarantine_release"){
        await sequelize.query(
          `UPDATE inventory.batch_stock_balances SET
             on_hand=on_hand+:delta,
             damaged=damaged+CASE WHEN :movementType='damage' THEN :quantity::numeric ELSE 0 END,
             quarantined=quarantined+CASE WHEN :movementType='quarantine' THEN :quantity::numeric WHEN :movementType='quarantine_release' THEN -:quantity::numeric ELSE 0 END,
             updated_at=now()
           WHERE tenant_id=:tenantId AND batch_id=:batchId AND location_id=:locationId
            AND (:movementType<>'quarantine_release' OR quarantined>=:quantity::numeric)`,
          {replacements:{tenantId,batchId:input.batchId,locationId:input.locationId,delta,
            movementType:input.movementType,quantity:input.quantity},transaction});
      }
    }
    const q=Number(input.quantity);
    let onHand=Number(b.on_hand), reserved=Number(b.reserved), damaged=Number(b.damaged), quarantined=Number(b.quarantined);
    if (input.movementType==="receipt") onHand+=q;
    if (input.movementType==="issue" || input.movementType==="write_off") {
      if (onHand-reserved-damaged-quarantined < q)
        throw Object.assign(new Error("INSUFFICIENT_AVAILABLE_STOCK"), { statusCode: 409 });
      onHand-=q;
    }
    if (input.movementType==="damage") {
      if (onHand-reserved-damaged-quarantined < q)
        throw Object.assign(new Error("INSUFFICIENT_AVAILABLE_STOCK"), { statusCode: 409 });
      damaged+=q;
    }
    if (input.movementType==="quarantine") {
      if (onHand-reserved-damaged-quarantined < q)
        throw Object.assign(new Error("INSUFFICIENT_AVAILABLE_STOCK"), { statusCode: 409 });
      quarantined+=q;
    }
    if (input.movementType==="quarantine_release") {
      if (quarantined < q)throw Object.assign(new Error("INSUFFICIENT_QUARANTINED_STOCK"),{statusCode:409});
      quarantined-=q;
    }
    if (input.movementType==="adjustment") {
      if (input.adjustmentDirection==="decrease") {
        if (onHand-reserved-damaged-quarantined < q)
          throw Object.assign(new Error("INSUFFICIENT_AVAILABLE_STOCK"), { statusCode: 409 });
        onHand-=q;
      } else onHand+=q;
    }
    if (onHand < 0 || reserved > onHand || damaged+quarantined > onHand) {
      throw Object.assign(new Error("INSUFFICIENT_OR_INVALID_STOCK"), { statusCode: 409 });
    }

    await sequelize.query(
      `UPDATE inventory.stock_balances
          SET on_hand=:onHand,reserved=:reserved,damaged=:damaged,quarantined=:quarantined,
              version=version+1,updated_at=now()
        WHERE tenant_id=:tenantId AND location_id=:locationId AND variant_id=:variantId`,
      { replacements: { tenantId, ...input, onHand, reserved, damaged, quarantined }, transaction }
    );
    const rows=await sequelize.query<{id:string;on_hand_after:string}>(
      `INSERT INTO inventory.stock_movements
        (tenant_id,warehouse_id,location_id,variant_id,batch_id,movement_type,quantity_delta,
         on_hand_after,reserved_after,reference_type,reference_id,idempotency_key,notes,actor_user_id,reason_code,request_fingerprint)
       VALUES (:tenantId,:warehouseId,:locationId,:variantId,:batchId,:movementType,
         CASE WHEN :movementType IN ('issue','write_off','damage','quarantine') OR (:movementType='adjustment' AND :adjustmentDirection='decrease') THEN -:quantity::numeric
         WHEN :movementType IN ('quarantine_release','reserve','release') THEN 0 ELSE :quantity::numeric END,
         :onHand,:reserved,:referenceType,:referenceId,:idempotencyKey,:notes,:actorUserId,:reasonCode,:fingerprint)
       RETURNING id,on_hand_after::text`,
      { replacements: { tenantId, ...input, batchId:input.batchId??null, onHand, reserved,
        adjustmentDirection: input.adjustmentDirection??"increase", referenceType: input.referenceType??null, referenceId: input.referenceId??null,
        notes: input.notes??null, actorUserId: input.actorUserId??null,
        reasonCode:input.reasonCode??null,fingerprint },
        type: QueryTypes.SELECT, transaction }
    );
    if(policy?.serial_tracking){
      const referenceType=input.referenceType??"inventory_movement",referenceId=input.referenceId??rows[0].id;
      if(input.movementType==="issue")await issueSerialUnitsInTransaction(tenantId,transaction,{variantId:input.variantId,warehouseId:input.warehouseId,
        locationId:input.locationId,batchId:input.batchId??null,quantity:input.quantity,referenceType,referenceId,idempotencyKey:`${input.idempotencyKey}:serial`,actorUserId:input.actorUserId??null});
      else if(input.movementType==="damage"||input.movementType==="quarantine")await transitionSerialUnitsForMovementInTransaction(tenantId,transaction,{variantId:input.variantId,
        warehouseId:input.warehouseId,locationId:input.locationId,batchId:input.batchId??null,quantity:input.quantity,fromStatus:"available",toStatus:"quarantined",
        referenceType,referenceId,idempotencyKey:`${input.idempotencyKey}:serial`,actorUserId:input.actorUserId??null,reason:input.movementType});
      else if(input.movementType==="write_off"||(input.movementType==="adjustment"&&input.adjustmentDirection==="decrease"))await transitionSerialUnitsForMovementInTransaction(tenantId,transaction,{variantId:input.variantId,
        warehouseId:input.warehouseId,locationId:input.locationId,batchId:input.batchId??null,quantity:input.quantity,fromStatus:"available",toStatus:"written_off",
        referenceType,referenceId,idempotencyKey:`${input.idempotencyKey}:serial`,actorUserId:input.actorUserId??null,reason:"stock_write_off"});
      else if(input.movementType==="quarantine_release")await transitionSerialUnitsForMovementInTransaction(tenantId,transaction,{variantId:input.variantId,
        warehouseId:input.warehouseId,locationId:input.locationId,batchId:input.batchId??null,quantity:input.quantity,fromStatus:"quarantined",toStatus:"available",
        referenceType,referenceId,idempotencyKey:`${input.idempotencyKey}:serial`,actorUserId:input.actorUserId??null,reason:"quarantine_release"});
    }
    return { ...rows[0], replayed:false };
  });
}

export async function createStockLocation(tenantId: string, input: {
  warehouseId: string; code: string; name: string; locationType: "storage"|"receiving"|"dispatch"|"quarantine"|"damaged";
}) {
  return withTenantTransaction(tenantId, async transaction => {
    const rows=await sequelize.query(
      `INSERT INTO inventory.stock_locations(tenant_id,warehouse_id,code,name,location_type)
       SELECT :tenantId,w.id,:code,:name,:locationType FROM store.warehouses w
        WHERE w.id=:warehouseId AND w.tenant_id=:tenantId AND w.status='active'
       RETURNING id,warehouse_id,code,name,location_type,status`,
      { replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction }
    );
    if (!rows.length) throw Object.assign(new Error("ACTIVE_WAREHOUSE_NOT_FOUND"),{statusCode:404});
    return rows[0];
  });
}

export async function receiveStock(tenantId:string,input:Omit<StockMutation,"movementType">) {
  return applyMovement(tenantId,{...input,movementType:"receipt"});
}
export async function issueStock(tenantId:string,input:Omit<StockMutation,"movementType">) {
  return applyMovement(tenantId,{...input,movementType:"issue"});
}
export async function adjustStock(tenantId:string,input:Omit<StockMutation,"movementType">) {
  return applyMovement(tenantId,{...input,movementType:"adjustment"});
}
export async function damageStock(tenantId:string,input:Omit<StockMutation,"movementType">) {
  return applyMovement(tenantId,{...input,movementType:"damage"});
}
export async function quarantineStock(tenantId:string,input:Omit<StockMutation,"movementType">) {
  return applyMovement(tenantId,{...input,movementType:"quarantine"});
}
export async function releaseQuarantinedStock(tenantId:string,input:Omit<StockMutation,"movementType">) {
  return applyMovement(tenantId,{...input,movementType:"quarantine_release"});
}
export async function writeOffStock(tenantId:string,input:Omit<StockMutation,"movementType">) {
  return applyMovement(tenantId,{...input,movementType:"write_off"});
}

export async function transferStock(tenantId:string,input:{
  fromWarehouseId:string;fromLocationId:string;toWarehouseId:string;toLocationId:string;
  variantId:string;quantity:string;batchId?:string|null;idempotencyKey:string;actorUserId?:string|null;notes?:string|null;
}) {
  if (!decimalPattern.test(input.quantity) || Number(input.quantity)<=0)
    throw Object.assign(new Error("INVALID_STOCK_QUANTITY"),{statusCode:400});
  const fingerprint=requestFingerprint({operation:"transfer",fromWarehouseId:input.fromWarehouseId,
    fromLocationId:input.fromLocationId,toWarehouseId:input.toWarehouseId,toLocationId:input.toLocationId,
    variantId:input.variantId,quantity:input.quantity,batchId:input.batchId??null,notes:input.notes??null});
  return withTenantTransaction(tenantId,async transaction=>{
    await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:lockKey, 0))",
      {replacements:{lockKey:`${tenantId}:${input.idempotencyKey}`},transaction});
    const prior=await sequelize.query<any>(
      `SELECT id,request_fingerprint FROM inventory.stock_movements WHERE tenant_id=:tenantId AND idempotency_key=:key`,
      {replacements:{tenantId,key:input.idempotencyKey+":out"},type:QueryTypes.SELECT,transaction});
    if(prior.length) {
      if(prior[0].request_fingerprint!==fingerprint)
        throw Object.assign(new Error("IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_REQUEST"),{statusCode:409});
      return {replayed:true};
    }
    const locs=await sequelize.query<{id:string;warehouse_id:string}>(
      `SELECT id,warehouse_id FROM inventory.stock_locations
        WHERE tenant_id=:tenantId AND id IN (:fromLocationId,:toLocationId) AND status='active'
        ORDER BY id FOR UPDATE`,
      {replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction});
    if(locs.length!==2) throw Object.assign(new Error("TRANSFER_LOCATION_NOT_FOUND"),{statusCode:404});
    if (!locs.some((x:{id:string;warehouse_id:string})=>x.id===input.fromLocationId && x.warehouse_id===input.fromWarehouseId) ||
        !locs.some((x:{id:string;warehouse_id:string})=>x.id===input.toLocationId && x.warehouse_id===input.toWarehouseId))
      throw Object.assign(new Error("TRANSFER_LOCATION_WAREHOUSE_MISMATCH"),{statusCode:400});
    const wh=await sequelize.query<{id:string}>(
      `SELECT id FROM store.warehouses WHERE tenant_id=:tenantId
        AND id IN (:fromWarehouseId,:toWarehouseId) AND status='active'`,
      {replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction});
    if(wh.length!==new Set([input.fromWarehouseId,input.toWarehouseId]).size)
      throw Object.assign(new Error("TRANSFER_WAREHOUSE_NOT_FOUND"),{statusCode:404});
    const variant=await sequelize.query<{id:string}>(
      `SELECT id FROM catalogue.product_variants WHERE id=:variantId AND tenant_id=:tenantId AND status='active'`,
      {replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction});
    if(!variant.length) throw Object.assign(new Error("ACTIVE_VARIANT_NOT_FOUND"),{statusCode:404});
    const batchPolicy=await sequelize.query<any>(
      `SELECT batch_tracking FROM inventory.variant_batch_policies WHERE tenant_id=:tenantId AND variant_id=:variantId`,
      {replacements:{tenantId,variantId:input.variantId},type:QueryTypes.SELECT,transaction});
    if(batchPolicy[0]?.batch_tracking && !input.batchId)
      throw Object.assign(new Error("BATCH_ID_REQUIRED"),{statusCode:400});
    if(input.batchId) {
      const batch=await sequelize.query<any>(
        `SELECT id,status FROM inventory.batches WHERE id=:batchId AND tenant_id=:tenantId AND variant_id=:variantId FOR UPDATE`,
        {replacements:{tenantId,batchId:input.batchId,variantId:input.variantId},type:QueryTypes.SELECT,transaction});
      if(!batch.length || batch[0].status!=="active")
        throw Object.assign(new Error("BATCH_NOT_ISSUABLE"),{statusCode:409});
    }

    const balanceRows=await sequelize.query<{location_id:string;on_hand:string;reserved:string;damaged:string;quarantined:string}>(
      `SELECT location_id,on_hand::text,reserved::text,damaged::text,quarantined::text
         FROM inventory.stock_balances
        WHERE tenant_id=:tenantId AND location_id IN (:fromLocationId,:toLocationId) AND variant_id=:variantId
        ORDER BY location_id FOR UPDATE`,
      {replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction});
    const source=balanceRows.find((x:{location_id:string;on_hand:string;reserved:string;damaged:string;quarantined:string})=>x.location_id===input.fromLocationId);
    if(!source || Number(source.on_hand)-Number(source.reserved)-Number(source.damaged)-Number(source.quarantined)<Number(input.quantity))
      throw Object.assign(new Error("INSUFFICIENT_AVAILABLE_STOCK"),{statusCode:409});
    if(input.batchId) {
      const sourceBatch=await sequelize.query<any>(
        `SELECT on_hand::text,reserved::text,damaged::text,quarantined::text
         FROM inventory.batch_stock_balances WHERE tenant_id=:tenantId AND batch_id=:batchId
          AND location_id=:fromLocationId FOR UPDATE`,
        {replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction});
      const available=sourceBatch.length ? Number(sourceBatch[0].on_hand)-Number(sourceBatch[0].reserved)-
        Number(sourceBatch[0].damaged)-Number(sourceBatch[0].quarantined) : 0;
      if(available<Number(input.quantity))
        throw Object.assign(new Error("INSUFFICIENT_BATCH_AVAILABLE_STOCK"),{statusCode:409});
    }
    await sequelize.query(
      `INSERT INTO inventory.stock_balances(tenant_id,warehouse_id,location_id,variant_id)
       VALUES (:tenantId,:toWarehouseId,:toLocationId,:variantId)
       ON CONFLICT(tenant_id,location_id,variant_id) DO NOTHING`,
      {replacements:{tenantId,...input},transaction});
    const sourceAfter=Number(source.on_hand)-Number(input.quantity);
    await sequelize.query(
      `UPDATE inventory.stock_balances SET on_hand=:after,version=version+1,updated_at=now()
        WHERE tenant_id=:tenantId AND location_id=:fromLocationId AND variant_id=:variantId`,
      {replacements:{tenantId,...input,after:sourceAfter},transaction});
    const destRows=await sequelize.query<{on_hand:string;reserved:string}>(
      `SELECT on_hand::text,reserved::text FROM inventory.stock_balances
        WHERE tenant_id=:tenantId AND location_id=:toLocationId AND variant_id=:variantId FOR UPDATE`,
      {replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction});
    const destAfter=Number(destRows[0].on_hand)+Number(input.quantity);
    if(input.batchId) {
      await sequelize.query(
        `INSERT INTO inventory.batch_stock_balances(tenant_id,batch_id,warehouse_id,location_id,variant_id)
         VALUES(:tenantId,:batchId,:toWarehouseId,:toLocationId,:variantId)
         ON CONFLICT(tenant_id,batch_id,location_id) DO NOTHING`,
        {replacements:{tenantId,...input},transaction});
      await sequelize.query(
        `UPDATE inventory.batch_stock_balances SET on_hand=on_hand-:quantity::numeric,updated_at=now()
         WHERE tenant_id=:tenantId AND batch_id=:batchId AND location_id=:fromLocationId`,
        {replacements:{tenantId,...input},transaction});
      await sequelize.query(
        `UPDATE inventory.batch_stock_balances SET on_hand=on_hand+:quantity::numeric,updated_at=now()
         WHERE tenant_id=:tenantId AND batch_id=:batchId AND location_id=:toLocationId`,
        {replacements:{tenantId,...input},transaction});
    }
    await sequelize.query(
      `UPDATE inventory.stock_balances SET on_hand=:after,version=version+1,updated_at=now()
        WHERE tenant_id=:tenantId AND location_id=:toLocationId AND variant_id=:variantId`,
      {replacements:{tenantId,...input,after:destAfter},transaction});
    const common={tenantId,variantId:input.variantId,quantity:input.quantity,
      actorUserId:input.actorUserId??null,notes:input.notes??null};
    await sequelize.query(
      `INSERT INTO inventory.stock_movements
       (tenant_id,warehouse_id,location_id,variant_id,batch_id,movement_type,quantity_delta,on_hand_after,reserved_after,idempotency_key,notes,actor_user_id,request_fingerprint)
       VALUES (:tenantId,:fromWarehouseId,:fromLocationId,:variantId,:batchId,'transfer_out',-:quantity::numeric,:sourceAfter,:sourceReserved,:keyOut,:notes,:actorUserId,:fingerprint),
              (:tenantId,:toWarehouseId,:toLocationId,:variantId,:batchId,'transfer_in',:quantity::numeric,:destAfter,:destReserved,:keyIn,:notes,:actorUserId,:fingerprint)`,
      {replacements:{...common,batchId:input.batchId??null,fromWarehouseId:input.fromWarehouseId,fromLocationId:input.fromLocationId,
        toWarehouseId:input.toWarehouseId,toLocationId:input.toLocationId,sourceAfter,
        sourceReserved:source.reserved,destAfter,destReserved:destRows[0].reserved,
        keyOut:input.idempotencyKey+":out",keyIn:input.idempotencyKey+":in",fingerprint},transaction});
    return {replayed:false,sourceOnHand:sourceAfter,destinationOnHand:destAfter};
  });
}

export async function reserveStock(tenantId:string,input:{
  warehouseId:string;locationId:string;variantId:string;quantity:string;
  referenceType:string;referenceId:string;expiresAt?:string|null;idempotencyKey:string;
}) {
  if(!decimalPattern.test(input.quantity)||Number(input.quantity)<=0)
    throw Object.assign(new Error("INVALID_STOCK_QUANTITY"),{statusCode:400});
  const fingerprint=requestFingerprint({operation:"reserve",warehouseId:input.warehouseId,locationId:input.locationId,
    variantId:input.variantId,quantity:input.quantity,referenceType:input.referenceType,
    referenceId:input.referenceId,expiresAt:input.expiresAt??null});
  return withTenantTransaction(tenantId,async transaction=>{
    await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:lockKey, 0))",
      {replacements:{lockKey:`${tenantId}:${input.idempotencyKey}`},transaction});
    const prior=await sequelize.query<any>(
      `SELECT id,request_fingerprint FROM inventory.stock_movements WHERE tenant_id=:tenantId AND idempotency_key=:idempotencyKey`,
      {replacements:{tenantId,idempotencyKey:input.idempotencyKey},type:QueryTypes.SELECT,transaction});
    if(prior.length) {
      if(prior[0].request_fingerprint!==fingerprint)
        throw Object.assign(new Error("IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_REQUEST"),{statusCode:409});
      return {replayed:true};
    }
    const policy=await sequelize.query<any>(`SELECT batch_tracking FROM inventory.variant_batch_policies WHERE tenant_id=:tenantId AND variant_id=:variantId`,
      {replacements:{tenantId,variantId:input.variantId},type:QueryTypes.SELECT,transaction});
    if(policy[0]?.batch_tracking)throw Object.assign(new Error("USE_FEFO_BATCH_RESERVATION_API"),{statusCode:409});
    const rows=await sequelize.query<{on_hand:string;reserved:string}>(
      `SELECT b.on_hand::text,b.reserved::text,b.damaged::text,b.quarantined::text FROM inventory.stock_balances b
       JOIN inventory.stock_locations l ON l.id=b.location_id AND l.tenant_id=b.tenant_id
       JOIN store.warehouses w ON w.id=b.warehouse_id AND w.tenant_id=b.tenant_id
       WHERE b.tenant_id=:tenantId AND b.location_id=:locationId AND b.warehouse_id=:warehouseId
        AND b.variant_id=:variantId AND l.status='active' AND w.status='active' FOR UPDATE`,
      {replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction});
    if(!rows.length||Number(rows[0].on_hand)-Number(rows[0].reserved)-Number(rows[0].damaged)-Number(rows[0].quarantined)<Number(input.quantity))
      throw Object.assign(new Error("INSUFFICIENT_AVAILABLE_STOCK"),{statusCode:409});
    const newReserved=Number(rows[0].reserved)+Number(input.quantity);
    const resRows=await sequelize.query<{id:string}>(
      `INSERT INTO inventory.stock_reservations
       (tenant_id,warehouse_id,location_id,variant_id,reference_type,reference_id,quantity,expires_at)
       VALUES (:tenantId,:warehouseId,:locationId,:variantId,:referenceType,:referenceId,:quantity,:expiresAt)
       RETURNING id`,
      {replacements:{tenantId,...input,expiresAt:input.expiresAt??null},type:QueryTypes.SELECT,transaction});
    await sequelize.query(
      `UPDATE inventory.stock_balances SET reserved=:reserved,version=version+1,updated_at=now()
        WHERE tenant_id=:tenantId AND location_id=:locationId AND variant_id=:variantId`,
      {replacements:{tenantId,...input,reserved:newReserved},transaction});
    await reserveSerialUnitsInTransaction(tenantId,transaction,{variantId:input.variantId,warehouseId:input.warehouseId,locationId:input.locationId,
      batchId:null,quantity:input.quantity,referenceType:input.referenceType,referenceId:input.referenceId,idempotencyKey:`${input.idempotencyKey}:serial`});
    await sequelize.query(
      `INSERT INTO inventory.stock_movements
       (tenant_id,warehouse_id,location_id,variant_id,movement_type,quantity_delta,on_hand_after,reserved_after,idempotency_key,reference_type,reference_id,request_fingerprint)
       VALUES (:tenantId,:warehouseId,:locationId,:variantId,'reserve',0,:onHand,:reserved,:idempotencyKey,:referenceType,:referenceId,:fingerprint)`,
      {replacements:{tenantId,...input,onHand:rows[0].on_hand,reserved:newReserved,fingerprint},transaction});
    return {id:resRows[0].id,reserved:newReserved,replayed:false};
  });
}

export async function listStock(tenantId:string,filters:{warehouseId?:string;locationId?:string;variantId?:string}) {
  return withTenantTransaction(tenantId,transaction=>sequelize.query(
    `SELECT b.warehouse_id,b.location_id,l.code AS location_code,b.variant_id,v.sku,
       b.on_hand,b.reserved,(b.on_hand-b.reserved-b.damaged-b.quarantined) AS available,
       b.damaged,b.quarantined,b.version,b.updated_at
     FROM inventory.stock_balances b
     JOIN inventory.stock_locations l ON l.id=b.location_id AND l.tenant_id=b.tenant_id
     JOIN catalogue.product_variants v ON v.id=b.variant_id AND v.tenant_id=b.tenant_id
     WHERE b.tenant_id=:tenantId
       AND (:warehouseId IS NULL OR b.warehouse_id=:warehouseId)
       AND (:locationId IS NULL OR b.location_id=:locationId)
       AND (:variantId IS NULL OR b.variant_id=:variantId)
     ORDER BY l.code,v.sku LIMIT 500`,
    {replacements:{tenantId,...filters,warehouseId:filters.warehouseId??null,
      locationId:filters.locationId??null,variantId:filters.variantId??null},
      type:QueryTypes.SELECT,transaction}));
}

export async function listMovements(tenantId:string,filters:{variantId?:string;locationId?:string;limit?:number}) {
  return withTenantTransaction(tenantId,transaction=>sequelize.query(
    `SELECT id,warehouse_id,location_id,variant_id,movement_type,quantity_delta,
       on_hand_after,reserved_after,reference_type,reference_id,notes,actor_user_id,occurred_at
     FROM inventory.stock_movements WHERE tenant_id=:tenantId
       AND (:variantId IS NULL OR variant_id=:variantId)
       AND (:locationId IS NULL OR location_id=:locationId)
     ORDER BY occurred_at DESC LIMIT :limit`,
    {replacements:{tenantId,...filters,variantId:filters.variantId??null,
      locationId:filters.locationId??null,limit:Math.min(Math.max(filters.limit??100,1),500)},
      type:QueryTypes.SELECT,transaction}));
}


export async function releaseReservation(tenantId:string,input:{
  reservationId:string;idempotencyKey:string;actorUserId?:string|null;
}) {
  const fingerprint=requestFingerprint({operation:"release",reservationId:input.reservationId});
  return withTenantTransaction(tenantId,async transaction=>{
    await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:lockKey, 0))",
      {replacements:{lockKey:`${tenantId}:${input.idempotencyKey}`},transaction});
    const prior=await sequelize.query<any>(
      `SELECT id,request_fingerprint FROM inventory.stock_movements WHERE tenant_id=:tenantId AND idempotency_key=:idempotencyKey`,
      {replacements:{tenantId,idempotencyKey:input.idempotencyKey},type:QueryTypes.SELECT,transaction});
    if(prior.length) {
      if(prior[0].request_fingerprint!==fingerprint)
        throw Object.assign(new Error("IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_REQUEST"),{statusCode:409});
      return {replayed:true};
    }
    const rows=await sequelize.query<{
      id:string;warehouse_id:string;location_id:string;variant_id:string;batch_id:string|null;reference_type:string;reference_id:string;quantity:string;status:string;
    }>(
      `SELECT id,warehouse_id,location_id,variant_id,batch_id,reference_type,reference_id,quantity::text,status
         FROM inventory.stock_reservations
        WHERE id=:reservationId AND tenant_id=:tenantId
        FOR UPDATE`,
      {replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction});
    const r=rows[0];
    if(!r) throw Object.assign(new Error("RESERVATION_NOT_FOUND"),{statusCode:404});
    if(r.status!=="active") throw Object.assign(new Error("RESERVATION_NOT_ACTIVE"),{statusCode:409});
    const balances=await sequelize.query<{on_hand:string;reserved:string}>(
      `SELECT on_hand::text,reserved::text FROM inventory.stock_balances
        WHERE tenant_id=:tenantId AND location_id=:locationId AND variant_id=:variantId FOR UPDATE`,
      {replacements:{tenantId,locationId:r.location_id,variantId:r.variant_id},type:QueryTypes.SELECT,transaction});
    if(!balances.length||Number(balances[0].reserved)<Number(r.quantity))
      throw Object.assign(new Error("RESERVATION_BALANCE_MISMATCH"),{statusCode:409});
    const reserved=Number(balances[0].reserved)-Number(r.quantity);
    await sequelize.query(
      `UPDATE inventory.stock_balances SET reserved=:reserved,version=version+1,updated_at=now()
        WHERE tenant_id=:tenantId AND location_id=:locationId AND variant_id=:variantId`,
      {replacements:{tenantId,locationId:r.location_id,variantId:r.variant_id,reserved},transaction});
    if(r.batch_id){
      const batch=await sequelize.query<any>(`UPDATE inventory.batch_stock_balances SET reserved=reserved-:quantity::numeric,updated_at=now()
       WHERE tenant_id=:tenantId AND batch_id=:batchId AND location_id=:locationId AND reserved>=:quantity::numeric RETURNING id`,
       {replacements:{tenantId,batchId:r.batch_id,locationId:r.location_id,quantity:r.quantity},type:QueryTypes.SELECT,transaction});
      if(!batch.length)throw Object.assign(new Error("BATCH_RESERVATION_BALANCE_MISMATCH"),{statusCode:409});
    }
    await releaseSerialUnitsInTransaction(tenantId,transaction,{variantId:r.variant_id,referenceType:r.reference_type,referenceId:r.reference_id,
      idempotencyKey:`${input.idempotencyKey}:serial`,batchId:r.batch_id??null,quantity:r.quantity,actorUserId:input.actorUserId??null});
    await sequelize.query(
      `UPDATE inventory.stock_reservations SET status='released',updated_at=now()
        WHERE id=:reservationId AND tenant_id=:tenantId`,
      {replacements:{tenantId,reservationId:r.id},transaction});
    await sequelize.query(
      `INSERT INTO inventory.stock_movements
       (tenant_id,warehouse_id,location_id,variant_id,batch_id,movement_type,quantity_delta,on_hand_after,reserved_after,
        idempotency_key,reference_type,reference_id,actor_user_id,request_fingerprint)
       VALUES (:tenantId,:warehouseId,:locationId,:variantId,:batchId,'release',0,:onHand,:reserved,
         :idempotencyKey,:referenceType,:referenceId,:actorUserId,:fingerprint)`,
      {replacements:{tenantId,warehouseId:r.warehouse_id,locationId:r.location_id,variantId:r.variant_id,batchId:r.batch_id??null,
        onHand:balances[0].on_hand,reserved,idempotencyKey:input.idempotencyKey,referenceType:r.reference_type,referenceId:r.reference_id,
        actorUserId:input.actorUserId??null,fingerprint},transaction});
    return {replayed:false,reserved};
  });
}


export async function fulfillReservation(tenantId:string,input:{
  reservationId:string;idempotencyKey:string;actorUserId:string;
}) {
  const fingerprint=requestFingerprint({operation:"fulfill",reservationId:input.reservationId});
  return withTenantTransaction(tenantId,async transaction=>{
    await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:lockKey, 0))",
      {replacements:{lockKey:`${tenantId}:${input.idempotencyKey}`},transaction});
    const prior=await sequelize.query<any>(
      `SELECT id,movement_type,on_hand_after::text,request_fingerprint FROM inventory.stock_movements
       WHERE tenant_id=:tenantId AND idempotency_key=:idempotencyKey`,
      {replacements:{tenantId,idempotencyKey:input.idempotencyKey},type:QueryTypes.SELECT,transaction});
    if(prior.length) {
      if(prior[0].request_fingerprint!==fingerprint)
        throw Object.assign(new Error("IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_REQUEST"),{statusCode:409});
      return {...prior[0],replayed:true};
    }
    const reservations=await sequelize.query<any>(
      `SELECT id,warehouse_id,location_id,variant_id,batch_id,reference_type,reference_id,quantity::text,status
       FROM inventory.stock_reservations WHERE id=:reservationId AND tenant_id=:tenantId FOR UPDATE`,
      {replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction});
    const reservation=reservations[0];
    if(!reservation) throw Object.assign(new Error("RESERVATION_NOT_FOUND"),{statusCode:404});
    if(reservation.status!=="active") throw Object.assign(new Error("RESERVATION_NOT_ACTIVE"),{statusCode:409});
    const balances=await sequelize.query<any>(
      `SELECT on_hand::text,reserved::text FROM inventory.stock_balances
       WHERE tenant_id=:tenantId AND location_id=:locationId AND variant_id=:variantId FOR UPDATE`,
      {replacements:{tenantId,locationId:reservation.location_id,variantId:reservation.variant_id},
       type:QueryTypes.SELECT,transaction});
    const balance=balances[0];
    if(!balance || Number(balance.reserved)<Number(reservation.quantity) ||
       Number(balance.on_hand)<Number(reservation.quantity))
      throw Object.assign(new Error("RESERVATION_BALANCE_MISMATCH"),{statusCode:409});
    const onHand=Number(balance.on_hand)-Number(reservation.quantity);
    const reserved=Number(balance.reserved)-Number(reservation.quantity);
    await sequelize.query(
      `UPDATE inventory.stock_balances SET on_hand=:onHand,reserved=:reserved,
        version=version+1,updated_at=now()
       WHERE tenant_id=:tenantId AND location_id=:locationId AND variant_id=:variantId`,
      {replacements:{tenantId,locationId:reservation.location_id,variantId:reservation.variant_id,onHand,reserved},transaction});
    if(reservation.batch_id){
      const batch=await sequelize.query<any>(`UPDATE inventory.batch_stock_balances SET on_hand=on_hand-:quantity::numeric,reserved=reserved-:quantity::numeric,updated_at=now()
       WHERE tenant_id=:tenantId AND batch_id=:batchId AND location_id=:locationId AND on_hand>=:quantity::numeric AND reserved>=:quantity::numeric RETURNING id`,
       {replacements:{tenantId,batchId:reservation.batch_id,locationId:reservation.location_id,quantity:reservation.quantity},type:QueryTypes.SELECT,transaction});
      if(!batch.length)throw Object.assign(new Error("BATCH_RESERVATION_BALANCE_MISMATCH"),{statusCode:409});
    }
    await fulfillSerialUnitsInTransaction(tenantId,transaction,{variantId:reservation.variant_id,referenceType:reservation.reference_type,referenceId:reservation.reference_id,
      quantity:reservation.quantity,idempotencyKey:`${input.idempotencyKey}:serial`,batchId:reservation.batch_id??null,actorUserId:input.actorUserId??null});
    await sequelize.query(
      `UPDATE inventory.stock_reservations SET status='fulfilled',updated_at=now()
       WHERE id=:reservationId AND tenant_id=:tenantId`,
      {replacements:{tenantId,reservationId:reservation.id},transaction});
    const rows=await sequelize.query<any>(
      `INSERT INTO inventory.stock_movements
       (tenant_id,warehouse_id,location_id,variant_id,batch_id,movement_type,quantity_delta,on_hand_after,
        reserved_after,idempotency_key,reference_type,reference_id,notes,actor_user_id,request_fingerprint)
       VALUES (:tenantId,:warehouseId,:locationId,:variantId,:batchId,'issue',-:quantity::numeric,
         :onHand,:reserved,:idempotencyKey,:referenceType,:referenceId,
        'Reserved stock fulfilled',:actorUserId,:fingerprint)
       RETURNING id,on_hand_after::text`,
      {replacements:{tenantId,warehouseId:reservation.warehouse_id,locationId:reservation.location_id,
        variantId:reservation.variant_id,batchId:reservation.batch_id??null,quantity:reservation.quantity,onHand,reserved,
        idempotencyKey:input.idempotencyKey,referenceType:reservation.reference_type,referenceId:reservation.reference_id,actorUserId:input.actorUserId,fingerprint},
       type:QueryTypes.SELECT,transaction});
    return {...rows[0],replayed:false,reserved};
  });
}

export async function expireReservations(tenantId:string,limit=100) {
  const boundedLimit=Math.min(Math.max(Math.trunc(limit)||100,1),500);
  return withTenantTransaction(tenantId,async transaction=>{
    const reservations=await sequelize.query<any>(
      `SELECT id,warehouse_id,location_id,variant_id,batch_id,reference_type,reference_id,quantity::text
       FROM inventory.stock_reservations
       WHERE tenant_id=:tenantId AND status='active' AND reference_type<>'bill'
         AND expires_at IS NOT NULL AND expires_at<=now()
       ORDER BY expires_at,id LIMIT :limit FOR UPDATE SKIP LOCKED`,
      {replacements:{tenantId,limit:boundedLimit},type:QueryTypes.SELECT,transaction});
    let expired=0;
    for(const reservation of reservations){
      const balances=await sequelize.query<any>(
        `SELECT on_hand::text,reserved::text FROM inventory.stock_balances
         WHERE tenant_id=:tenantId AND location_id=:locationId AND variant_id=:variantId FOR UPDATE`,
        {replacements:{tenantId,locationId:reservation.location_id,variantId:reservation.variant_id},
         type:QueryTypes.SELECT,transaction});
      const balance=balances[0];
      if(!balance || Number(balance.reserved)<Number(reservation.quantity))
        throw Object.assign(new Error("RESERVATION_BALANCE_MISMATCH"),{statusCode:409});
      const reserved=Number(balance.reserved)-Number(reservation.quantity);
      await sequelize.query(
        `UPDATE inventory.stock_balances SET reserved=:reserved,version=version+1,updated_at=now()
         WHERE tenant_id=:tenantId AND location_id=:locationId AND variant_id=:variantId`,
        {replacements:{tenantId,locationId:reservation.location_id,variantId:reservation.variant_id,reserved},transaction});
      if(reservation.batch_id){
        const batch=await sequelize.query<any>(`UPDATE inventory.batch_stock_balances SET reserved=reserved-:quantity::numeric,updated_at=now()
         WHERE tenant_id=:tenantId AND batch_id=:batchId AND location_id=:locationId AND reserved>=:quantity::numeric RETURNING id`,
         {replacements:{tenantId,batchId:reservation.batch_id,locationId:reservation.location_id,quantity:reservation.quantity},type:QueryTypes.SELECT,transaction});
        if(!batch.length)throw Object.assign(new Error("BATCH_RESERVATION_BALANCE_MISMATCH"),{statusCode:409});
      }
      if(reservation.reference_type==='ecommerce_order')await sequelize.query(`UPDATE commerce.order_reservations SET status='released',updated_at=now()
       WHERE tenant_id=:tenantId AND order_id=:orderId AND location_id=:locationId AND variant_id=:variantId AND status='active'`,
       {replacements:{tenantId,orderId:reservation.reference_id,locationId:reservation.location_id,variantId:reservation.variant_id},transaction});
      if(reservation.reference_type==='ecommerce_order'||reservation.reference_type==='bill')await releaseSerialUnitsInTransaction(tenantId,transaction,{
       variantId:reservation.variant_id,referenceType:reservation.reference_type,referenceId:reservation.reference_id,
       idempotencyKey:`reservation-expire:${reservation.id}:serial`,batchId:reservation.batch_id??null,quantity:reservation.quantity});
      await sequelize.query(
        `UPDATE inventory.stock_reservations SET status='expired',updated_at=now()
         WHERE id=:reservationId AND tenant_id=:tenantId AND status='active'`,
        {replacements:{tenantId,reservationId:reservation.id},transaction});
      await sequelize.query(
        `INSERT INTO inventory.stock_movements
         (tenant_id,warehouse_id,location_id,variant_id,batch_id,movement_type,quantity_delta,on_hand_after,
          reserved_after,idempotency_key,reference_type,reference_id,notes,request_fingerprint)
         VALUES (:tenantId,:warehouseId,:locationId,:variantId,:batchId,'release',0,:onHand,:reserved,
          :idempotencyKey,'reservation',:reservationId,'Expired reservation released',:fingerprint)`,
        {replacements:{tenantId,warehouseId:reservation.warehouse_id,locationId:reservation.location_id,
          variantId:reservation.variant_id,batchId:reservation.batch_id??null,onHand:balance.on_hand,reserved,
          idempotencyKey:`reservation-expire:${reservation.id}`,reservationId:reservation.id,
          fingerprint:requestFingerprint({operation:"expire",reservationId:reservation.id})},transaction});
      expired++;
    }
    return {expired};
  });
}


export async function updateAdjustmentPolicy(tenantId:string,input:{
  approvalThreshold:string;requireApprovalForDecrease:boolean;actorUserId:string;
}) {
  if(!decimalPattern.test(input.approvalThreshold))
    throw Object.assign(new Error("INVALID_APPROVAL_THRESHOLD"),{statusCode:400});
  return withTenantTransaction(tenantId,async transaction=>{
    const rows=await sequelize.query<any>(
      `INSERT INTO inventory.adjustment_policies
       (tenant_id,approval_threshold,require_approval_for_decrease,updated_by)
       VALUES (:tenantId,:approvalThreshold,:requireApprovalForDecrease,:actorUserId)
       ON CONFLICT(tenant_id) DO UPDATE SET approval_threshold=EXCLUDED.approval_threshold,
         require_approval_for_decrease=EXCLUDED.require_approval_for_decrease,
         updated_by=EXCLUDED.updated_by,updated_at=now()
       RETURNING approval_threshold::text,require_approval_for_decrease,updated_at`,
      {replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction});
    return rows[0];
  });
}

export async function getAdjustmentPolicy(tenantId:string) {
  return withTenantTransaction(tenantId,async transaction=>{
    const rows=await sequelize.query<any>(
      `SELECT approval_threshold::text,require_approval_for_decrease,updated_at
       FROM inventory.adjustment_policies WHERE tenant_id=:tenantId`,
      {replacements:{tenantId},type:QueryTypes.SELECT,transaction});
    return rows[0]??{approval_threshold:"999999999999999",require_approval_for_decrease:false};
  });
}

async function applyAdjustmentRequest(tenantId:string,request:any,actorUserId:string) {
  const movement=await applyMovement(tenantId,{
    warehouseId:request.warehouse_id,locationId:request.location_id,variantId:request.variant_id,batchId:request.batch_id??null,
    movementType:"adjustment",quantity:String(request.quantity),adjustmentDirection:request.direction,
    idempotencyKey:`adjustment:${request.id}`,referenceType:"adjustment_request",referenceId:request.id,
    notes:request.notes??`Approved adjustment: ${request.reason_code}`,reasonCode:request.reason_code,
    actorUserId
  });
  await withTenantTransaction(tenantId,async transaction=>{
    await sequelize.query(
      `UPDATE inventory.adjustment_requests SET status='applied',movement_id=:movementId,applied_at=now()
       WHERE id=:requestId AND tenant_id=:tenantId AND status='approved'`,
      {replacements:{tenantId,requestId:request.id,movementId:movement.id},transaction});
  });
  return {...movement,requestId:request.id,status:"applied"};
}

export async function submitStockAdjustment(tenantId:string,input:{
  warehouseId:string;locationId:string;variantId:string;batchId?:string|null;quantity:string;direction:"increase"|"decrease";
  reasonCode:"cycle_count"|"damage_correction"|"receiving_discrepancy"|"shrinkage"|"found_stock"|"write_off"|"other";
  notes?:string|null;idempotencyKey:string;actorUserId:string;
}) {
  if(!decimalPattern.test(input.quantity)||Number(input.quantity)<=0)
    throw Object.assign(new Error("INVALID_STOCK_QUANTITY"),{statusCode:400});
  const fingerprint=requestFingerprint({
    warehouseId:input.warehouseId,locationId:input.locationId,variantId:input.variantId,batchId:input.batchId??null,
    quantity:input.quantity,direction:input.direction,reasonCode:input.reasonCode,notes:input.notes??null
  });
  const request=await withTenantTransaction(tenantId,async transaction=>{
    await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:lockKey,0))",
      {replacements:{lockKey:`${tenantId}:adjustment:${input.idempotencyKey}`},transaction});
    const existing=await sequelize.query<any>(
      `SELECT * FROM inventory.adjustment_requests
       WHERE tenant_id=:tenantId AND idempotency_key=:idempotencyKey FOR UPDATE`,
      {replacements:{tenantId,idempotencyKey:input.idempotencyKey},type:QueryTypes.SELECT,transaction});
    if(existing.length){
      if(existing[0].request_fingerprint!==fingerprint)
        throw Object.assign(new Error("IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_REQUEST"),{statusCode:409});
      return existing[0];
    }
    await sequelize.query(
      `INSERT INTO inventory.adjustment_policies(tenant_id) VALUES(:tenantId)
       ON CONFLICT(tenant_id) DO NOTHING`,
      {replacements:{tenantId},transaction});
    const policies=await sequelize.query<any>(
      `SELECT approval_threshold::text,require_approval_for_decrease
       FROM inventory.adjustment_policies WHERE tenant_id=:tenantId FOR UPDATE`,
      {replacements:{tenantId},type:QueryTypes.SELECT,transaction});
    const policy=policies[0];
    const approvalRequired=Number(input.quantity)>Number(policy.approval_threshold) ||
      (input.direction==="decrease" && policy.require_approval_for_decrease);
    const rows=await sequelize.query<any>(
      `INSERT INTO inventory.adjustment_requests
       (tenant_id,warehouse_id,location_id,variant_id,batch_id,quantity,direction,reason_code,notes,
        idempotency_key,request_fingerprint,status,created_by)
       VALUES(:tenantId,:warehouseId,:locationId,:variantId,:batchId,:quantity,:direction,:reasonCode,:notes,
        :idempotencyKey,:fingerprint,:status,:actorUserId)
       RETURNING *`,
      {replacements:{tenantId,...input,batchId:input.batchId??null,notes:input.notes??null,fingerprint,
        status:approvalRequired?"pending":"approved"},type:QueryTypes.SELECT,transaction});
    if(rows[0].status==="approved"){
      await sequelize.query(
        `INSERT INTO inventory.adjustment_decisions(tenant_id,request_id,decision,actor_user_id,decision_note)
         VALUES(:tenantId,:requestId,'automatic',:actorUserId,'Within configured approval policy')`,
        {replacements:{tenantId,requestId:rows[0].id,actorUserId:input.actorUserId??null},transaction});
    }
    return rows[0];
  });
  if(request.status==="pending"||request.status==="rejected")
    return {requestId:request.id,status:request.status,approvalRequired:true};
  if(request.status==="applied") return {requestId:request.id,status:"applied",replayed:true};
  return applyAdjustmentRequest(tenantId,request,input.actorUserId);
}

export async function decideStockAdjustment(tenantId:string,input:{
  requestId:string;decision:"approve"|"reject";decisionNote?:string|null;actorUserId:string;
}) {
  const request=await withTenantTransaction(tenantId,async transaction=>{
    const rows=await sequelize.query<any>(
      `SELECT * FROM inventory.adjustment_requests
       WHERE id=:requestId AND tenant_id=:tenantId FOR UPDATE`,
      {replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction});
    const row=rows[0];
    if(!row) throw Object.assign(new Error("ADJUSTMENT_REQUEST_NOT_FOUND"),{statusCode:404});
    if(input.decision==="approve" && row.created_by===input.actorUserId)
      throw Object.assign(new Error("REQUESTER_CANNOT_APPROVE_OWN_ADJUSTMENT"),{statusCode:403});
    if(row.status==="applied") return row;
    if(row.status==="rejected") throw Object.assign(new Error("ADJUSTMENT_ALREADY_REJECTED"),{statusCode:409});
    if(row.status==="pending"){
      await sequelize.query(
        `UPDATE inventory.adjustment_requests SET status=:status,decided_by=:actorUserId,
          decision_note=:decisionNote,decided_at=now()
         WHERE id=:requestId AND tenant_id=:tenantId`,
        {replacements:{tenantId,requestId:row.id,status:input.decision==="approve"?"approved":"rejected",
          actorUserId:input.actorUserId,decisionNote:input.decisionNote??null},transaction});
      await sequelize.query(
        `INSERT INTO inventory.adjustment_decisions(tenant_id,request_id,decision,actor_user_id,decision_note)
         VALUES(:tenantId,:requestId,:decision,:actorUserId,:decisionNote)`,
        {replacements:{tenantId,requestId:row.id,decision:input.decision==="approve"?"approved":"rejected",
          actorUserId:input.actorUserId,decisionNote:input.decisionNote??null},transaction});
      return {...row,status:input.decision==="approve"?"approved":"rejected",
        decided_by:input.actorUserId,decision_note:input.decisionNote??null};
    }
    if(row.status==="approved"&&input.decision==="reject")
      throw Object.assign(new Error("APPROVED_ADJUSTMENT_CANNOT_BE_REJECTED"),{statusCode:409});
    return row;
  });
  if(request.status==="rejected") return {requestId:request.id,status:"rejected"};
  if(request.status==="applied") return {requestId:request.id,status:"applied",replayed:true};
  return applyAdjustmentRequest(tenantId,request,input.actorUserId);
}

export async function listAdjustmentRequests(tenantId:string,status:"pending"|"approved"|"rejected"|"applied"="pending") {
  return withTenantTransaction(tenantId,async transaction=>
    sequelize.query<any>(
      `SELECT id,warehouse_id,location_id,variant_id,quantity::text,direction,reason_code,notes,
        status,created_by,decided_by,decision_note,created_at,decided_at,applied_at,
        (SELECT COALESCE(json_agg(json_build_object('decision',d.decision,'actorUserId',d.actor_user_id,
          'note',d.decision_note,'createdAt',d.created_at) ORDER BY d.created_at), '[]'::json)
         FROM inventory.adjustment_decisions d
         WHERE d.tenant_id=r.tenant_id AND d.request_id=r.id) AS decisions
       FROM inventory.adjustment_requests r WHERE r.tenant_id=:tenantId AND r.status=:status
       ORDER BY r.created_at DESC LIMIT 200`,
      {replacements:{tenantId,status},type:QueryTypes.SELECT,transaction}));
}
