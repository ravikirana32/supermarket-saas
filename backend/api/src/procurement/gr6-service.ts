import { QueryTypes } from "sequelize";
import { createHash } from "node:crypto";
import { sequelize } from "../db/index.js";
import { withTenantTransaction } from "../tenancy/context.js";
import { resolvePurchaseTax } from "./service.js";

export async function compareSupplierQuotes(tenantId:string,input:{variantId:string;quantity:string;currencyCode?:string}) {
 return withTenantTransaction(tenantId,transaction=>sequelize.query<any>(
  `SELECT sp.id AS supplier_product_id,sp.supplier_id,s.supplier_code,s.legal_name,
    sp.supplier_sku,sp.lead_time_days,sp.pack_size::text,sp.minimum_order_quantity::text,
    p.unit_price::text,p.minimum_quantity::text,p.currency_code,
    (p.unit_price * GREATEST(CEIL(:quantity::numeric/NULLIF(sp.pack_size,0)),p.minimum_quantity))::text AS extended_cost,
    sp.preferred
   FROM procurement.supplier_products sp JOIN procurement.suppliers s
    ON s.id=sp.supplier_id AND s.tenant_id=sp.tenant_id AND s.status='active'
   JOIN LATERAL(SELECT x.unit_price,x.minimum_quantity,x.currency_code FROM procurement.supplier_prices x
    WHERE x.tenant_id=sp.tenant_id AND x.supplier_product_id=sp.id AND x.status='active'
      AND x.currency_code=:currencyCode AND x.minimum_quantity<=CEIL(:quantity::numeric/NULLIF(sp.pack_size,0))
      AND x.effective_from<=CURRENT_DATE AND (x.effective_to IS NULL OR x.effective_to>=CURRENT_DATE)
    ORDER BY x.minimum_quantity DESC,x.unit_price ASC LIMIT 1) p ON true
   WHERE sp.tenant_id=:tenantId AND sp.variant_id=:variantId AND sp.status='active'
   ORDER BY (p.unit_price * GREATEST(CEIL(:quantity::numeric/NULLIF(sp.pack_size,0)),p.minimum_quantity)) ASC,
    sp.lead_time_days ASC,sp.preferred DESC,s.legal_name`,
  {replacements:{tenantId,...input,currencyCode:input.currencyCode??"INR"},type:QueryTypes.SELECT,transaction}));
}

export async function listPendingSupplierPrices(tenantId:string) {
 return withTenantTransaction(tenantId,transaction=>sequelize.query<any>(`SELECT p.id,p.supplier_product_id,sp.supplier_id,s.legal_name,sp.variant_id,
  p.currency_code,p.unit_price::text,p.minimum_quantity::text,p.effective_from,p.effective_to,p.created_at
  FROM procurement.supplier_prices p JOIN procurement.supplier_products sp ON sp.id=p.supplier_product_id AND sp.tenant_id=p.tenant_id
  JOIN procurement.suppliers s ON s.id=sp.supplier_id AND s.tenant_id=sp.tenant_id
  WHERE p.tenant_id=:tenantId AND p.status='pending_approval' ORDER BY p.created_at`,
  {replacements:{tenantId},type:QueryTypes.SELECT,transaction}));
}
export async function setSupplierPriceApprovalPolicy(tenantId:string,input:{requireApproval:boolean;actorUserId:string}) {
 return withTenantTransaction(tenantId,async transaction=>{
  const rows=await sequelize.query<any>(`INSERT INTO procurement.supplier_price_policies(tenant_id,require_approval,updated_by)
   VALUES(:tenantId,:requireApproval,:actorUserId) ON CONFLICT(tenant_id) DO UPDATE SET require_approval=EXCLUDED.require_approval,
    updated_by=EXCLUDED.updated_by,updated_at=now() RETURNING require_approval,updated_at`,
   {replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction});return rows[0];
 });
}
export async function approveSupplierPrice(tenantId:string,input:{priceId:string;actorUserId:string}) {
 return withTenantTransaction(tenantId,async transaction=>{
  const rows=await sequelize.query<any>(`UPDATE procurement.supplier_prices SET status='active',approved_by=:actorUserId,approved_at=now()
   WHERE id=:priceId AND tenant_id=:tenantId AND status='pending_approval'
   RETURNING id,supplier_product_id,unit_price::text,currency_code,minimum_quantity::text,effective_from,effective_to,status,approved_by,approved_at`,
   {replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction});
  if(!rows.length)throw Object.assign(new Error("PENDING_SUPPLIER_PRICE_NOT_FOUND"),{statusCode:404});return rows[0];
 });
}

