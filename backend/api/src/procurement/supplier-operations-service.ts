import { createHash } from "node:crypto";
import { QueryTypes } from "sequelize";
import { sequelize } from "../db/index.js";
import { withTenantTransaction } from "../tenancy/context.js";
import { calculateThreeWayPriceVariance, calculateSupplierRebateMinor } from "./supplier-operations-contract.js";
const fail=(code:string,statusCode=409):never=>{throw Object.assign(new Error(code),{statusCode});};
const hash=(value:unknown)=>createHash("sha256").update(JSON.stringify(value)).digest("hex");

export async function listSupplierDocumentExpiry(tenantId:string,supplierId:string,days=45){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT d.id,d.supplier_id AS "supplierId",s.legal_name AS "supplierName",d.document_type AS "documentType",d.file_name AS "fileName",d.expires_on AS "expiresOn",(d.expires_on-CURRENT_DATE)::int AS "daysUntilExpiry"
 FROM procurement.supplier_documents d JOIN procurement.suppliers s ON s.id=d.supplier_id AND s.tenant_id=d.tenant_id
 WHERE d.tenant_id=:tenantId AND d.supplier_id=:supplierId AND d.expires_on IS NOT NULL AND d.expires_on<=CURRENT_DATE+:days
 ORDER BY d.expires_on,s.legal_name`,{replacements:{tenantId,supplierId,days},type:QueryTypes.SELECT,transaction:tx}));
}
export async function runSupplierDocumentExpirySweep(tenantId:string){
 return withTenantTransaction(tenantId,async tx=>{
  const docs=await sequelize.query<any>(`SELECT d.id,d.supplier_id,d.document_type,d.file_name,d.expires_on,s.legal_name,
   CASE WHEN d.expires_on<CURRENT_DATE THEN 'expired' WHEN d.expires_on=CURRENT_DATE THEN 'due_today'
    WHEN d.expires_on<=CURRENT_DATE+1 THEN 'due_1' WHEN d.expires_on<=CURRENT_DATE+7 THEN 'due_7' ELSE 'due_30' END notice_code
   FROM procurement.supplier_documents d JOIN procurement.suppliers s ON s.id=d.supplier_id AND s.tenant_id=d.tenant_id
   WHERE d.tenant_id=:tenantId AND d.expires_on IS NOT NULL AND d.expires_on<=CURRENT_DATE+30
    AND (d.expires_on<CURRENT_DATE OR d.expires_on IN (CURRENT_DATE,CURRENT_DATE+1,CURRENT_DATE+7,CURRENT_DATE+30))`,
   {replacements:{tenantId},type:QueryTypes.SELECT,transaction:tx});
  let notices=0,queued=0;
  for(const doc of docs){
   const recipients=await sequelize.query<any>(`SELECT DISTINCT u.id,u.email FROM procurement.supplier_contacts c
    JOIN identity.users u ON lower(trim(u.email))=lower(trim(c.email)) AND u.status='active'
    WHERE c.tenant_id=:tenantId AND c.supplier_id=:supplierId AND c.status='active' AND NULLIF(trim(u.email),'') IS NOT NULL`,
    {replacements:{tenantId,supplierId:doc.supplier_id},type:QueryTypes.SELECT,transaction:tx});
   const inserted=await sequelize.query<any>(`INSERT INTO procurement.supplier_document_expiry_notices(tenant_id,document_id,notice_code,recipient_count)
    VALUES(:tenantId,:documentId,:code,:recipientCount)
    ON CONFLICT(tenant_id,document_id,notice_code) DO UPDATE SET recipient_count=EXCLUDED.recipient_count
     WHERE procurement.supplier_document_expiry_notices.recipient_count=0 AND EXCLUDED.recipient_count>0
    RETURNING id`,
    {replacements:{tenantId,documentId:doc.id,code:doc.notice_code,recipientCount:recipients.length},type:QueryTypes.SELECT,transaction:tx});
   if(!inserted.length)continue;notices++;
   for(const user of recipients){
    const result=await sequelize.query<any>(`INSERT INTO identity.notification_outbox(tenant_id,user_id,channel,template_code,destination,payload,idempotency_key)
     VALUES(:tenantId,:userId,'email','SUPPLIER_DOCUMENT_EXPIRY',:email,
      jsonb_build_object('supplierName',:supplierName,'documentType',:documentType,'fileName',:fileName,'expiresOn',:expiresOn,'noticeCode',:noticeCode),
      :key) ON CONFLICT(idempotency_key) WHERE idempotency_key IS NOT NULL DO NOTHING RETURNING id`,
     {replacements:{tenantId,userId:user.id,email:user.email,supplierName:doc.legal_name,documentType:doc.document_type,fileName:doc.file_name,expiresOn:doc.expires_on,noticeCode:doc.notice_code,key:"supplier-doc-expiry:"+doc.id+":"+doc.notice_code+":"+user.id},type:QueryTypes.SELECT,transaction:tx});
    queued+=result.length;
   }
  }
  return {documentsChecked:docs.length,noticesCreated:notices,notificationsQueued:queued};
 });
}

export async function upsertSupplierDeliveryWindow(tenantId:string,input:{supplierId:string;warehouseId:string;weekday:number;startTime:string;endTime:string;capacity:number;timezone:string;effectiveFrom:string;effectiveTo?:string|null;actorUserId:string}){
 return withTenantTransaction(tenantId,async tx=>{
  const timezone=await sequelize.query<any>("SELECT name FROM pg_timezone_names WHERE name=:timezone",{replacements:{timezone:input.timezone},type:QueryTypes.SELECT,transaction:tx});
  if(!timezone.length)fail("SUPPLIER_DELIVERY_TIMEZONE_INVALID",400);
  const rows=await sequelize.query<any>(`INSERT INTO procurement.supplier_delivery_windows(tenant_id,supplier_id,warehouse_id,weekday,start_time,end_time,capacity,timezone,effective_from,effective_to,created_by)
   SELECT :tenantId,s.id,w.id,:weekday,:startTime,:endTime,:capacity,:timezone,:effectiveFrom,:effectiveTo,:actor
   FROM procurement.suppliers s JOIN store.warehouses w ON w.id=:warehouseId AND w.tenant_id=s.tenant_id
   WHERE s.id=:supplierId AND s.tenant_id=:tenantId AND s.status='active' AND w.status='active'
   ON CONFLICT(tenant_id,supplier_id,warehouse_id,weekday,start_time) DO UPDATE SET end_time=EXCLUDED.end_time,capacity=EXCLUDED.capacity,timezone=EXCLUDED.timezone,effective_from=EXCLUDED.effective_from,effective_to=EXCLUDED.effective_to,enabled=true,updated_at=now()
   RETURNING id,supplier_id AS "supplierId",warehouse_id AS "warehouseId",weekday,start_time AS "startTime",end_time AS "endTime",capacity,timezone,effective_from AS "effectiveFrom",effective_to AS "effectiveTo"`,
   {replacements:{tenantId,...input,effectiveTo:input.effectiveTo??null,actor:input.actorUserId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)fail("ACTIVE_SUPPLIER_OR_WAREHOUSE_REQUIRED",404);return rows[0];
 });
}
export async function listSupplierDeliveryWindows(tenantId:string,supplierId:string){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT id,supplier_id AS "supplierId",warehouse_id AS "warehouseId",weekday,start_time AS "startTime",end_time AS "endTime",capacity,timezone,effective_from AS "effectiveFrom",effective_to AS "effectiveTo",enabled
 FROM procurement.supplier_delivery_windows WHERE tenant_id=:tenantId AND supplier_id=:supplierId ORDER BY weekday,start_time`,{replacements:{tenantId,supplierId},type:QueryTypes.SELECT,transaction:tx}));
}
export async function bookSupplierDelivery(tenantId:string,input:{purchaseOrderId:string;windowId:string;scheduledStart:string;scheduledEnd:string;idempotencyKey:string;reference?:string|null;notes?:string|null;actorUserId:string}){
 const fingerprint=hash(input);
 return withTenantTransaction(tenantId,async tx=>{
  await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:key,0))",{replacements:{key:tenantId+":supplier-delivery-window:"+input.windowId},transaction:tx});
  const existing=await sequelize.query<any>("SELECT id,request_fingerprint,status FROM procurement.supplier_delivery_bookings WHERE tenant_id=:tenantId AND idempotency_key=:key",{replacements:{tenantId,key:input.idempotencyKey},type:QueryTypes.SELECT,transaction:tx});
  if(existing.length){if(existing[0].request_fingerprint!==fingerprint)fail("DELIVERY_BOOKING_IDEMPOTENCY_CONFLICT");return {...existing[0],replayed:true};}
  const windows=await sequelize.query<any>(`SELECT w.*,po.supplier_id AS po_supplier,po.warehouse_id AS po_warehouse
   FROM procurement.supplier_delivery_windows w JOIN procurement.purchase_orders po ON po.id=:poId AND po.tenant_id=w.tenant_id
   WHERE w.id=:windowId AND w.tenant_id=:tenantId AND w.enabled=true AND w.supplier_id=po.supplier_id AND w.warehouse_id=po.warehouse_id
    AND w.effective_from<=(:start::timestamptz AT TIME ZONE w.timezone)::date AND (w.effective_to IS NULL OR w.effective_to>=(:start::timestamptz AT TIME ZONE w.timezone)::date)
    AND w.weekday=EXTRACT(DOW FROM (:start::timestamptz AT TIME ZONE w.timezone))::int
    AND (:start::timestamptz AT TIME ZONE w.timezone)::time>=w.start_time AND (:end::timestamptz AT TIME ZONE w.timezone)::time<=w.end_time
   FOR UPDATE OF w`,{replacements:{tenantId,windowId:input.windowId,poId:input.purchaseOrderId,start:input.scheduledStart,end:input.scheduledEnd},type:QueryTypes.SELECT,transaction:tx});
  if(!windows.length)fail("SUPPLIER_DELIVERY_WINDOW_OR_PO_MISMATCH",404);
  const count=await sequelize.query<any>("SELECT count(*)::int n FROM procurement.supplier_delivery_bookings WHERE tenant_id=:tenantId AND delivery_window_id=:windowId AND status<>'cancelled' AND tstzrange(scheduled_start,scheduled_end,'[)') && tstzrange(:start::timestamptz,:end::timestamptz,'[)')",{replacements:{tenantId,windowId:input.windowId,start:input.scheduledStart,end:input.scheduledEnd},type:QueryTypes.SELECT,transaction:tx});
  if(Number(count[0].n)>=Number(windows[0].capacity))fail("SUPPLIER_DELIVERY_SLOT_FULL");
  const rows=await sequelize.query<any>(`INSERT INTO procurement.supplier_delivery_bookings(tenant_id,supplier_id,warehouse_id,purchase_order_id,delivery_window_id,scheduled_start,scheduled_end,idempotency_key,request_fingerprint,reference,notes,created_by)
   VALUES(:tenantId,:supplierId,:warehouseId,:poId,:windowId,:start,:end,:key,:fingerprint,:reference,:notes,:actor)
   RETURNING id,status,scheduled_start AS "scheduledStart",scheduled_end AS "scheduledEnd",purchase_order_id AS "purchaseOrderId"`,
   {replacements:{tenantId,supplierId:windows[0].supplier_id,warehouseId:windows[0].warehouse_id,poId:input.purchaseOrderId,windowId:input.windowId,start:input.scheduledStart,end:input.scheduledEnd,key:input.idempotencyKey,fingerprint,reference:input.reference??null,notes:input.notes??null,actor:input.actorUserId},type:QueryTypes.SELECT,transaction:tx});
  return {...rows[0],replayed:false};
 });
}

