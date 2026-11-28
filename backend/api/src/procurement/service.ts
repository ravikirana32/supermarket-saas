import { QueryTypes } from "sequelize";
import { sequelize } from "../db/index.js";
import { withTenantTransaction } from "../tenancy/context.js";
import { issueStock } from "../inventory/service.js";

export async function createSupplier(tenantId:string,input:any) {
 return withTenantTransaction(tenantId,async transaction=>{
  const rows=await sequelize.query<any>(
   `INSERT INTO procurement.suppliers(tenant_id,supplier_code,legal_name,display_name,gstin,tax_number,email,phone,
     website,payment_terms_days,currency_code,notes)
    VALUES(:tenantId,:supplierCode,:legalName,:displayName,:gstin,:taxNumber,:email,:phone,:website,
     :paymentTermsDays,:currencyCode,:notes)
    RETURNING id,supplier_code,legal_name,display_name,gstin,email,phone,status,payment_terms_days,currency_code`,
   {replacements:{tenantId,...input,displayName:input.displayName??null,gstin:input.gstin??null,taxNumber:input.taxNumber??null,
    email:input.email??null,phone:input.phone??null,website:input.website??null,notes:input.notes??null},
    type:QueryTypes.SELECT,transaction});
  return rows[0];
 });
}
export async function listSuppliers(tenantId:string) {
 return withTenantTransaction(tenantId,transaction=>sequelize.query<any>(
  `SELECT id,supplier_code,legal_name,display_name,gstin,email,phone,status,payment_terms_days,currency_code
    FROM procurement.suppliers WHERE tenant_id=:tenantId ORDER BY legal_name`,
  {replacements:{tenantId},type:QueryTypes.SELECT,transaction}));
}
export async function upsertSupplierProduct(tenantId:string,input:any) {
 return withTenantTransaction(tenantId,async transaction=>{
  const rows=await sequelize.query<any>(
   `INSERT INTO procurement.supplier_products(tenant_id,supplier_id,variant_id,supplier_sku,supplier_product_name,
      purchase_uom,pack_size,lead_time_days,minimum_order_quantity,preferred)
    SELECT :tenantId,s.id,v.id,:supplierSku,:supplierProductName,:purchaseUom,:packSize,:leadTimeDays,:minimumOrderQuantity,:preferred
     FROM procurement.suppliers s JOIN catalogue.product_variants v ON v.id=:variantId AND v.tenant_id=s.tenant_id
     WHERE s.id=:supplierId AND s.tenant_id=:tenantId AND s.status='active'
    ON CONFLICT(tenant_id,supplier_id,variant_id) DO UPDATE SET supplier_sku=EXCLUDED.supplier_sku,
      supplier_product_name=EXCLUDED.supplier_product_name,purchase_uom=EXCLUDED.purchase_uom,
      pack_size=EXCLUDED.pack_size,lead_time_days=EXCLUDED.lead_time_days,
      minimum_order_quantity=EXCLUDED.minimum_order_quantity,preferred=EXCLUDED.preferred,updated_at=now()
    RETURNING id,supplier_id,variant_id,supplier_sku,purchase_uom,pack_size,lead_time_days,minimum_order_quantity,preferred`,
   {replacements:{tenantId,...input,supplierSku:input.supplierSku??null,supplierProductName:input.supplierProductName??null,
    purchaseUom:input.purchaseUom??"unit",packSize:input.packSize??1,leadTimeDays:input.leadTimeDays??0,
    minimumOrderQuantity:input.minimumOrderQuantity??1,preferred:input.preferred??false},type:QueryTypes.SELECT,transaction});
  if(!rows.length) throw Object.assign(new Error("SUPPLIER_OR_VARIANT_NOT_FOUND"),{statusCode:404});
  return rows[0];
 });
}
export async function addSupplierPrice(tenantId:string,input:any) {
 return withTenantTransaction(tenantId,async transaction=>{
  const policy=await sequelize.query<any>(`SELECT require_approval FROM procurement.supplier_price_policies WHERE tenant_id=:tenantId`,
   {replacements:{tenantId},type:QueryTypes.SELECT,transaction});
  const status=policy[0]?.require_approval?"pending_approval":"active";
  const rows=await sequelize.query<any>(
   `INSERT INTO procurement.supplier_prices(tenant_id,supplier_product_id,currency_code,unit_price,minimum_quantity,effective_from,effective_to,status,approved_by,approved_at)
    SELECT :tenantId,sp.id,:currencyCode,:unitPrice,:minimumQuantity,COALESCE(:effectiveFrom::date,CURRENT_DATE),:effectiveTo,:status,
      CASE WHEN :status='active' THEN :actorUserId::uuid ELSE NULL END,CASE WHEN :status='active' THEN now() ELSE NULL END
     FROM procurement.supplier_products sp WHERE sp.id=:supplierProductId AND sp.tenant_id=:tenantId AND sp.status='active'
    RETURNING id,supplier_product_id,currency_code,unit_price,minimum_quantity,effective_from,effective_to,status,approved_by,approved_at`,
   {replacements:{tenantId,...input,status,actorUserId:input.actorUserId??null,currencyCode:input.currencyCode??"INR",minimumQuantity:input.minimumQuantity??1,
    effectiveFrom:input.effectiveFrom??null,effectiveTo:input.effectiveTo??null},type:QueryTypes.SELECT,transaction});
  if(!rows.length) throw Object.assign(new Error("SUPPLIER_PRODUCT_NOT_FOUND"),{statusCode:404});
  return rows[0];
 });
}
export async function createPurchaseOrder(tenantId:string,input:any) {
 return withTenantTransaction(tenantId,async transaction=>{
  const rows=await sequelize.query<any>(
   `INSERT INTO procurement.purchase_orders(tenant_id,supplier_id,warehouse_id,po_number,expected_delivery_date,currency_code,notes,created_by)
    SELECT :tenantId,s.id,w.id,:poNumber,:expectedDeliveryDate,COALESCE(:currencyCode,s.currency_code),:notes,:actorUserId
     FROM procurement.suppliers s JOIN store.warehouses w ON w.id=:warehouseId AND w.tenant_id=s.tenant_id
     WHERE s.id=:supplierId AND s.tenant_id=:tenantId AND s.status='active' AND w.status='active'
    RETURNING id,po_number,status,supplier_id,warehouse_id,order_date,expected_delivery_date`,
   {replacements:{tenantId,...input,expectedDeliveryDate:input.expectedDeliveryDate??null,
    currencyCode:input.currencyCode??null,notes:input.notes??null},type:QueryTypes.SELECT,transaction});
  if(!rows.length) throw Object.assign(new Error("SUPPLIER_OR_WAREHOUSE_NOT_FOUND"),{statusCode:404});
  return rows[0];
 });
}
export async function resolvePurchaseTax(transaction:any,tenantId:string,input:any) {
 const rows=await sequelize.query<any>(
  `SELECT p.tax_code,tc.id AS tax_code_id,sa.state_code AS supplier_state,dest.state_code AS destination_state,
    tr.cgst_bps,tr.sgst_bps,tr.igst_bps,tr.cess_bps,tr.effective_from,tr.effective_to
   FROM catalogue.product_variants v JOIN catalogue.products p ON p.id=v.product_id AND p.tenant_id=v.tenant_id
   JOIN procurement.suppliers s ON s.id=:supplierId AND s.tenant_id=v.tenant_id
   JOIN store.warehouses w ON w.id=:warehouseId AND w.tenant_id=v.tenant_id
   JOIN store.stores st ON st.id=w.store_id AND st.tenant_id=w.tenant_id
   LEFT JOIN LATERAL(SELECT state_code FROM store.store_addresses a WHERE a.store_id=st.id AND a.tenant_id=st.tenant_id
     ORDER BY (a.address_type='registered') DESC,a.created_at LIMIT 1) dest ON true
   LEFT JOIN LATERAL(SELECT state_code FROM procurement.supplier_addresses a WHERE a.supplier_id=s.id AND a.tenant_id=s.tenant_id
     AND a.address_type='registered' ORDER BY a.is_primary DESC,a.created_at LIMIT 1) sa ON true
   LEFT JOIN pricing.tax_codes tc ON tc.tenant_id=p.tenant_id AND tc.code=p.tax_code AND tc.is_active=true
   LEFT JOIN LATERAL(SELECT * FROM pricing.tax_rates r WHERE r.tenant_id=tc.tenant_id AND r.tax_code_id=tc.id
     AND r.state_code=dest.state_code AND r.effective_from<=CURRENT_DATE
     AND (r.effective_to IS NULL OR r.effective_to>=CURRENT_DATE) ORDER BY r.effective_from DESC LIMIT 1) tr ON true
   WHERE v.id=:variantId AND v.tenant_id=:tenantId`,
  {replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction});
 if(!rows.length) throw Object.assign(new Error("PO_TAX_CONTEXT_NOT_FOUND"),{statusCode:409});
 const r=rows[0]; if(!r.tax_code) return {taxRate:0,taxCodeId:null,snapshot:{taxTreatment:"not_configured",callerRateIgnored:true}};
 if(!r.supplier_state || !r.destination_state) throw Object.assign(new Error("SUPPLIER_AND_DESTINATION_STATE_REQUIRED_FOR_PO_TAX"),{statusCode:409});
 if(!r.tax_code_id || !r.cgst_bps&&!r.sgst_bps&&!r.igst_bps&&!r.cess_bps)
  throw Object.assign(new Error("ACTIVE_PURCHASE_TAX_RATE_REQUIRED"),{statusCode:409});
 const same=String(r.supplier_state??"").toUpperCase()===String(r.destination_state??"").toUpperCase();
 const components=same?{cgstBps:Number(r.cgst_bps),sgstBps:Number(r.sgst_bps),igstBps:0,cessBps:Number(r.cess_bps)}:
  {cgstBps:0,sgstBps:0,igstBps:Number(r.igst_bps),cessBps:Number(r.cess_bps)};
 const totalBps=components.cgstBps+components.sgstBps+components.igstBps+components.cessBps;
 return {taxRate:totalBps/100,taxCodeId:r.tax_code_id,snapshot:{taxCode:r.tax_code,supplierState:r.supplier_state,
  destinationState:r.destination_state,supplyType:same?"intra_state":"inter_state",...components,effectiveFrom:r.effective_from,effectiveTo:r.effective_to,source:"server_tax_engine"}};
}