export async function setPurchaseApprovalPolicy(tenantId:string,input:{approvalThreshold:string;approvalLevels:number;preventSelfApproval:boolean;actorUserId:string}) {
 return withTenantTransaction(tenantId,async transaction=>{
  const rows=await sequelize.query<any>(
   `INSERT INTO procurement.approval_policies(tenant_id,approval_threshold,approval_levels,prevent_self_approval,updated_by)
    VALUES(:tenantId,:approvalThreshold,:approvalLevels,:preventSelfApproval,:actorUserId)
    ON CONFLICT(tenant_id) DO UPDATE SET approval_threshold=EXCLUDED.approval_threshold,
     approval_levels=EXCLUDED.approval_levels,prevent_self_approval=EXCLUDED.prevent_self_approval,
     updated_by=EXCLUDED.updated_by,updated_at=now()
    RETURNING approval_threshold::text,approval_levels,prevent_self_approval,updated_at`,
   {replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction});
  return rows[0];
 });
}

export async function approvePurchaseOrderStep(tenantId:string,input:{purchaseOrderId:string;actorUserId:string;comments?:string}) {
 return withTenantTransaction(tenantId,async transaction=>{
  const rows=await sequelize.query<any>(`SELECT * FROM procurement.purchase_orders WHERE id=:purchaseOrderId AND tenant_id=:tenantId FOR UPDATE`,
   {replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction});
  const po=rows[0]; if(!po) throw Object.assign(new Error("PURCHASE_ORDER_NOT_FOUND"),{statusCode:404});
  if(po.status!=="pending_approval") throw Object.assign(new Error("PO_NOT_PENDING_APPROVAL"),{statusCode:409});
  const policies=await sequelize.query<any>(`SELECT * FROM procurement.approval_policies WHERE tenant_id=:tenantId`,
   {replacements:{tenantId},type:QueryTypes.SELECT,transaction});
  const policy=policies[0]??{approval_threshold:"0",approval_levels:1,prevent_self_approval:true};
  if(Number(po.total)<Number(policy.approval_threshold)) {
   await sequelize.query(`INSERT INTO procurement.purchase_order_approvals(tenant_id,purchase_order_id,decision,comments,decided_by,approval_level,revision_no)
    VALUES(:tenantId,:purchaseOrderId,'approved','Automatically approved below configured threshold',NULL,1,:revisionNo)
    ON CONFLICT(tenant_id,purchase_order_id,revision_no,approval_level) WHERE decision='approved' DO NOTHING`,
    {replacements:{tenantId,purchaseOrderId:input.purchaseOrderId,revisionNo:po.revision_no??1},transaction});
   await sequelize.query(`UPDATE procurement.purchase_orders SET status='approved',approved_by=NULL,approved_at=now(),updated_at=now() WHERE id=:purchaseOrderId AND tenant_id=:tenantId`,
    {replacements:{tenantId,...input},transaction});
   return {status:"approved",automatic:true,approvalLevel:0,requiredLevels:0};
  }
  if(policy.prevent_self_approval && po.created_by===input.actorUserId)
   throw Object.assign(new Error("PO_CREATOR_CANNOT_APPROVE"),{statusCode:403});
  const prior=await sequelize.query<any>(`SELECT COALESCE(max(approval_level),0)::int AS level FROM procurement.purchase_order_approvals
   WHERE tenant_id=:tenantId AND purchase_order_id=:purchaseOrderId AND revision_no=:revisionNo AND decision='approved'`,
   {replacements:{tenantId,purchaseOrderId:input.purchaseOrderId,revisionNo:po.revision_no??1},type:QueryTypes.SELECT,transaction});
  const level=Number(prior[0].level)+1;
  const sameActor=await sequelize.query<any>(`SELECT 1 FROM procurement.purchase_order_approvals WHERE tenant_id=:tenantId
   AND purchase_order_id=:purchaseOrderId AND revision_no=:revisionNo AND decided_by=:actorUserId AND decision='approved' LIMIT 1`,
   {replacements:{tenantId,purchaseOrderId:input.purchaseOrderId,revisionNo:po.revision_no??1,actorUserId:input.actorUserId},type:QueryTypes.SELECT,transaction});
  if(sameActor.length)throw Object.assign(new Error("PO_APPROVAL_REQUIRES_DISTINCT_APPROVERS"),{statusCode:403});
  if(level>Number(policy.approval_levels)) throw Object.assign(new Error("PO_APPROVAL_ALREADY_COMPLETE"),{statusCode:409});
  await sequelize.query(`INSERT INTO procurement.purchase_order_approvals(tenant_id,purchase_order_id,decision,comments,decided_by,approval_level,revision_no)
    VALUES(:tenantId,:purchaseOrderId,'approved',:comments,:actorUserId,:level,:revisionNo)`,
   {replacements:{tenantId,...input,comments:input.comments??null,level,revisionNo:po.revision_no??1},transaction});
  const approved=level>=Number(policy.approval_levels);
  if(approved) await sequelize.query(`UPDATE procurement.purchase_orders SET status='approved',approved_by=:actorUserId,approved_at=now(),updated_at=now()
   WHERE id=:purchaseOrderId AND tenant_id=:tenantId`,{replacements:{tenantId,...input},transaction});
  return {status:approved?"approved":"pending_approval",approvalLevel:level,requiredLevels:Number(policy.approval_levels)};
 });
}