export async function matchSupplierInvoiceReceipt(tenantId:string,input:{invoiceLineId:string;purchaseOrderLineId:string;receiptLineId:string;invoiceQuantity:string;matchedQuantity:string;invoiceUnitPriceMinor:string;idempotencyKey:string;actorUserId:string}){
 const fp=hash(input);
 return withTenantTransaction(tenantId,async tx=>{
  await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:key,0))",{replacements:{key:tenantId+":three-way:"+input.invoiceLineId},transaction:tx});
  const replay=await sequelize.query<any>("SELECT id,request_fingerprint,status,variance_minor::text FROM procurement.supplier_invoice_receipt_matches WHERE tenant_id=:tenantId AND idempotency_key=:key",{replacements:{tenantId,key:input.idempotencyKey},type:QueryTypes.SELECT,transaction:tx});
  if(replay.length){if(replay[0].request_fingerprint!==fp)fail("THREE_WAY_MATCH_IDEMPOTENCY_CONFLICT");return {...replay[0],replayed:true};}
  const rows=await sequelize.query<any>(`SELECT il.id invoice_line_id,il.invoice_id,il.taxable_minor::text invoice_taxable,il.purchase_order_line_id,il.invoice_quantity::text,
    i.supplier_id,i.warehouse_id AS invoice_warehouse_id,i.status invoice_status,i.invoice_date,i.currency_code AS invoice_currency_code,
    pol.id po_line_id,pol.purchase_order_id AS po_id,po.supplier_id AS po_supplier_id,po.warehouse_id AS po_warehouse_id,pol.variant_id,pol.ordered_quantity::text,pol.unit_price::text po_unit_price,
    rl.id receipt_line_id,rl.variant_id receipt_variant,rl.received_quantity::text,rl.purchase_order_line_id receipt_po_line,
    r.status receipt_status,r.purchase_order_id receipt_po
   FROM finance.supplier_invoice_lines il JOIN finance.supplier_invoices i ON i.id=il.invoice_id AND i.tenant_id=il.tenant_id
   JOIN procurement.purchase_order_lines pol ON pol.id=:poLineId AND pol.tenant_id=il.tenant_id
   JOIN procurement.purchase_orders po ON po.id=pol.purchase_order_id AND po.tenant_id=pol.tenant_id
   JOIN warehouse_ops.receipt_lines rl ON rl.id=:receiptLineId AND rl.tenant_id=il.tenant_id
   JOIN warehouse_ops.receipts r ON r.id=rl.receipt_id AND r.tenant_id=rl.tenant_id
   WHERE il.id=:invoiceLineId AND il.tenant_id=:tenantId FOR UPDATE OF il,pol,rl`,
   {replacements:{tenantId,invoiceLineId:input.invoiceLineId,receiptLineId:input.receiptLineId,poLineId:input.purchaseOrderLineId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)fail("INVOICE_RECEIPT_PO_LINK_REQUIRED",404);
  const x=rows[0];
  if(x.invoice_status!=="posted"||x.receipt_status!=="received"||x.supplier_id!==x.po_supplier_id||x.invoice_warehouse_id!==x.po_warehouse_id||(x.purchase_order_line_id&&x.purchase_order_line_id!==x.po_line_id)||x.po_line_id!==x.receipt_po_line||x.variant_id!==x.receipt_variant||x.receipt_po!==x.po_id)fail("THREE_WAY_DOCUMENT_LINKAGE_MISMATCH");
  const invoiceQty=Number(input.invoiceQuantity),matchQty=Number(input.matchedQuantity);
  if(!Number.isFinite(invoiceQty)||invoiceQty<=0||!Number.isFinite(matchQty)||matchQty<=0||matchQty>invoiceQty)fail("THREE_WAY_QUANTITY_INVALID",400);
  const totalReceived=await sequelize.query<any>("SELECT COALESCE(sum(rl.received_quantity),0)::text quantity FROM warehouse_ops.receipt_lines rl JOIN warehouse_ops.receipts r ON r.id=rl.receipt_id AND r.tenant_id=rl.tenant_id WHERE rl.tenant_id=:tenantId AND rl.purchase_order_line_id=:poLineId AND r.status='received'",{replacements:{tenantId,poLineId:x.po_line_id},type:QueryTypes.SELECT,transaction:tx});
  if(invoiceQty>Number(totalReceived[0].quantity)||invoiceQty>Number(x.ordered_quantity))fail("INVOICE_QUANTITY_EXCEEDS_RECEIVED_OR_ORDERED",409);
  if(x.invoice_quantity&&Number(x.invoice_quantity)!==invoiceQty)fail("INVOICE_QUANTITY_CHANGED_AFTER_MATCH",409);
  const previous=await sequelize.query<any>("SELECT COALESCE(sum(matched_quantity),0)::text quantity FROM procurement.supplier_invoice_receipt_matches WHERE tenant_id=:tenantId AND invoice_line_id=:id",{replacements:{tenantId,id:input.invoiceLineId},type:QueryTypes.SELECT,transaction:tx});
  const receiptMatched=await sequelize.query<any>("SELECT COALESCE(sum(matched_quantity),0)::text quantity FROM procurement.supplier_invoice_receipt_matches WHERE tenant_id=:tenantId AND receipt_line_id=:receiptLineId",{replacements:{tenantId,receiptLineId:input.receiptLineId},type:QueryTypes.SELECT,transaction:tx});
  if(Number(receiptMatched[0].quantity)+matchQty>Number(x.received_quantity))fail("MATCHED_QUANTITY_EXCEEDS_RECEIPT_QUANTITY",409);
  if(Number(previous[0].quantity)+matchQty>invoiceQty)fail("MATCHED_QUANTITY_EXCEEDS_INVOICE_QUANTITY",409);
  const poPrice=BigInt(Math.round(Number(x.po_unit_price)*100)),invoicePrice=BigInt(input.invoiceUnitPriceMinor);
  if(BigInt(x.invoice_taxable)!==(invoicePrice*BigInt(Math.round(invoiceQty*1000)))/1000n)fail("INVOICE_LINE_AMOUNT_QUANTITY_MISMATCH");
  if(invoicePrice<0n||invoicePrice*BigInt(Math.round(matchQty*1000))%1000n!==0n)fail("INVOICE_UNIT_PRICE_INVALID",400);
  const variance=BigInt(calculateThreeWayPriceVariance(poPrice.toString(),invoicePrice.toString(),input.matchedQuantity));
  const status=variance===0n?"matched":"price_discrepancy";
  const match=await sequelize.query<any>(`INSERT INTO procurement.supplier_invoice_receipt_matches(tenant_id,invoice_line_id,receipt_line_id,po_line_id,matched_quantity,po_unit_price_minor,invoice_unit_price_minor,variance_minor,status,idempotency_key,request_fingerprint,created_by)
   VALUES(:tenantId,:invoiceLineId,:receiptLineId,:poLineId,:quantity,:poPrice,:invoicePrice,:variance,:status,:key,:fingerprint,:actor)
   RETURNING id,status,variance_minor::text AS "varianceMinor",matched_quantity::text AS "matchedQuantity"`,
   {replacements:{tenantId,invoiceLineId:input.invoiceLineId,receiptLineId:input.receiptLineId,poLineId:x.po_line_id,quantity:input.matchedQuantity,poPrice:poPrice.toString(),invoicePrice:invoicePrice.toString(),variance:variance.toString(),status,key:input.idempotencyKey,fingerprint:fp,actor:input.actorUserId},type:QueryTypes.SELECT,transaction:tx});
  const totalMatched=Number(previous[0].quantity)+matchQty;
  const varianceRows=await sequelize.query<any>("SELECT COALESCE(sum(variance_minor),0)::text variance FROM procurement.supplier_invoice_receipt_matches WHERE tenant_id=:tenantId AND invoice_line_id=:id",{replacements:{tenantId,id:input.invoiceLineId},type:QueryTypes.SELECT,transaction:tx});
  const totalVariance=BigInt(varianceRows[0].variance);
  const threeWayStatus=totalVariance!==0n?"price_discrepancy":totalMatched===invoiceQty?"matched":"not_matched";
  await sequelize.query("UPDATE finance.supplier_invoice_lines SET purchase_order_line_id=:poLineId,invoice_quantity=:invoiceQty,matched_quantity=:matched,po_unit_price_minor=:poPrice,invoice_unit_price_minor=:invoicePrice,variance_minor=:variance,variance_status=:varianceStatus,three_way_status=:threeWayStatus WHERE tenant_id=:tenantId AND id=:invoiceLineId",
   {replacements:{tenantId,invoiceLineId:input.invoiceLineId,poLineId:x.po_line_id,invoiceQty,matched:totalMatched,poPrice:poPrice.toString(),invoicePrice:invoicePrice.toString(),variance:totalVariance.toString(),varianceStatus:totalVariance===0n?"matched":"unmatched",threeWayStatus},transaction:tx});
  return {...match[0],threeWayStatus,invoiceQuantity:invoiceQty,replayed:false};
 });
}