export async function addPurchaseOrderLine(tenantId:string,input:any) {
 return withTenantTransaction(tenantId,async transaction=>{
  const poRows=await sequelize.query<any>(`SELECT po.supplier_id,po.warehouse_id,sp.variant_id FROM procurement.purchase_orders po
   JOIN procurement.supplier_products sp ON sp.id=:supplierProductId AND sp.tenant_id=po.tenant_id AND sp.supplier_id=po.supplier_id AND sp.status='active'
   WHERE po.id=:purchaseOrderId AND po.tenant_id=:tenantId AND po.status='draft'`,
   {replacements:{tenantId,purchaseOrderId:input.purchaseOrderId,supplierProductId:input.supplierProductId},type:QueryTypes.SELECT,transaction});
  if(!poRows.length) throw Object.assign(new Error("PO_OR_SUPPLIER_PRODUCT_INVALID"),{statusCode:409});
  const tax=await resolvePurchaseTax(transaction,tenantId,{supplierId:poRows[0].supplier_id,warehouseId:poRows[0].warehouse_id,variantId:poRows[0].variant_id});
  const rows=await sequelize.query<any>(
   `INSERT INTO procurement.purchase_order_lines(tenant_id,purchase_order_id,supplier_product_id,variant_id,
      ordered_quantity,unit_price,tax_rate,line_total,tax_code_id,tax_snapshot)
    SELECT :tenantId,po.id,sp.id,sp.variant_id,:orderedQuantity,:unitPrice,:taxRate,
      (:orderedQuantity::numeric*:unitPrice::numeric)*(1+:taxRate::numeric/100),:taxCodeId,CAST(:taxSnapshot AS jsonb)
     FROM procurement.purchase_orders po
     JOIN procurement.supplier_products sp ON sp.id=:supplierProductId AND sp.tenant_id=po.tenant_id
       AND sp.supplier_id=po.supplier_id AND sp.status='active'
     WHERE po.id=:purchaseOrderId AND po.tenant_id=:tenantId AND po.status='draft'
    RETURNING id,purchase_order_id,supplier_product_id,variant_id,ordered_quantity,received_quantity,unit_price,tax_rate,line_total`,
   {replacements:{tenantId,...input,taxRate:tax.taxRate,taxCodeId:tax.taxCodeId,taxSnapshot:JSON.stringify(tax.snapshot)},type:QueryTypes.SELECT,transaction});
  if(!rows.length) throw Object.assign(new Error("PO_OR_SUPPLIER_PRODUCT_INVALID"),{statusCode:409});
  await sequelize.query(
   `UPDATE procurement.purchase_orders SET subtotal=subtotal+:base,total=total+:total,
      tax_total=tax_total+:tax,updated_at=now() WHERE id=:purchaseOrderId AND tenant_id=:tenantId`,
   {replacements:{tenantId,purchaseOrderId:input.purchaseOrderId,
    base:Number(input.orderedQuantity)*Number(input.unitPrice),
    tax:Number(input.orderedQuantity)*Number(input.unitPrice)*tax.taxRate/100,
    total:Number(input.orderedQuantity)*Number(input.unitPrice)*(1+tax.taxRate/100)},transaction});
  return rows[0];
 });
}
export async function transitionPurchaseOrder(tenantId:string,input:{purchaseOrderId:string;action:"submit"|"approve"|"reject"|"cancel";actorUserId:string;comments?:string}) {
 return withTenantTransaction(tenantId,async transaction=>{
  const rows=await sequelize.query<any>(
   `SELECT * FROM procurement.purchase_orders WHERE id=:purchaseOrderId AND tenant_id=:tenantId FOR UPDATE`,
   {replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction});
  const po=rows[0]; if(!po) throw Object.assign(new Error("PURCHASE_ORDER_NOT_FOUND"),{statusCode:404});
  if(input.action==="submit"){
   if(po.status!=="draft") throw Object.assign(new Error("PO_STATE_INVALID"),{statusCode:409});
   const lines=await sequelize.query<any>(`SELECT count(*)::int AS n FROM procurement.purchase_order_lines WHERE tenant_id=:tenantId AND purchase_order_id=:purchaseOrderId`,
    {replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction});
   if(!lines[0].n) throw Object.assign(new Error("PO_REQUIRES_LINES"),{statusCode:409});
   const policies=await sequelize.query<any>(`SELECT approval_threshold FROM procurement.approval_policies WHERE tenant_id=:tenantId`,
    {replacements:{tenantId},type:QueryTypes.SELECT,transaction});
   const threshold=Number(policies[0]?.approval_threshold??0);
   if(Number(po.total)<threshold){
    await sequelize.query(`INSERT INTO procurement.purchase_order_approvals(tenant_id,purchase_order_id,decision,comments,decided_by,approval_level,revision_no)
     VALUES(:tenantId,:purchaseOrderId,'approved','Automatically approved below configured threshold',NULL,1,:revisionNo)
     ON CONFLICT(tenant_id,purchase_order_id,revision_no,approval_level) WHERE decision='approved' DO NOTHING`,
     {replacements:{tenantId,purchaseOrderId:input.purchaseOrderId,revisionNo:po.revision_no??1},transaction});
    await sequelize.query(`UPDATE procurement.purchase_orders SET status='approved',approved_by=NULL,approved_at=now(),updated_at=now()
     WHERE id=:purchaseOrderId AND tenant_id=:tenantId`,{replacements:{tenantId,...input},transaction});
    return {status:"approved",automatic:true};
   }
   await sequelize.query(`UPDATE procurement.purchase_orders SET status='pending_approval',updated_at=now() WHERE id=:purchaseOrderId AND tenant_id=:tenantId`,
    {replacements:{tenantId,...input},transaction});
   return {status:"pending_approval",requiredApproval:true};
  }
  if(input.action==="approve"||input.action==="reject"){
   if(po.status!=="pending_approval") throw Object.assign(new Error("PO_NOT_PENDING_APPROVAL"),{statusCode:409});
   const decision=input.action==="approve"?"approved":"rejected";
   await sequelize.query(`INSERT INTO procurement.purchase_order_approvals(tenant_id,purchase_order_id,decision,comments,decided_by)
    VALUES(:tenantId,:purchaseOrderId,:decision,:comments,:actorUserId)`,
    {replacements:{tenantId,...input,decision,comments:input.comments??null},transaction});
   await sequelize.query(`UPDATE procurement.purchase_orders SET status=:status,approved_by=:actorUserId,
     approved_at=now(),updated_at=now() WHERE id=:purchaseOrderId AND tenant_id=:tenantId`,
    {replacements:{tenantId,...input,status:decision==="approved"?"approved":"draft"},transaction});
   return {status:decision};
  }
  if(!["draft","approved","pending_approval"].includes(po.status)) throw Object.assign(new Error("PO_CANNOT_CANCEL"),{statusCode:409});
  await sequelize.query(`UPDATE procurement.purchase_orders SET status='cancelled',updated_at=now() WHERE id=:purchaseOrderId AND tenant_id=:tenantId`,
   {replacements:{tenantId,...input},transaction});
  return {status:"cancelled"};
 });
}
export async function markPurchaseOrderSubmitted(tenantId:string,purchaseOrderId:string) {
 return withTenantTransaction(tenantId,async transaction=>{
  const rows=await sequelize.query<any>(
   `UPDATE procurement.purchase_orders SET status='submitted',submitted_at=now(),updated_at=now()
    WHERE id=:purchaseOrderId AND tenant_id=:tenantId AND status='approved'
    RETURNING id,po_number,status,submitted_at`,
   {replacements:{tenantId,purchaseOrderId},type:QueryTypes.SELECT,transaction});
  if(!rows.length) throw Object.assign(new Error("PO_NOT_APPROVED"),{statusCode:409});
  return rows[0];
 });
}
export async function supplierPerformance(tenantId:string) {
 return withTenantTransaction(tenantId,transaction=>sequelize.query<any>(
  `SELECT s.id,s.supplier_code,s.legal_name,count(DISTINCT po.id)::int AS purchase_orders,
    COALESCE(sum(pol.ordered_quantity),0)::text AS ordered_units,
    COALESCE(sum(pol.received_quantity),0)::text AS received_units,
    CASE WHEN COALESCE(sum(pol.ordered_quantity),0)=0 THEN 0
      ELSE round(100*sum(pol.received_quantity)/sum(pol.ordered_quantity),2) END AS fill_rate_percent
   FROM procurement.suppliers s LEFT JOIN procurement.purchase_orders po ON po.supplier_id=s.id AND po.tenant_id=s.tenant_id
   LEFT JOIN procurement.purchase_order_lines pol ON pol.purchase_order_id=po.id AND pol.tenant_id=po.tenant_id
   WHERE s.tenant_id=:tenantId GROUP BY s.id ORDER BY s.legal_name`,
  {replacements:{tenantId},type:QueryTypes.SELECT,transaction}));
}