export async function rejectPurchaseOrderStep(tenantId:string,input:{purchaseOrderId:string;actorUserId:string;comments?:string}) {
 return withTenantTransaction(tenantId,async transaction=>{
  const rows=await sequelize.query<any>(`SELECT * FROM procurement.purchase_orders WHERE id=:purchaseOrderId AND tenant_id=:tenantId AND status='pending_approval' FOR UPDATE`,
   {replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction});
  const po=rows[0];if(!po)throw Object.assign(new Error("PO_NOT_PENDING_APPROVAL"),{statusCode:409});
  const prior=await sequelize.query<any>(`SELECT COALESCE(max(approval_level),0)::int AS level FROM procurement.purchase_order_approvals
   WHERE tenant_id=:tenantId AND purchase_order_id=:purchaseOrderId AND revision_no=:revisionNo`,
   {replacements:{tenantId,purchaseOrderId:input.purchaseOrderId,revisionNo:po.revision_no??1},type:QueryTypes.SELECT,transaction});
  const level=Math.min(5,Number(prior[0].level)+1);
  await sequelize.query(`INSERT INTO procurement.purchase_order_approvals(tenant_id,purchase_order_id,decision,comments,decided_by,approval_level,revision_no)
   VALUES(:tenantId,:purchaseOrderId,'rejected',:comments,:actorUserId,:level,:revisionNo)`,
   {replacements:{tenantId,...input,comments:input.comments??null,level,revisionNo:po.revision_no??1},transaction});
  await sequelize.query(`UPDATE procurement.purchase_orders SET status='draft',approved_by=NULL,approved_at=NULL,updated_at=now()
   WHERE id=:purchaseOrderId AND tenant_id=:tenantId`,{replacements:{tenantId,...input},transaction});
  return {status:"rejected",approvalLevel:level};
 });
}