export async function createSupplierRebateAgreement(tenantId:string,input:{supplierId:string;agreementCode:string;rebateType:"percent"|"per_unit";rebateValue:string;minimumPurchaseMinor:string;maximumRebateMinor?:string|null;currencyCode:string;effectiveFrom:string;effectiveTo?:string|null;notes?:string|null;actorUserId:string}){
 if(input.rebateType==="percent"&&Number(input.rebateValue)>100)fail("SUPPLIER_REBATE_PERCENT_EXCEEDS_100",400);
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>("INSERT INTO procurement.supplier_rebate_agreements(tenant_id,supplier_id,agreement_code,rebate_type,rebate_value,minimum_purchase_minor,maximum_rebate_minor,currency_code,effective_from,effective_to,notes,created_by) SELECT :tenantId,s.id,:code,:type,:value,:minimum,:maximum,:currency,:fromDate,:toDate,:notes,:actor FROM procurement.suppliers s WHERE s.id=:supplierId AND s.tenant_id=:tenantId AND s.status='active' RETURNING id,agreement_code AS \"agreementCode\",status,rebate_type AS \"rebateType\",rebate_value AS \"rebateValue\",effective_from AS \"effectiveFrom\",effective_to AS \"effectiveTo\"",{replacements:{tenantId,...input,code:input.agreementCode,type:input.rebateType,value:input.rebateValue,minimum:input.minimumPurchaseMinor,maximum:input.maximumRebateMinor??null,currency:input.currencyCode,fromDate:input.effectiveFrom,toDate:input.effectiveTo??null,notes:input.notes??null,actor:input.actorUserId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)fail("ACTIVE_SUPPLIER_NOT_FOUND",404);return rows[0];
 });
}
export async function accrueSupplierRebateForInvoice(tenantId:string,input:{agreementId:string;invoiceId:string;actorUserId:string}){
 return withTenantTransaction(tenantId,async tx=>{
  await sequelize.query("SELECT id FROM procurement.supplier_rebate_agreements WHERE tenant_id=:tenantId AND id=:id FOR UPDATE",{replacements:{tenantId,id:input.agreementId},transaction:tx});
  const rows=await sequelize.query<any>(`SELECT a.*,i.supplier_id,i.invoice_date,i.currency_code AS invoice_currency_code,i.status invoice_status,
   COALESCE(sum(il.taxable_minor) FILTER(WHERE il.three_way_status='matched'),0)::text base_minor,COALESCE(sum(il.invoice_quantity) FILTER(WHERE il.three_way_status='matched'),0)::text quantity,
   count(il.id)::int invoice_line_count,count(il.id) FILTER(WHERE il.three_way_status='matched')::int matched_line_count
   FROM procurement.supplier_rebate_agreements a JOIN finance.supplier_invoices i ON i.id=:invoiceId AND i.tenant_id=a.tenant_id AND i.supplier_id=a.supplier_id
   LEFT JOIN finance.supplier_invoice_lines il ON il.invoice_id=i.id AND il.tenant_id=i.tenant_id AND il.three_way_status='matched'
   WHERE a.tenant_id=:tenantId AND a.id=:agreementId GROUP BY a.id,i.supplier_id,i.invoice_date,i.currency_code,i.status`,
   {replacements:{tenantId,agreementId:input.agreementId,invoiceId:input.invoiceId},type:QueryTypes.SELECT,transaction:tx});
  const a=rows[0];if(!a||a.invoice_status!=="posted"||a.status!=="active"||String(a.invoice_currency_code).trim()!==String(a.currency_code).trim()||Number(a.invoice_line_count)===0||Number(a.invoice_line_count)!==Number(a.matched_line_count)||
    a.invoice_date<a.effective_from||(a.effective_to&&a.invoice_date>a.effective_to))fail("REBATE_AGREEMENT_OR_INVOICE_NOT_ELIGIBLE");
  const base=BigInt(a.base_minor),quantity=Number(a.quantity);if(base<BigInt(a.minimum_purchase_minor))fail("REBATE_MINIMUM_PURCHASE_NOT_MET");
  const rebate=BigInt(calculateSupplierRebateMinor(a.rebate_type,a.rebate_value,base.toString(),String(quantity),a.maximum_rebate_minor===null?null:String(a.maximum_rebate_minor)));
  const key="supplier-rebate:"+input.agreementId+":"+input.invoiceId;
  const rows2=await sequelize.query<any>("INSERT INTO procurement.supplier_rebate_accruals(tenant_id,agreement_id,supplier_invoice_id,eligible_base_minor,eligible_quantity,rebate_minor,currency_code,idempotency_key) VALUES(:tenantId,:agreementId,:invoiceId,:base,:quantity,:rebate,:currency,:key) ON CONFLICT(tenant_id,agreement_id,supplier_invoice_id) DO NOTHING RETURNING id,rebate_minor::text AS \"rebateMinor\",status",{replacements:{tenantId,agreementId:input.agreementId,invoiceId:input.invoiceId,base:base.toString(),quantity,rebate:rebate.toString(),currency:String(a.currency_code).trim(),key},type:QueryTypes.SELECT,transaction:tx});
  if(!rows2.length){const prior=await sequelize.query<any>("SELECT id,rebate_minor::text AS \"rebateMinor\",status FROM procurement.supplier_rebate_accruals WHERE tenant_id=:tenantId AND agreement_id=:agreementId AND supplier_invoice_id=:invoiceId",{replacements:{tenantId,agreementId:input.agreementId,invoiceId:input.invoiceId},type:QueryTypes.SELECT,transaction:tx});return {...prior[0],replayed:true};}
  return {...rows2[0],replayed:false};
 });
}
export async function listSupplierRebateAccruals(tenantId:string,supplierId:string){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>("SELECT r.id,r.agreement_id AS \"agreementId\",r.supplier_invoice_id AS \"invoiceId\",r.eligible_base_minor::text AS \"eligibleBaseMinor\",r.eligible_quantity::text AS \"eligibleQuantity\",r.rebate_minor::text AS \"rebateMinor\",r.currency_code AS \"currencyCode\",r.status,r.created_at AS \"createdAt\" FROM procurement.supplier_rebate_accruals r JOIN procurement.supplier_rebate_agreements a ON a.id=r.agreement_id AND a.tenant_id=r.tenant_id WHERE r.tenant_id=:tenantId AND a.supplier_id=:supplierId ORDER BY r.created_at DESC",{replacements:{tenantId,supplierId},type:QueryTypes.SELECT,transaction:tx}));
}

