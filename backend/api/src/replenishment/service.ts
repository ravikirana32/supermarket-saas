import { QueryTypes } from "sequelize";
import { sequelize } from "../db/index.js";
import { withTenantTransaction } from "../tenancy/context.js";
import { resolvePurchaseTax } from "../procurement/service.js";

export async function upsertReplenishmentPolicy(tenantId:string,input:any) {
 return withTenantTransaction(tenantId,async transaction=>{
  const rows=await sequelize.query<any>(
   `INSERT INTO replenishment.policies(tenant_id,warehouse_id,variant_id,minimum_stock,maximum_stock,
     reorder_point,safety_stock,average_daily_demand,review_period_days,preferred_supplier_product_id,enabled,
     forecast_method,seasonal_factor,max_order_quantity,avoid_expiring_batches_days)
    SELECT :tenantId,w.id,v.id,:minimumStock,:maximumStock,:reorderPoint,:safetyStock,
      :averageDailyDemand,:reviewPeriodDays,sp.id,:enabled,:forecastMethod,:seasonalFactor,:maxOrderQuantity,:avoidExpiringBatchesDays
     FROM store.warehouses w JOIN catalogue.product_variants v ON v.id=:variantId AND v.tenant_id=w.tenant_id
     LEFT JOIN procurement.supplier_products sp ON sp.id=:preferredSupplierProductId
       AND sp.tenant_id=w.tenant_id AND sp.variant_id=v.id AND sp.status='active'
     WHERE w.id=:warehouseId AND w.tenant_id=:tenantId AND w.status='active'
       AND (:preferredSupplierProductId::uuid IS NULL OR sp.id IS NOT NULL)
    ON CONFLICT(tenant_id,warehouse_id,variant_id) DO UPDATE SET
      minimum_stock=EXCLUDED.minimum_stock,maximum_stock=EXCLUDED.maximum_stock,
      reorder_point=EXCLUDED.reorder_point,safety_stock=EXCLUDED.safety_stock,
      average_daily_demand=EXCLUDED.average_daily_demand,review_period_days=EXCLUDED.review_period_days,
      preferred_supplier_product_id=EXCLUDED.preferred_supplier_product_id,
      enabled=EXCLUDED.enabled,forecast_method=EXCLUDED.forecast_method,seasonal_factor=EXCLUDED.seasonal_factor,
      max_order_quantity=EXCLUDED.max_order_quantity,avoid_expiring_batches_days=EXCLUDED.avoid_expiring_batches_days,updated_at=now()
    RETURNING id,warehouse_id,variant_id,minimum_stock,maximum_stock,reorder_point,safety_stock,
      average_daily_demand,review_period_days,preferred_supplier_product_id,enabled`,
   {replacements:{tenantId,...input,preferredSupplierProductId:input.preferredSupplierProductId??null,
    forecastMethod:input.forecastMethod??"sales_28d",seasonalFactor:input.seasonalFactor??1,
    maxOrderQuantity:input.maxOrderQuantity??null,avoidExpiringBatchesDays:input.avoidExpiringBatchesDays??30},
    type:QueryTypes.SELECT,transaction});
  if(!rows.length) throw Object.assign(new Error("WAREHOUSE_VARIANT_OR_SUPPLIER_PRODUCT_NOT_FOUND"),{statusCode:404});
  return rows[0];
 });
}
export async function listReplenishmentPolicies(tenantId:string,warehouseId?:string) {
 return withTenantTransaction(tenantId,transaction=>sequelize.query<any>(
  `SELECT p.id,p.warehouse_id,p.variant_id,p.minimum_stock,p.maximum_stock,p.reorder_point,p.safety_stock,
    p.average_daily_demand,p.review_period_days,p.preferred_supplier_product_id,p.enabled,p.forecast_method,
    p.seasonal_factor,p.max_order_quantity,p.avoid_expiring_batches_days
   FROM replenishment.policies p WHERE p.tenant_id=:tenantId
    AND (:warehouseId::uuid IS NULL OR p.warehouse_id=:warehouseId)
   ORDER BY p.warehouse_id,p.variant_id`,
  {replacements:{tenantId,warehouseId:warehouseId??null},type:QueryTypes.SELECT,transaction}));
}
export async function createReplenishmentRun(tenantId:string,input:{warehouseId:string;runNumber:string;source:"manual"|"scheduled";actorUserId:string;scheduleKey?:string}) {
 return withTenantTransaction(tenantId,async transaction=>{
  const wh=await sequelize.query<any>(
   `SELECT id FROM store.warehouses WHERE id=:warehouseId AND tenant_id=:tenantId AND status='active'`,
   {replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction});
  if(!wh.length) throw Object.assign(new Error("ACTIVE_WAREHOUSE_NOT_FOUND"),{statusCode:404});
  const policies=await sequelize.query<any>(
   `SELECT p.*,v.sku FROM replenishment.policies p
     JOIN catalogue.product_variants v ON v.id=p.variant_id AND v.tenant_id=p.tenant_id
    WHERE p.tenant_id=:tenantId AND p.warehouse_id=:warehouseId AND p.enabled=true
    ORDER BY p.variant_id`,
   {replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction});
  const header=await sequelize.query<any>(
   `INSERT INTO replenishment.runs(tenant_id,warehouse_id,run_number,source,created_by,schedule_key)
    VALUES(:tenantId,:warehouseId,:runNumber,:source,:actorUserId,:scheduleKey)
    ON CONFLICT(tenant_id,schedule_key) WHERE schedule_key IS NOT NULL DO NOTHING
    RETURNING id,run_number,status,warehouse_id,as_of_date`,
   {replacements:{tenantId,...input,scheduleKey:input.scheduleKey??null},type:QueryTypes.SELECT,transaction});
  let run=header[0];
  if(!run && input.scheduleKey){
   const existing=await sequelize.query<any>(`SELECT id,run_number,status,warehouse_id,as_of_date FROM replenishment.runs
    WHERE tenant_id=:tenantId AND schedule_key=:scheduleKey`,{replacements:{tenantId,scheduleKey:input.scheduleKey},type:QueryTypes.SELECT,transaction});
   if(!existing.length)throw Object.assign(new Error("SCHEDULED_REPLENISHMENT_RUN_IDEMPOTENCY_CONFLICT"),{statusCode:409});
   const lines=await sequelize.query<any>(`SELECT * FROM replenishment.run_lines WHERE tenant_id=:tenantId AND run_id=:runId ORDER BY suggested_quantity DESC`,
    {replacements:{tenantId,runId:existing[0].id},type:QueryTypes.SELECT,transaction});
   return {...existing[0],lines};
  }
  if(!run)throw Object.assign(new Error("REPLENISHMENT_RUN_CREATE_FAILED"),{statusCode:500});
  for(const p of policies){
   const stock=await sequelize.query<any>(
    `SELECT COALESCE(sum(on_hand-reserved-damaged-quarantined),0)::text AS available
      FROM inventory.stock_balances WHERE tenant_id=:tenantId AND warehouse_id=:warehouseId AND variant_id=:variantId`,
    {replacements:{tenantId,warehouseId:input.warehouseId,variantId:p.variant_id},type:QueryTypes.SELECT,transaction});
   const openPo=await sequelize.query<any>(
    `SELECT COALESCE(sum(GREATEST(0,l.ordered_quantity-l.received_quantity)),0)::text AS outstanding
      FROM procurement.purchase_order_lines l JOIN procurement.purchase_orders po
       ON po.id=l.purchase_order_id AND po.tenant_id=l.tenant_id
     WHERE l.tenant_id=:tenantId AND l.variant_id=:variantId AND po.warehouse_id=:warehouseId
       AND po.status IN ('approved','submitted','partially_received') AND l.status IN ('open','partial')`,
    {replacements:{tenantId,warehouseId:input.warehouseId,variantId:p.variant_id},type:QueryTypes.SELECT,transaction});
   const available=Number(stock[0]?.available??0), onOrder=Number(openPo[0]?.outstanding??0);
   const demand=await sequelize.query<any>(`SELECT COALESCE(sum(quantity),0)::numeric AS units,
     GREATEST(1,CURRENT_DATE-MIN(demand_date)+1)::numeric AS days
    FROM replenishment.demand_daily WHERE tenant_id=:tenantId AND warehouse_id=:warehouseId AND variant_id=:variantId
      AND demand_date>=CURRENT_DATE-CASE WHEN :forecastMethod='seasonal_90d' THEN 90 ELSE 28 END::integer`,
    {replacements:{tenantId,warehouseId:input.warehouseId,variantId:p.variant_id,forecastMethod:p.forecast_method??"sales_28d"},type:QueryTypes.SELECT,transaction});
   const observed=Number(demand[0]?.units??0),observedDays=Number(demand[0]?.days??0);
   const baseDaily=p.forecast_method==="manual"||observedDays<=0?Number(p.average_daily_demand):observed/observedDays;
   const daily=baseDaily*Number(p.seasonal_factor??1);
   const currencyRows=await sequelize.query<any>(`SELECT functional_currency_code FROM finance.tenant_settings WHERE tenant_id=:tenantId`,
    {replacements:{tenantId},type:QueryTypes.SELECT,transaction});
   const functionalCurrency=currencyRows[0]?.functional_currency_code??"INR";
   const supplierRows=await sequelize.query<any>(
    `SELECT sp.id AS supplier_product_id,sp.supplier_id,sp.pack_size::text,sp.minimum_order_quantity::text,
      sp.lead_time_days,sp.preferred,pr.unit_price::text,pr.minimum_quantity::text,pr.currency_code
     FROM procurement.supplier_products sp
     JOIN procurement.suppliers s ON s.id=sp.supplier_id AND s.tenant_id=sp.tenant_id AND s.status='active'
     LEFT JOIN procurement.supplier_prices pr ON pr.tenant_id=sp.tenant_id AND pr.supplier_product_id=sp.id
       AND pr.status='active' AND pr.currency_code=:functionalCurrency AND pr.effective_from<=CURRENT_DATE
       AND (pr.effective_to IS NULL OR pr.effective_to>=CURRENT_DATE)
     WHERE sp.tenant_id=:tenantId AND sp.variant_id=:variantId AND sp.status='active'
     ORDER BY sp.preferred DESC,sp.lead_time_days ASC,sp.id,pr.minimum_quantity ASC`,
    {replacements:{tenantId,variantId:p.variant_id,functionalCurrency},type:QueryTypes.SELECT,transaction});
   const candidates=new Map<string,any[]>();
   for(const row of supplierRows)candidates.set(row.supplier_product_id,[...(candidates.get(row.supplier_product_id)??[]),row]);
   const evaluated=[...candidates.values()].map(group=>{
    const supplier=group[0],lead=Number(supplier.lead_time_days??0),pack=Math.max(0.001,Number(supplier.pack_size??1)),
     moq=Math.max(0,Number(supplier.minimum_order_quantity??1));
    const trigger=Math.max(Number(p.minimum_stock),Number(p.reorder_point),Number(p.safety_stock)+daily*lead);
    const target=Math.max(Number(p.maximum_stock),trigger+daily*Number(p.review_period_days));
    const raw=Math.max(0,target-available-onOrder),suggested=raw>0?Math.ceil(Math.max(raw,moq)/pack)*pack:0;
    const purchaseUnits=suggested>0?Math.ceil(suggested/pack):0;
    const price=group.filter(x=>x.unit_price!==null && Number(x.minimum_quantity??1)<=purchaseUnits)
      .sort((a,b)=>Number(b.minimum_quantity??1)-Number(a.minimum_quantity??1)||Number(a.unit_price)-Number(b.unit_price))[0]??null;
    return {supplier,lead,pack,moq,trigger,target,raw,suggested,purchaseUnits,price,
      estimatedCost:price?Number(price.unit_price)*Math.max(purchaseUnits,Number(price.minimum_quantity??1)):Number.POSITIVE_INFINITY};
   });
   evaluated.sort((a,b)=>a.estimatedCost-b.estimatedCost||a.lead-b.lead||Number(Boolean(b.supplier.preferred))-Number(Boolean(a.supplier.preferred)));
   const chosen=evaluated[0]??null;
   const supplier=chosen?.supplier??null,lead=chosen?.lead??0,trigger=chosen?.trigger??Math.max(Number(p.minimum_stock),Number(p.reorder_point),Number(p.safety_stock)+daily*lead),
    target=chosen?.target??Math.max(Number(p.maximum_stock),trigger+daily*Number(p.review_period_days)),raw=chosen?.raw??Math.max(0,target-available-onOrder),
    suggested=chosen?.suggested??raw,price=chosen?.price??null;
   const status=suggested>0 && supplier && price?"suggested":"skipped";
   await sequelize.query(
    `INSERT INTO replenishment.run_lines(tenant_id,run_id,policy_id,variant_id,supplier_product_id,supplier_id,
      available_stock,on_order_quantity,average_daily_demand,reorder_trigger,target_stock,suggested_quantity,
      unit_price,currency_code,calculation,status)
     VALUES(:tenantId,:runId,:policyId,:variantId,:supplierProductId,:supplierId,:available,:onOrder,
      :daily,:trigger,:target,:suggested,:unitPrice,:currencyCode,CAST(:calculation AS jsonb),:status)`,
    {replacements:{tenantId,runId:run.id,policyId:p.id,variantId:p.variant_id,
      supplierProductId:supplier?.supplier_product_id??null,supplierId:supplier?.supplier_id??null,
      available,onOrder,daily,trigger,target,suggested,unitPrice:price?.unit_price??null,
      currencyCode:price?.currency_code??null,status,
      calculation:JSON.stringify({formula:"max(0,targetStock-availableStock-openPurchaseOrderQuantity)",leadTimeDays:lead,
       reviewPeriodDays:Number(p.review_period_days),forecastMethod:p.forecast_method??"manual",observedUnits:observed,
       observedDays,baseDailyDemand:baseDaily,seasonalFactor:Number(p.seasonal_factor??1),functionalCurrency,
       packSize:Number(supplier?.pack_size??1),minimumOrderQuantity:Number(supplier?.minimum_order_quantity??1),
       purchaseUnits:chosen?.purchaseUnits??0,priceTierMinimumQuantity:Number(price?.minimum_quantity??0),
       supplierAvailable:Boolean(supplier),supplierPriceAvailable:Boolean(price),
       skippedReason:!supplier?"NO_ACTIVE_SUPPLIER_MAPPING":(!price?"NO_ELIGIBLE_CURRENT_PRICE_TIER":null)})},transaction});
  }
  const lines=await sequelize.query<any>(
   `SELECT id,variant_id,supplier_id,supplier_product_id,available_stock::text,on_order_quantity::text,
     average_daily_demand::text,reorder_trigger::text,target_stock::text,suggested_quantity::text,
     unit_price::text,currency_code,status,calculation
    FROM replenishment.run_lines WHERE tenant_id=:tenantId AND run_id=:runId ORDER BY suggested_quantity DESC`,
   {replacements:{tenantId,runId:run.id},type:QueryTypes.SELECT,transaction});
  return {...run,lines};
 });
}
export async function getReplenishmentRun(tenantId:string,runId:string) {
 return withTenantTransaction(tenantId,async transaction=>{
  const runs=await sequelize.query<any>(
   `SELECT * FROM replenishment.runs WHERE id=:runId AND tenant_id=:tenantId`,
   {replacements:{tenantId,runId},type:QueryTypes.SELECT,transaction});
  if(!runs.length) throw Object.assign(new Error("REPLENISHMENT_RUN_NOT_FOUND"),{statusCode:404});
  const lines=await sequelize.query<any>(
   `SELECT * FROM replenishment.run_lines WHERE run_id=:runId AND tenant_id=:tenantId ORDER BY suggested_quantity DESC`,
   {replacements:{tenantId,runId},type:QueryTypes.SELECT,transaction});
  return {...runs[0],lines};
 });
}
export async function approveReplenishmentRun(tenantId:string,input:{runId:string;actorUserId:string}) {
 return withTenantTransaction(tenantId,async transaction=>{
  const rows=await sequelize.query<any>(
   `UPDATE replenishment.runs SET status='approved',approved_by=:actorUserId,approved_at=now(),updated_at=now()
    WHERE id=:runId AND tenant_id=:tenantId AND status='proposed'
    RETURNING id,status,approved_by,approved_at`,
   {replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction});
  if(!rows.length) throw Object.assign(new Error("RUN_NOT_APPROVABLE"),{statusCode:409});
  await sequelize.query(
   `UPDATE replenishment.run_lines SET status='approved' WHERE tenant_id=:tenantId AND run_id=:runId AND status='suggested'`,
   {replacements:{tenantId,...input},transaction});
  return rows[0];
 });
}
export async function convertReplenishmentRun(tenantId:string,input:{runId:string;actorUserId:string}) {
 return withTenantTransaction(tenantId,async transaction=>{
  const runs=await sequelize.query<any>(
   `SELECT * FROM replenishment.runs WHERE id=:runId AND tenant_id=:tenantId FOR UPDATE`,
   {replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction});
  const run=runs[0];
  if(!run || !["approved","partially_converted"].includes(run.status))
   throw Object.assign(new Error("RUN_NOT_CONVERTIBLE"),{statusCode:409});
  const lines=await sequelize.query<any>(
   `SELECT rl.*,sp.supplier_id,sp.variant_id,sp.id AS sp_id,sp.lead_time_days
     FROM replenishment.run_lines rl
     JOIN procurement.supplier_products sp ON sp.id=rl.supplier_product_id AND sp.tenant_id=rl.tenant_id
    WHERE rl.tenant_id=:tenantId AND rl.run_id=:runId AND rl.status='approved'
      AND rl.suggested_quantity>0 ORDER BY sp.supplier_id,rl.variant_id FOR UPDATE OF rl`,
   {replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction});
  if(!lines.length) throw Object.assign(new Error("NO_APPROVED_LINES_TO_CONVERT"),{statusCode:409});
  const groups=new Map<string,any[]>();
  for(const line of lines){const key=line.supplier_id;groups.set(key,[...(groups.get(key)??[]),line]);}
  const created=[];
  for(const [supplierId,group] of groups){
   const poNumber=`RP-${String(run.run_number).slice(0,36)}-${String(created.length+1).padStart(2,"0")}`;
   const header=await sequelize.query<any>(
    `INSERT INTO procurement.purchase_orders(tenant_id,supplier_id,warehouse_id,po_number,expected_delivery_date,
      currency_code,notes,created_by)
     VALUES(:tenantId,:supplierId,:warehouseId,:poNumber,CURRENT_DATE+:leadDays::integer,:currencyCode,:notes,:actorUserId)
     RETURNING id,po_number`,
    {replacements:{tenantId,supplierId,warehouseId:run.warehouse_id,poNumber,
      currencyCode:group[0].currency_code??"INR",leadDays:Math.max(...group.map(x=>Number(x.lead_time_days??0))),
      notes:`Generated from replenishment run ${run.run_number}`,
      actorUserId:input.actorUserId},type:QueryTypes.SELECT,transaction});
   const po=header[0]; let subtotal=0,taxTotal=0,total=0;
   for(const line of group){
    if(line.unit_price===null || line.unit_price===undefined) throw Object.assign(new Error("SUPPLIER_PRICE_REQUIRED_FOR_PO"),{statusCode:409});
    const q=Number(line.suggested_quantity), price=Number(line.unit_price);
    const taxContext=await resolvePurchaseTax(transaction,tenantId,{supplierId,warehouseId:run.warehouse_id,variantId:line.variant_id});
    const tax=taxContext.taxRate;
    const lineTotal=q*price*(1+tax/100); subtotal+=q*price; taxTotal+=q*price*tax/100; total+=lineTotal;
    const poLine=await sequelize.query<any>(
     `INSERT INTO procurement.purchase_order_lines(tenant_id,purchase_order_id,supplier_product_id,variant_id,
       ordered_quantity,unit_price,tax_rate,line_total,tax_code_id,tax_snapshot)
      VALUES(:tenantId,:poId,:supplierProductId,:variantId,:quantity,:price,:tax,:lineTotal,:taxCodeId,CAST(:taxSnapshot AS jsonb))
      RETURNING id`,
     {replacements:{tenantId,poId:po.id,supplierProductId:line.sp_id,variantId:line.variant_id,
       quantity:q,price,tax,lineTotal,taxCodeId:taxContext.taxCodeId,taxSnapshot:JSON.stringify(taxContext.snapshot)},type:QueryTypes.SELECT,transaction});
    await sequelize.query(
     `INSERT INTO replenishment.conversions(tenant_id,run_id,run_line_id,purchase_order_id,purchase_order_line_id,quantity)
      VALUES(:tenantId,:runId,:runLineId,:poId,:poLineId,:quantity)`,
     {replacements:{tenantId,runId:input.runId,runLineId:line.id,poId:po.id,poLineId:poLine[0].id,quantity:q},transaction});
    await sequelize.query(
     `UPDATE replenishment.run_lines SET ordered_quantity=:quantity,status='converted'
      WHERE id=:lineId AND tenant_id=:tenantId`,
     {replacements:{tenantId,lineId:line.id,quantity:q},transaction});
   }
   await sequelize.query(
    `UPDATE procurement.purchase_orders SET subtotal=:subtotal,tax_total=:taxTotal,total=:total,updated_at=now()
     WHERE id=:poId AND tenant_id=:tenantId`,
    {replacements:{tenantId,poId:po.id,subtotal,taxTotal,total},transaction});
   created.push({purchaseOrderId:po.id,poNumber:po.po_number,supplierId,lineCount:group.length,total});
  }
  const remaining=await sequelize.query<any>(
   `SELECT count(*)::int AS n FROM replenishment.run_lines
     WHERE tenant_id=:tenantId AND run_id=:runId AND status='approved'`,
   {replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction});
  const status=remaining[0].n?"partially_converted":"converted";
  await sequelize.query(`UPDATE replenishment.runs SET status=:status,updated_at=now() WHERE id=:runId AND tenant_id=:tenantId`,
   {replacements:{tenantId,...input,status},transaction});
  return {status,purchaseOrders:created};
 });
}