export async function amendPurchaseOrder(tenantId:string,input:{purchaseOrderId:string;reason:string;actorUserId:string;lines:Array<{supplierProductId:string;orderedQuantity:string;unitPrice:string}>}) {
 return withTenantTransaction(tenantId,async transaction=>{
  const rows=await sequelize.query<any>(`SELECT * FROM procurement.purchase_orders WHERE id=:purchaseOrderId AND tenant_id=:tenantId FOR UPDATE`,
   {replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction});
  const po=rows[0]; if(!po) throw Object.assign(new Error("PURCHASE_ORDER_NOT_FOUND"),{statusCode:404});
  if(!["approved","pending_approval","draft"].includes(po.status)) throw Object.assign(new Error("PO_NOT_AMENDABLE_AFTER_SUBMISSION"),{statusCode:409});
  const received=await sequelize.query<any>(`SELECT COALESCE(sum(received_quantity),0)::numeric AS n,
    EXISTS(SELECT 1 FROM warehouse_ops.receipt_lines rl JOIN procurement.purchase_order_lines pol ON pol.id=rl.purchase_order_line_id AND pol.tenant_id=rl.tenant_id
      WHERE pol.tenant_id=:tenantId AND pol.purchase_order_id=:purchaseOrderId) AS has_receipt
   FROM procurement.purchase_order_lines WHERE tenant_id=:tenantId AND purchase_order_id=:purchaseOrderId`,
   {replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction});
  if(Number(received[0].n)>0 || received[0].has_receipt) throw Object.assign(new Error("PO_WITH_RECEIPTS_CANNOT_BE_AMENDED"),{statusCode:409});
  const oldLines=await sequelize.query<any>(`SELECT supplier_product_id,variant_id,ordered_quantity,unit_price,tax_rate,line_total
   FROM procurement.purchase_order_lines WHERE tenant_id=:tenantId AND purchase_order_id=:purchaseOrderId ORDER BY created_at,id`,
   {replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction});
  const snapshot={header:{po_number:po.po_number,supplier_id:po.supplier_id,warehouse_id:po.warehouse_id,status:po.status,
    expected_delivery_date:po.expected_delivery_date,currency_code:po.currency_code,notes:po.notes,
    subtotal:po.subtotal,tax_total:po.tax_total,total:po.total,revision_no:po.revision_no??1},lines:oldLines};
  const revision=Number(po.revision_no??1)+1;
  await sequelize.query(`INSERT INTO procurement.purchase_order_versions(tenant_id,purchase_order_id,revision_no,snapshot,amendment_reason,amended_by)
   VALUES(:tenantId,:purchaseOrderId,:revision,CAST(:snapshot AS jsonb),:reason,:actorUserId)`,
   {replacements:{tenantId,purchaseOrderId:input.purchaseOrderId,revision,snapshot:JSON.stringify(snapshot),reason:input.reason,actorUserId:input.actorUserId},transaction});
  await sequelize.query(`DELETE FROM procurement.purchase_order_lines WHERE tenant_id=:tenantId AND purchase_order_id=:purchaseOrderId`,
   {replacements:{tenantId,...input},transaction});
  let subtotal=0,taxTotal=0,total=0;
  for(const line of input.lines){
   const q=Number(line.orderedQuantity),price=Number(line.unitPrice);
   if(!Number.isFinite(q)||q<=0||!Number.isFinite(price)||price<0) throw Object.assign(new Error("INVALID_PO_AMENDMENT_LINE"),{statusCode:400});
   const taxContext=await resolvePurchaseTax(transaction,tenantId,{supplierId:po.supplier_id,warehouseId:po.warehouse_id,variantId:(await sequelize.query<any>(`SELECT variant_id FROM procurement.supplier_products WHERE id=:supplierProductId AND tenant_id=:tenantId AND supplier_id=:supplierId`,{replacements:{tenantId,supplierProductId:line.supplierProductId,supplierId:po.supplier_id},type:QueryTypes.SELECT,transaction}))[0]?.variant_id});
   const tax=taxContext.taxRate,base=q*price,taxAmount=base*tax/100,lineTotal=base+taxAmount; subtotal+=base;taxTotal+=taxAmount;total+=lineTotal;
   const added=await sequelize.query<any>(`INSERT INTO procurement.purchase_order_lines(tenant_id,purchase_order_id,supplier_product_id,variant_id,ordered_quantity,unit_price,tax_rate,line_total,tax_code_id,tax_snapshot)
    SELECT :tenantId,:purchaseOrderId,sp.id,sp.variant_id,:q,:price,:tax,:lineTotal,:taxCodeId,CAST(:taxSnapshot AS jsonb) FROM procurement.supplier_products sp
    WHERE sp.id=:supplierProductId AND sp.tenant_id=:tenantId AND sp.supplier_id=:supplierId AND sp.status='active' RETURNING id`,
    {replacements:{tenantId,purchaseOrderId:input.purchaseOrderId,supplierProductId:line.supplierProductId,supplierId:po.supplier_id,q,price,tax,lineTotal,
      taxCodeId:taxContext.taxCodeId,taxSnapshot:JSON.stringify(taxContext.snapshot)},type:QueryTypes.SELECT,transaction});
   if(!added.length) throw Object.assign(new Error("PO_AMENDMENT_SUPPLIER_PRODUCT_INVALID"),{statusCode:409});
  }
  await sequelize.query(`UPDATE procurement.purchase_orders SET subtotal=:subtotal,tax_total=:taxTotal,total=:total,
   revision_no=:revision,status='pending_approval',approved_by=NULL,approved_at=NULL,updated_at=now()
   WHERE id=:purchaseOrderId AND tenant_id=:tenantId`,{replacements:{tenantId,purchaseOrderId:input.purchaseOrderId,subtotal,taxTotal,total,revision},transaction});
  return {purchaseOrderId:input.purchaseOrderId,revisionNo:revision,status:"pending_approval",subtotal,taxTotal,total};
 });
}