export async function activateSupplierRebateAgreement(tenantId:string,agreementId:string,actorUserId:string){
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>("UPDATE procurement.supplier_rebate_agreements SET status='active',updated_at=now() WHERE tenant_id=:tenantId AND id=:id AND status='draft' AND effective_from<=CURRENT_DATE AND (effective_to IS NULL OR effective_to>=CURRENT_DATE) RETURNING id,agreement_code AS \"agreementCode\",status",{replacements:{tenantId,id:agreementId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)fail("SUPPLIER_REBATE_AGREEMENT_NOT_ACTIVATABLE");
  return rows[0];
 });
}

export async function transitionSupplierDeliveryBooking(tenantId:string,input:{bookingId:string;status:"confirmed"|"arrived"|"received"|"cancelled";actorUserId:string}){
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>("SELECT id,status FROM procurement.supplier_delivery_bookings WHERE tenant_id=:tenantId AND id=:id FOR UPDATE",{replacements:{tenantId,id:input.bookingId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)fail("SUPPLIER_DELIVERY_BOOKING_NOT_FOUND",404);
  const current=rows[0].status,allowed:Record<string,string[]>={booked:["confirmed","cancelled"],confirmed:["arrived","cancelled"],arrived:["received"]};
  if(!allowed[current]?.includes(input.status))fail("SUPPLIER_DELIVERY_BOOKING_TRANSITION_INVALID");
  const updated=await sequelize.query<any>("UPDATE procurement.supplier_delivery_bookings SET status=:status,updated_at=now() WHERE tenant_id=:tenantId AND id=:id RETURNING id,status,updated_at AS \"updatedAt\"",{replacements:{tenantId,id:input.bookingId,status:input.status},type:QueryTypes.SELECT,transaction:tx});
  return updated[0];
 });
}
export async function listSupplierPortalDeliveryWindows(tenantId:string,userId:string,purchaseOrderId:string){
 const rows=await withTenantTransaction(tenantId,tx=>sequelize.query<any>("SELECT po.supplier_id,po.warehouse_id FROM procurement.purchase_orders po WHERE po.id=:purchaseOrderId AND po.tenant_id=:tenantId AND po.status IN ('approved','submitted','partially_received') AND EXISTS(SELECT 1 FROM procurement.supplier_contacts sc JOIN identity.users u ON lower(trim(u.email))=lower(trim(sc.email)) WHERE sc.supplier_id=po.supplier_id AND sc.tenant_id=po.tenant_id AND sc.status='active' AND u.id=:userId AND u.status='active')",{replacements:{tenantId,userId,purchaseOrderId},type:QueryTypes.SELECT,transaction:tx}));
 if(!rows.length)fail("SUPPLIER_PORTAL_PURCHASE_ORDER_NOT_FOUND",404);
 return listSupplierDeliveryWindows(tenantId,rows[0].supplier_id);
}
export async function bookSupplierPortalDelivery(tenantId:string,userId:string,input:{purchaseOrderId:string;windowId:string;scheduledStart:string;scheduledEnd:string;idempotencyKey:string;reference?:string|null;notes?:string|null}){
 const rows=await withTenantTransaction(tenantId,tx=>sequelize.query<any>("SELECT po.supplier_id,po.warehouse_id FROM procurement.purchase_orders po WHERE po.id=:purchaseOrderId AND po.tenant_id=:tenantId AND po.status IN ('approved','submitted','partially_received') AND EXISTS(SELECT 1 FROM procurement.supplier_contacts sc JOIN identity.users u ON lower(trim(u.email))=lower(trim(sc.email)) WHERE sc.supplier_id=po.supplier_id AND sc.tenant_id=po.tenant_id AND sc.status='active' AND u.id=:userId AND u.status='active')",{replacements:{tenantId,userId,purchaseOrderId:input.purchaseOrderId},type:QueryTypes.SELECT,transaction:tx}));
 if(!rows.length)fail("SUPPLIER_PORTAL_PURCHASE_ORDER_NOT_FOUND",404);
 return bookSupplierDelivery(tenantId,{...input,actorUserId:userId});
}