export async function addSupplierAddress(tenantId:string,input:any) {
 return withTenantTransaction(tenantId,async transaction=>{
  const rows=await sequelize.query<any>(
   `INSERT INTO procurement.supplier_addresses(tenant_id,supplier_id,address_type,line1,line2,city,state_code,postal_code,country_code,is_primary)
    SELECT :tenantId,s.id,:addressType,:line1,:line2,:city,:stateCode,:postalCode,:countryCode,:isPrimary
     FROM procurement.suppliers s WHERE s.id=:supplierId AND s.tenant_id=:tenantId
    RETURNING id,supplier_id,address_type,line1,line2,city,state_code,postal_code,country_code,is_primary`,
   {replacements:{tenantId,...input,line2:input.line2??null,stateCode:input.stateCode??null,
    postalCode:input.postalCode??null,countryCode:input.countryCode??"IN",isPrimary:input.isPrimary??false},
    type:QueryTypes.SELECT,transaction});
  if(!rows.length) throw Object.assign(new Error("SUPPLIER_NOT_FOUND"),{statusCode:404});
  return rows[0];
 });
}
export async function addSupplierContact(tenantId:string,input:any) {
 return withTenantTransaction(tenantId,async transaction=>{
  const rows=await sequelize.query<any>(
   `INSERT INTO procurement.supplier_contacts(tenant_id,supplier_id,full_name,role_title,email,phone,is_primary)
    SELECT :tenantId,s.id,:fullName,:roleTitle,:email,:phone,:isPrimary
     FROM procurement.suppliers s WHERE s.id=:supplierId AND s.tenant_id=:tenantId
    RETURNING id,supplier_id,full_name,role_title,email,phone,is_primary`,
   {replacements:{tenantId,...input,roleTitle:input.roleTitle??null,email:input.email??null,
    phone:input.phone??null,isPrimary:input.isPrimary??false},type:QueryTypes.SELECT,transaction});
  if(!rows.length) throw Object.assign(new Error("SUPPLIER_NOT_FOUND"),{statusCode:404});
  return rows[0];
 });
}
export async function createSupplierReturn(tenantId:string,input:any) {
 return withTenantTransaction(tenantId,async transaction=>{
  const rows=await sequelize.query<any>(
   `INSERT INTO procurement.supplier_returns(tenant_id,supplier_id,warehouse_id,location_id,return_number,reason,created_by)
    SELECT :tenantId,s.id,w.id,l.id,:returnNumber,:reason,:actorUserId
     FROM procurement.suppliers s JOIN store.warehouses w ON w.id=:warehouseId AND w.tenant_id=s.tenant_id
     JOIN inventory.stock_locations l ON l.id=:locationId AND l.tenant_id=s.tenant_id AND l.warehouse_id=w.id AND l.status='active'
     WHERE s.id=:supplierId AND s.tenant_id=:tenantId AND s.status='active'
    RETURNING id,return_number,status,supplier_id,warehouse_id,location_id`,
   {replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction});
  if(!rows.length) throw Object.assign(new Error("SUPPLIER_OR_WAREHOUSE_NOT_FOUND"),{statusCode:404});
  return rows[0];
 });
}
export async function addSupplierReturnLine(tenantId:string,input:any) {
 return withTenantTransaction(tenantId,async transaction=>{
  const rows=await sequelize.query<any>(
   `INSERT INTO procurement.supplier_return_lines(tenant_id,return_id,variant_id,batch_id,quantity,reason)
    SELECT :tenantId,r.id,v.id,:batchId,:quantity,:reason
     FROM procurement.supplier_returns r JOIN catalogue.product_variants v
      ON v.id=:variantId AND v.tenant_id=r.tenant_id
     WHERE r.id=:returnId AND r.tenant_id=:tenantId AND r.status='draft'
       AND (:batchId::uuid IS NULL OR EXISTS(SELECT 1 FROM inventory.batches b
         WHERE b.id=:batchId AND b.tenant_id=:tenantId AND b.variant_id=v.id))
    RETURNING id,variant_id,batch_id,quantity,reason`,
   {replacements:{tenantId,...input,batchId:input.batchId??null,reason:input.reason??null},
    type:QueryTypes.SELECT,transaction});
  if(!rows.length) throw Object.assign(new Error("RETURN_OR_VARIANT_INVALID"),{statusCode:409});
  return rows[0];
 });
}
export async function dispatchSupplierReturn(tenantId:string,input:{returnId:string;actorUserId:string}) {
 const context=await withTenantTransaction(tenantId,async transaction=>{
  const rows=await sequelize.query<any>(
   `SELECT r.*,s.supplier_code FROM procurement.supplier_returns r
     JOIN procurement.suppliers s ON s.id=r.supplier_id AND s.tenant_id=r.tenant_id
    WHERE r.id=:returnId AND r.tenant_id=:tenantId AND r.status IN ('draft','approved') FOR UPDATE`,
   {replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction});
  if(!rows.length) throw Object.assign(new Error("RETURN_NOT_DISPATCHABLE"),{statusCode:409});
  const lines=await sequelize.query<any>(
   `SELECT id,variant_id,batch_id,quantity::text FROM procurement.supplier_return_lines
     WHERE return_id=:returnId AND tenant_id=:tenantId`,
   {replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction});
  if(!lines.length) throw Object.assign(new Error("RETURN_REQUIRES_LINES"),{statusCode:409});
  return {header:rows[0],lines};
 });
 for(const line of context.lines){
  await issueStock(tenantId,{warehouseId:context.header.warehouse_id,locationId:context.header.location_id,
   variantId:line.variant_id,batchId:line.batch_id,quantity:line.quantity,
   idempotencyKey:`supplier-return:${input.returnId}:${line.id}`,actorUserId:input.actorUserId,
   referenceType:"supplier_return",referenceId:input.returnId,notes:"Supplier return dispatch"});
 }
 return withTenantTransaction(tenantId,async transaction=>{
  const rows=await sequelize.query<any>(
   `UPDATE procurement.supplier_returns SET status='dispatched',dispatched_at=now()
    WHERE id=:returnId AND tenant_id=:tenantId AND status IN ('draft','approved')
    RETURNING id,return_number,status,dispatched_at`,
   {replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction});
  if(!rows.length) throw Object.assign(new Error("RETURN_STATE_CHANGED"),{statusCode:409});
  return rows[0];
 });
}