export async function acknowledgeSupplierReturn(tenantId:string,input:{returnId:string;status:"accepted"|"rejected"|"disputed";supplierReference?:string;notes?:string;actorUserId:string}) {
 return withTenantTransaction(tenantId,async transaction=>{
  const rows=await sequelize.query<any>(`INSERT INTO procurement.supplier_return_financials(tenant_id,return_id,acknowledgement_status,acknowledged_at,supplier_reference,notes,updated_by)
   SELECT :tenantId,r.id,:status,now(),:supplierReference,:notes,:actorUserId FROM procurement.supplier_returns r
   WHERE r.id=:returnId AND r.tenant_id=:tenantId AND r.status IN ('dispatched','received_by_supplier')
   ON CONFLICT(tenant_id,return_id) DO UPDATE SET acknowledgement_status=EXCLUDED.acknowledgement_status,
    acknowledged_at=now(),supplier_reference=COALESCE(EXCLUDED.supplier_reference,procurement.supplier_return_financials.supplier_reference),
    notes=COALESCE(EXCLUDED.notes,procurement.supplier_return_financials.notes),updated_by=EXCLUDED.updated_by,updated_at=now()
   RETURNING *`,{replacements:{tenantId,...input,supplierReference:input.supplierReference??null,notes:input.notes??null},type:QueryTypes.SELECT,transaction});
  if(!rows.length) throw Object.assign(new Error("SUPPLIER_RETURN_NOT_ACKNOWLEDGEABLE"),{statusCode:409}); return rows[0];
 });
}
export async function recordSupplierCreditNote(tenantId:string,input:{returnId:string;creditNoteNumber:string;creditAmount:string;currencyCode?:string;actorUserId:string}) {
 return withTenantTransaction(tenantId,async transaction=>{
  const rows=await sequelize.query<any>(`INSERT INTO procurement.supplier_return_financials(tenant_id,return_id,credit_note_number,credit_amount,currency_code,updated_by)
   SELECT :tenantId,r.id,:creditNoteNumber,:creditAmount,:currencyCode,:actorUserId FROM procurement.supplier_returns r
   WHERE r.id=:returnId AND r.tenant_id=:tenantId AND r.status IN ('dispatched','received_by_supplier')
   ON CONFLICT(tenant_id,return_id) DO UPDATE SET credit_note_number=EXCLUDED.credit_note_number,
    credit_amount=EXCLUDED.credit_amount,currency_code=EXCLUDED.currency_code,updated_by=EXCLUDED.updated_by,updated_at=now()
   WHERE procurement.supplier_return_financials.settled_amount<=EXCLUDED.credit_amount RETURNING *`,
   {replacements:{tenantId,...input,currencyCode:input.currencyCode??"INR"},type:QueryTypes.SELECT,transaction});
  if(!rows.length) throw Object.assign(new Error("CREDIT_NOTE_INVALID_OR_BELOW_SETTLED_AMOUNT"),{statusCode:409}); return rows[0];
 });
}
export async function recordSupplierDebitNote(tenantId:string,input:{returnId:string;debitNoteNumber:string;debitAmount:string;actorUserId:string}) {
 return withTenantTransaction(tenantId,async transaction=>{
  const rows=await sequelize.query<any>(`INSERT INTO procurement.supplier_return_financials(tenant_id,return_id,debit_note_number,debit_amount,updated_by)
   SELECT :tenantId,r.id,:debitNoteNumber,:debitAmount,:actorUserId FROM procurement.supplier_returns r
   WHERE r.id=:returnId AND r.tenant_id=:tenantId AND r.status IN ('dispatched','received_by_supplier')
   ON CONFLICT(tenant_id,return_id) DO UPDATE SET debit_note_number=EXCLUDED.debit_note_number,
    debit_amount=EXCLUDED.debit_amount,updated_by=EXCLUDED.updated_by,updated_at=now()
   RETURNING return_id,debit_note_number,debit_amount::text,credit_note_number,credit_amount::text,settlement_status`,
   {replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction});
  if(!rows.length)throw Object.assign(new Error("SUPPLIER_RETURN_DEBIT_NOTE_NOT_ALLOWED"),{statusCode:409});return rows[0];
 });
}

export async function settleSupplierCredit(tenantId:string,input:{returnId:string;amount:string;actorUserId:string;idempotencyKey:string;settlementReference?:string}) {
 return withTenantTransaction(tenantId,async transaction=>{
  const fingerprint=createHash("sha256").update(`${input.returnId}|${input.amount}|${input.settlementReference??""}`).digest("hex");
  await sequelize.query(`SELECT pg_advisory_xact_lock(hashtextextended(:lockKey,0))`,{replacements:{lockKey:`${tenantId}:supplier-settlement:${input.idempotencyKey}`},transaction});
  const prior=await sequelize.query<any>(`SELECT id,return_id,amount::text,currency_code,settlement_reference,request_fingerprint FROM procurement.supplier_return_settlements
   WHERE tenant_id=:tenantId AND idempotency_key=:idempotencyKey`,
   {replacements:{tenantId,idempotencyKey:input.idempotencyKey},type:QueryTypes.SELECT,transaction});
  if(prior.length){
   const old=prior[0];if(old.request_fingerprint!==fingerprint)
    throw Object.assign(new Error("SUPPLIER_SETTLEMENT_IDEMPOTENCY_CONFLICT"),{statusCode:409});
   return {...old,replayed:true};
  }
  const rows=await sequelize.query<any>(`SELECT * FROM procurement.supplier_return_financials
   WHERE tenant_id=:tenantId AND return_id=:returnId FOR UPDATE`,{replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction});
  const financial=rows[0];
  if(!financial || financial.acknowledgement_status!=="accepted" || !financial.credit_note_number || Number(input.amount)<=0 ||
    Number(financial.settled_amount)+Number(input.amount)>Number(financial.credit_amount))
   throw Object.assign(new Error("SUPPLIER_CREDIT_SETTLEMENT_NOT_ALLOWED"),{statusCode:409});
  const settlement=await sequelize.query<any>(`INSERT INTO procurement.supplier_return_settlements
   (tenant_id,return_id,idempotency_key,request_fingerprint,amount,currency_code,settlement_reference,settled_by)
   VALUES(:tenantId,:returnId,:idempotencyKey,:fingerprint,:amount,:currencyCode,:settlementReference,:actorUserId)
   RETURNING id,return_id,amount::text,currency_code,settlement_reference,settled_at`,
   {replacements:{tenantId,returnId:input.returnId,idempotencyKey:input.idempotencyKey,amount:input.amount,
    currencyCode:financial.currency_code,fingerprint,settlementReference:input.settlementReference??null,actorUserId:input.actorUserId},type:QueryTypes.SELECT,transaction});
  const updated=await sequelize.query<any>(`UPDATE procurement.supplier_return_financials SET settled_amount=settled_amount+:amount::numeric,
    settlement_status=CASE WHEN settled_amount+:amount::numeric>=credit_amount THEN 'settled' ELSE 'partial' END,
    updated_by=:actorUserId,updated_at=now() WHERE tenant_id=:tenantId AND return_id=:returnId
    RETURNING credit_amount::text,settled_amount::text,settlement_status`,
   {replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction});
  return {...settlement[0],...updated[0],replayed:false};
 });
}

export async function listSupplierReturnSettlements(tenantId:string,returnId:string) {
 return withTenantTransaction(tenantId,transaction=>sequelize.query<any>(`SELECT id,return_id,amount::text,currency_code,settlement_reference,settled_by,settled_at
  FROM procurement.supplier_return_settlements WHERE tenant_id=:tenantId AND return_id=:returnId ORDER BY settled_at DESC`,
  {replacements:{tenantId,returnId},type:QueryTypes.SELECT,transaction}));
}
export async function updateSupplierContact(tenantId:string,input:{supplierId:string;contactId:string;fullName:string;roleTitle?:string|null;email?:string|null;phone?:string|null;isPrimary:boolean}) {
 return withTenantTransaction(tenantId,async transaction=>{
  if(input.isPrimary)await sequelize.query(`UPDATE procurement.supplier_contacts SET is_primary=false,updated_at=now()
   WHERE tenant_id=:tenantId AND supplier_id=:supplierId AND id<>:contactId`,{replacements:{tenantId,...input},transaction});
  const rows=await sequelize.query<any>(`UPDATE procurement.supplier_contacts SET full_name=:fullName,role_title=:roleTitle,email=:email,phone=:phone,is_primary=:isPrimary,updated_at=now()
   WHERE tenant_id=:tenantId AND supplier_id=:supplierId AND id=:contactId AND status='active'
   RETURNING id,supplier_id,full_name,role_title,email,phone,is_primary`,
   {replacements:{tenantId,...input,roleTitle:input.roleTitle??null,email:input.email??null,phone:input.phone??null},type:QueryTypes.SELECT,transaction});
  if(!rows.length) throw Object.assign(new Error("SUPPLIER_CONTACT_NOT_FOUND"),{statusCode:404}); return rows[0];
 });
}
export async function archiveSupplier(tenantId:string,supplierId:string) {
 return withTenantTransaction(tenantId,async transaction=>{
  const open=await sequelize.query<any>(`SELECT
    (SELECT count(*) FROM procurement.purchase_orders WHERE tenant_id=:tenantId AND supplier_id=:supplierId AND status IN ('pending_approval','approved','submitted','partially_received'))+
    (SELECT count(*) FROM procurement.supplier_returns WHERE tenant_id=:tenantId AND supplier_id=:supplierId AND status IN ('draft','approved','dispatched','received_by_supplier')) AS n`,
   {replacements:{tenantId,supplierId},type:QueryTypes.SELECT,transaction});
  if(open[0].n) throw Object.assign(new Error("SUPPLIER_HAS_OPEN_PROCUREMENT_DOCUMENTS"),{statusCode:409});
  const rows=await sequelize.query<any>(`UPDATE procurement.suppliers SET status='inactive',updated_at=now() WHERE id=:supplierId AND tenant_id=:tenantId AND status='active' RETURNING id,supplier_code,status`,
   {replacements:{tenantId,supplierId},type:QueryTypes.SELECT,transaction});
  if(!rows.length) throw Object.assign(new Error("ACTIVE_SUPPLIER_NOT_FOUND"),{statusCode:404});
  await sequelize.query(`UPDATE procurement.supplier_products SET status='inactive',updated_at=now() WHERE tenant_id=:tenantId AND supplier_id=:supplierId`,{replacements:{tenantId,supplierId},transaction});
  return rows[0];
 });
}
export async function addSupplierDocument(tenantId:string,input:{supplierId:string;documentType:string;fileName:string;storageKey:string;mimeType?:string|null;expiresOn?:string|null;actorUserId:string}) {
 return withTenantTransaction(tenantId,async transaction=>{
  const rows=await sequelize.query<any>(`INSERT INTO procurement.supplier_documents(tenant_id,supplier_id,document_type,file_name,storage_key,mime_type,expires_on,uploaded_by)
   SELECT :tenantId,s.id,:documentType,:fileName,:storageKey,:mimeType,:expiresOn,:actorUserId FROM procurement.suppliers s WHERE s.id=:supplierId AND s.tenant_id=:tenantId AND s.status='active'
   RETURNING id,supplier_id,document_type,file_name,mime_type,expires_on,created_at`,
   {replacements:{tenantId,...input,mimeType:input.mimeType??null,expiresOn:input.expiresOn??null},type:QueryTypes.SELECT,transaction});
  if(!rows.length) throw Object.assign(new Error("ACTIVE_SUPPLIER_NOT_FOUND"),{statusCode:404}); return rows[0];
 });
}

export async function updateSupplierAddress(tenantId:string,input:{supplierId:string;addressId:string;addressType:"registered"|"billing"|"shipping"|"warehouse";line1:string;line2?:string|null;city:string;stateCode?:string|null;postalCode?:string|null;countryCode:string;isPrimary:boolean}) {
 return withTenantTransaction(tenantId,async transaction=>{
  if(input.isPrimary) await sequelize.query(`UPDATE procurement.supplier_addresses SET is_primary=false WHERE tenant_id=:tenantId AND supplier_id=:supplierId AND address_type=:addressType`,
   {replacements:{tenantId,...input},transaction});
  const rows=await sequelize.query<any>(`UPDATE procurement.supplier_addresses SET address_type=:addressType,line1=:line1,line2=:line2,city=:city,
   state_code=:stateCode,postal_code=:postalCode,country_code=:countryCode,is_primary=:isPrimary
   WHERE id=:addressId AND supplier_id=:supplierId AND tenant_id=:tenantId
   RETURNING id,supplier_id,address_type,line1,line2,city,state_code,postal_code,country_code,is_primary`,
   {replacements:{tenantId,...input,line2:input.line2??null,stateCode:input.stateCode??null,postalCode:input.postalCode??null},type:QueryTypes.SELECT,transaction});
  if(!rows.length)throw Object.assign(new Error("SUPPLIER_ADDRESS_NOT_FOUND"),{statusCode:404});return rows[0];
 });
}
export async function archiveSupplierContact(tenantId:string,input:{supplierId:string;contactId:string}) {
 return withTenantTransaction(tenantId,async transaction=>{
  const rows=await sequelize.query<any>(`UPDATE procurement.supplier_contacts SET status='archived',is_primary=false,updated_at=now()
   WHERE id=:contactId AND supplier_id=:supplierId AND tenant_id=:tenantId AND status='active' RETURNING id,supplier_id,status`,
   {replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction});
  if(!rows.length)throw Object.assign(new Error("SUPPLIER_CONTACT_NOT_FOUND"),{statusCode:404});return rows[0];
 });
}
export async function listSupplierDocuments(tenantId:string,supplierId:string) {
 return withTenantTransaction(tenantId,transaction=>sequelize.query<any>(`SELECT id,supplier_id,document_type,file_name,mime_type,expires_on,created_at
  FROM procurement.supplier_documents WHERE tenant_id=:tenantId AND supplier_id=:supplierId ORDER BY created_at DESC`,
  {replacements:{tenantId,supplierId},type:QueryTypes.SELECT,transaction}));
}
export async function listPurchaseOrderVersions(tenantId:string,purchaseOrderId:string) {
 return withTenantTransaction(tenantId,transaction=>sequelize.query<any>(`SELECT id,purchase_order_id,revision_no,snapshot,amendment_reason,amended_by,created_at
  FROM procurement.purchase_order_versions WHERE tenant_id=:tenantId AND purchase_order_id=:purchaseOrderId ORDER BY revision_no DESC`,
  {replacements:{tenantId,purchaseOrderId},type:QueryTypes.SELECT,transaction}));
}
export async function getPurchaseApprovalPolicy(tenantId:string) {
 return withTenantTransaction(tenantId,async transaction=>{
  const rows=await sequelize.query<any>(`SELECT approval_threshold::text,approval_levels,prevent_self_approval,updated_at
   FROM procurement.approval_policies WHERE tenant_id=:tenantId`,{replacements:{tenantId},type:QueryTypes.SELECT,transaction});
  return rows[0]??{approvalThreshold:"0",approvalLevels:1,preventSelfApproval:true};
 });
}

export async function supplierPerformanceExpanded(tenantId:string) {
 return withTenantTransaction(tenantId,transaction=>sequelize.query<any>(
  `WITH po_metrics AS (
    SELECT s.id AS supplier_id,count(DISTINCT po.id)::int AS purchase_orders,
     COALESCE(sum(pol.ordered_quantity),0)::numeric AS ordered_units,
     COALESCE(sum(pol.received_quantity),0)::numeric AS received_units,
     COALESCE(sum(pol.received_quantity*pol.unit_price),0)::numeric AS received_purchase_value
    FROM procurement.suppliers s LEFT JOIN procurement.purchase_orders po ON po.supplier_id=s.id AND po.tenant_id=s.tenant_id AND po.currency_code=s.currency_code
    LEFT JOIN procurement.purchase_order_lines pol ON pol.purchase_order_id=po.id AND pol.tenant_id=po.tenant_id
    WHERE s.tenant_id=:tenantId GROUP BY s.id
   ), po_delivery AS (
    SELECT s.id AS supplier_id,po.id AS purchase_order_id,po.expected_delivery_date,max(r.received_at) AS last_received_at
    FROM procurement.suppliers s LEFT JOIN procurement.purchase_orders po ON po.supplier_id=s.id AND po.tenant_id=s.tenant_id AND po.currency_code=s.currency_code
    LEFT JOIN warehouse_ops.receipts r ON r.purchase_order_id=po.id AND r.tenant_id=po.tenant_id AND r.status='received'
    WHERE s.tenant_id=:tenantId GROUP BY s.id,po.id,po.expected_delivery_date
   ), delivery_metrics AS (
    SELECT supplier_id,count(*) FILTER(WHERE last_received_at IS NOT NULL AND expected_delivery_date IS NOT NULL)::int AS delivered_orders,
     count(*) FILTER(WHERE last_received_at IS NOT NULL AND expected_delivery_date IS NOT NULL AND last_received_at::date<=expected_delivery_date)::int AS on_time_orders
    FROM po_delivery GROUP BY supplier_id
   ), quality_metrics AS (
    SELECT s.id AS supplier_id,COALESCE(sum(rl.received_quantity),0)::numeric AS inspected_received,
     COALESCE(sum(rl.rejected_quantity),0)::numeric AS rejected_units
    FROM procurement.suppliers s LEFT JOIN procurement.purchase_orders po ON po.supplier_id=s.id AND po.tenant_id=s.tenant_id AND po.currency_code=s.currency_code
    LEFT JOIN warehouse_ops.receipts r ON r.purchase_order_id=po.id AND r.tenant_id=po.tenant_id AND r.status='received'
    LEFT JOIN warehouse_ops.receipt_lines rl ON rl.receipt_id=r.id AND rl.tenant_id=r.tenant_id
    WHERE s.tenant_id=:tenantId GROUP BY s.id
   ), po_variant_prices AS (
    SELECT s.id AS supplier_id,pol.variant_id,
     sum(pol.received_quantity*pol.unit_price)/NULLIF(sum(pol.received_quantity),0) AS purchased_unit_price
    FROM procurement.suppliers s JOIN procurement.purchase_orders po ON po.supplier_id=s.id AND po.tenant_id=s.tenant_id AND po.currency_code=s.currency_code
    JOIN procurement.purchase_order_lines pol ON pol.purchase_order_id=po.id AND pol.tenant_id=po.tenant_id
    WHERE s.tenant_id=:tenantId AND pol.received_quantity>0 GROUP BY s.id,pol.variant_id
   ), current_variant_prices AS (
    SELECT sp.supplier_id,sp.variant_id,px.unit_price AS current_unit_price
    FROM procurement.supplier_products sp JOIN procurement.suppliers s ON s.id=sp.supplier_id AND s.tenant_id=sp.tenant_id
    JOIN LATERAL(SELECT p.unit_price FROM procurement.supplier_prices p
      WHERE p.tenant_id=sp.tenant_id AND p.supplier_product_id=sp.id AND p.status='active' AND p.currency_code=s.currency_code
       AND p.effective_from<=CURRENT_DATE AND (p.effective_to IS NULL OR p.effective_to>=CURRENT_DATE)
      ORDER BY p.minimum_quantity ASC,p.effective_from DESC LIMIT 1) px ON true
    WHERE sp.tenant_id=:tenantId AND sp.status='active'
   ), price_variance AS (
    SELECT pv.supplier_id,avg(100*(pv.purchased_unit_price-cv.current_unit_price)/NULLIF(cv.current_unit_price,0)) AS purchase_price_variance_percent
    FROM po_variant_prices pv JOIN current_variant_prices cv ON cv.supplier_id=pv.supplier_id AND cv.variant_id=pv.variant_id
    WHERE cv.current_unit_price>0 GROUP BY pv.supplier_id
   )
   SELECT s.id,s.supplier_code,s.legal_name,m.purchase_orders,m.ordered_units::text,m.received_units::text,
    CASE WHEN m.ordered_units=0 THEN 0 ELSE round(100*m.received_units/m.ordered_units,2) END AS fill_rate_percent,
    CASE WHEN d.delivered_orders=0 THEN NULL ELSE round(100*d.on_time_orders/d.delivered_orders,2) END AS on_time_delivery_percent,
    CASE WHEN q.inspected_received=0 THEN 0 ELSE round(100*q.rejected_units/q.inspected_received,2) END AS rejection_rate_percent,
    q.rejected_units::text,m.received_purchase_value::text,
    round(pv.purchase_price_variance_percent,2) AS purchase_price_variance_percent
   FROM procurement.suppliers s JOIN po_metrics m ON m.supplier_id=s.id
   JOIN delivery_metrics d ON d.supplier_id=s.id JOIN quality_metrics q ON q.supplier_id=s.id
   LEFT JOIN price_variance pv ON pv.supplier_id=s.id WHERE s.tenant_id=:tenantId ORDER BY s.legal_name`,
  {replacements:{tenantId},type:QueryTypes.SELECT,transaction}));
}
