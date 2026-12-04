import {createHash} from "node:crypto";
import {QueryTypes} from "sequelize";
import {sequelize} from "../db/index.js";
import {withTenantTransaction} from "../tenancy/context.js";
import {createJournalInTransaction} from "./service.js";
import {calculateSupplierInvoiceMatch,decimalMajorToMinor} from "./calculations.js";
const fail=(code:string,statusCode=409):never=>{throw Object.assign(new Error(code),{statusCode});};
const hash=(v:unknown)=>createHash("sha256").update(JSON.stringify(v)).digest("hex");
const milliAny=(v:string)=>{if(!/^\d{1,12}(\.\d{1,3})?$/.test(v))fail("INVALID_COST_QUANTITY",400);const [w,f=""]=v.split(".");return BigInt(w)*1000n+BigInt((f+"000").slice(0,3));};
const milli=(v:string)=>{const q=milliAny(v);if(q<=0n)fail("INVALID_COST_QUANTITY",400);return q;};
const rounded=(amount:bigint,quantityMilli:bigint)=>((amount*quantityMilli+500n)/1000n);
async function convertToFunctional(tx:any,tenantId:string,amount:string,base:string,date:string){
 const rows=await sequelize.query<any>("SELECT functional_currency_code FROM finance.tenant_settings WHERE tenant_id=:tenantId",{replacements:{tenantId},type:QueryTypes.SELECT,transaction:tx});
 if(!rows.length)fail("FINANCE_NOT_INITIALIZED",409);const quote=String(rows[0].functional_currency_code).trim();
 if(base===quote)return amount;
 const rates=await sequelize.query<any>("SELECT rate::text FROM finance.exchange_rates WHERE tenant_id=:tenantId AND base_currency_code=:base AND quote_currency_code=:quote AND effective_on<=:date::date ORDER BY effective_on DESC LIMIT 1",{replacements:{tenantId,base,quote,date},type:QueryTypes.SELECT,transaction:tx});
 if(!rates.length)fail("EXCHANGE_RATE_NOT_FOUND_FOR_DATE",409);
 const [w,f=""]=String(rates[0].rate).split("."),den=10n**BigInt(f.length),num=BigInt(w)*den+BigInt(f||"0");
 const value=BigInt(amount),sign=value<0n?-1n:1n,absolute=value<0n?-value:value;return (sign*((absolute*num+den/2n)/den)).toString();
}
export async function seedOpeningStockCosts(tenantId:string,userId:string,input:{documentReference:string;asOfDate:string;currencyCode:string;lines:{layerType:"stock"|"batch";warehouseId:string;locationId:string;variantId:string;batchId?:string|null;quantity:string;unitCostMinor:string}[]}){
 if(!input.lines.length||input.lines.length>5000)fail("OPENING_COST_LINES_REQUIRED",400);
 const payloadHash=hash(input);
 return withTenantTransaction(tenantId,async tx=>{
  const prior=await sequelize.query<any>("SELECT id,payload_hash,total_value_minor::text FROM inventory.opening_cost_documents WHERE tenant_id=:tenantId AND document_reference=:ref",{replacements:{tenantId,ref:input.documentReference},type:QueryTypes.SELECT,transaction:tx});
  if(prior.length){if(prior[0].payload_hash!==payloadHash)fail("OPENING_COST_REFERENCE_CONFLICT",409);return {id:prior[0].id,replayed:true,totalValueMinor:prior[0].total_value_minor};}
  const settings=await sequelize.query<any>("SELECT functional_currency_code FROM finance.tenant_settings WHERE tenant_id=:tenantId",{replacements:{tenantId},type:QueryTypes.SELECT,transaction:tx});
  if(!settings.length)fail("FINANCE_NOT_INITIALIZED",409);
  const seen=new Set<string>();let total=0n;const prepared:any[]=[];
  for(const line of input.lines){
   const q=milli(line.quantity),unit=BigInt(line.unitCostMinor);if(unit<0n||!/^\d{1,14}$/.test(line.unitCostMinor))fail("INVALID_OPENING_UNIT_COST",400);
   const key=[line.layerType,line.warehouseId,line.locationId,line.variantId,line.batchId??""].join(":");if(seen.has(key))fail("DUPLICATE_OPENING_COST_LAYER",400);seen.add(key);
   const stock= line.layerType==="batch"
    ? await sequelize.query<any>("SELECT on_hand::text FROM inventory.batch_stock_balances WHERE tenant_id=:tenantId AND batch_id=:batchId AND warehouse_id=:warehouseId AND location_id=:locationId AND variant_id=:variantId FOR UPDATE",{replacements:{tenantId,...line},type:QueryTypes.SELECT,transaction:tx})
    : await sequelize.query<any>("SELECT on_hand::text FROM inventory.stock_balances WHERE tenant_id=:tenantId AND warehouse_id=:warehouseId AND location_id=:locationId AND variant_id=:variantId FOR UPDATE",{replacements:{tenantId,...line},type:QueryTypes.SELECT,transaction:tx});
   if(!stock.length)fail("OPENING_COST_STOCK_POSITION_NOT_FOUND",409);
   if(line.layerType==="batch"&&!line.batchId)fail("OPENING_BATCH_ID_REQUIRED",400);
   const existing=line.layerType==="batch"
    ? await sequelize.query<any>("SELECT COALESCE(SUM(remaining_quantity),0)::text AS costed_quantity,COUNT(DISTINCT currency_code)::int AS currency_count,MIN(currency_code) AS currency_code FROM inventory.batch_cost_layers WHERE tenant_id=:tenantId AND batch_id=:batchId AND warehouse_id=:warehouseId AND location_id=:locationId AND variant_id=:variantId AND remaining_quantity>0",{replacements:{tenantId,...line},type:QueryTypes.SELECT,transaction:tx})
    : await sequelize.query<any>("SELECT COALESCE(SUM(remaining_quantity),0)::text AS costed_quantity,COUNT(DISTINCT currency_code)::int AS currency_count,MIN(currency_code) AS currency_code FROM inventory.stock_cost_layers WHERE tenant_id=:tenantId AND warehouse_id=:warehouseId AND location_id=:locationId AND variant_id=:variantId AND remaining_quantity>0",{replacements:{tenantId,...line},type:QueryTypes.SELECT,transaction:tx});
   const onHand=milli(String(stock[0].on_hand)),costed=milli(String(existing[0].costed_quantity??"0")),missing=onHand-costed;
   if(costed>onHand)fail("OPENING_COST_EXISTING_LAYERS_EXCEED_ON_HAND",409);
   if(Number(existing[0].currency_count)>1)fail("OPENING_COST_MIXED_CURRENCY_REQUIRES_REVIEW",409);
   if(existing[0].currency_code&&String(existing[0].currency_code).trim()!==input.currencyCode)fail("OPENING_COST_EXISTING_LAYER_CURRENCY_MISMATCH",409);
   if(missing<=0n)fail("OPENING_COST_POSITION_ALREADY_FULLY_COSTED",409);
   if(q!==missing)fail("OPENING_COST_QUANTITY_MUST_MATCH_UNCOSTED_ON_HAND",409);
   const value=rounded(unit,q);total+=value;prepared.push({...line,value:value.toString()});
  }
  const doc=await sequelize.query<any>("INSERT INTO inventory.opening_cost_documents(tenant_id,document_reference,currency_code,total_value_minor,payload_hash,created_by) VALUES(:tenantId,:ref,:currency,:total,:hash,:userId) RETURNING id",{replacements:{tenantId,ref:input.documentReference,currency:input.currencyCode,total:total.toString(),hash:payloadHash,userId},type:QueryTypes.SELECT,transaction:tx});
  for(const l of prepared){
   const table=l.layerType==="batch"?"inventory.batch_cost_layers":"inventory.stock_cost_layers";
   const cols=l.layerType==="batch"?"tenant_id,batch_id,warehouse_id,location_id,variant_id,source_type,source_id,received_quantity,remaining_quantity,unit_cost_minor,currency_code,created_by":"tenant_id,warehouse_id,location_id,variant_id,source_type,source_id,received_quantity,remaining_quantity,unit_cost_minor,currency_code,created_by";
   const vals=l.layerType==="batch"?":tenantId,:batchId,:warehouseId,:locationId,:variantId,'opening_balance',:sourceId,:quantity,:quantity,:unit,:currency,:userId":":tenantId,:warehouseId,:locationId,:variantId,'opening_balance',:sourceId,:quantity,:quantity,:unit,:currency,:userId";
   await sequelize.query("INSERT INTO "+table+"("+cols+") VALUES("+vals+")",{replacements:{tenantId,...l,sourceId:doc[0].id,unit:l.unitCostMinor,currency:input.currencyCode,userId},transaction:tx});
  }
  if(total>0n){
   const wh=await sequelize.query<any>("SELECT DISTINCT store_id FROM store.warehouses WHERE tenant_id=:tenantId AND id IN (:ids)",{replacements:{tenantId,ids:[...new Set(prepared.map(x=>x.warehouseId))]},type:QueryTypes.SELECT,transaction:tx});
   if(wh.length!==1)fail("OPENING_COST_SINGLE_STORE_REQUIRED",409);
   const functional=await convertToFunctional(tx,tenantId,total.toString(),input.currencyCode,input.asOfDate);
   const entry=await createJournalInTransaction(tx,tenantId,userId,{entryDate:input.asOfDate,description:"Opening inventory cost "+input.documentReference,reference:input.documentReference,sourceType:"opening_stock_cost",sourceId:doc[0].id,currencyCode:String(settings[0].functional_currency_code).trim(),lines:[{accountCode:"1200",storeId:wh[0].store_id,debitMinor:functional,creditMinor:"0",description:"Opening inventory value"},{accountCode:"3100",storeId:wh[0].store_id,debitMinor:"0",creditMinor:functional,description:"Opening inventory equity"}],post:true});
   return {id:doc[0].id,replayed:false,totalValueMinor:total.toString(),functionalValueMinor:functional,journal:entry};
  }
  return {id:doc[0].id,replayed:false,totalValueMinor:total.toString(),journal:null};
 });
}
export async function createLandedCost(tenantId:string,userId:string,input:{documentReference:string;sourceSupplierInvoiceId?:string|null;currencyCode:string;effectiveDate:string;totalMinor:string;allocations:{layerType:"stock"|"batch";costLayerId:string;amountMinor:string}[]}){
 if(!/^\d{1,14}$/.test(input.totalMinor)||BigInt(input.totalMinor)<=0n||!input.allocations.length)fail("INVALID_LANDED_COST",400);
 if(input.allocations.reduce((a,x)=>a+BigInt(x.amountMinor),0n)!==BigInt(input.totalMinor))fail("LANDED_COST_ALLOCATION_TOTAL_MISMATCH",400);
 return withTenantTransaction(tenantId,async tx=>{
  const prior=await sequelize.query<any>("SELECT id,total_minor::text,payload_hash FROM inventory.cost_adjustment_documents WHERE tenant_id=:tenantId AND document_reference=:ref",{replacements:{tenantId,ref:input.documentReference},type:QueryTypes.SELECT,transaction:tx});
  const payloadHash=hash(input);if(prior.length){if(prior[0].payload_hash!==payloadHash)fail("LANDED_COST_REFERENCE_CONFLICT",409);return{id:prior[0].id,replayed:true};}
  const settings=await sequelize.query<any>("SELECT functional_currency_code FROM finance.tenant_settings WHERE tenant_id=:tenantId",{replacements:{tenantId},type:QueryTypes.SELECT,transaction:tx});
  if(!settings.length)fail("FINANCE_NOT_INITIALIZED",409);
  if(input.sourceSupplierInvoiceId){const inv=await sequelize.query<any>("SELECT id,status,currency_code FROM finance.supplier_invoices WHERE tenant_id=:tenantId AND id=:id",{replacements:{tenantId,id:input.sourceSupplierInvoiceId},type:QueryTypes.SELECT,transaction:tx});if(!inv.length||inv[0].status!=="posted"||String(inv[0].currency_code).trim()!==input.currencyCode)fail("POSTED_SUPPLIER_INVOICE_CURRENCY_MISMATCH",409);}
  const seen=new Set<string>(),rows:any[]=[];
  for(const a of input.allocations){
   if(!/^\d{1,14}$/.test(a.amountMinor)||BigInt(a.amountMinor)<=0n)fail("INVALID_LANDED_COST_ALLOCATION",400);
   const key=a.layerType+":"+a.costLayerId;if(seen.has(key))fail("DUPLICATE_LANDED_COST_LAYER",400);seen.add(key);
   const table=a.layerType==="batch"?"inventory.batch_cost_layers":"inventory.stock_cost_layers";
   const layer=await sequelize.query<any>("SELECT id,remaining_quantity::text,currency_code,warehouse_id FROM "+table+" WHERE tenant_id=:tenantId AND id=:id FOR UPDATE",{replacements:{tenantId,id:a.costLayerId},type:QueryTypes.SELECT,transaction:tx});
   if(!layer.length||Number(layer[0].remaining_quantity)<=0||String(layer[0].currency_code).trim()!==input.currencyCode)fail("LANDED_COST_LAYER_NOT_ELIGIBLE",409);
   rows.push({...a,warehouseId:layer[0].warehouse_id});
  }
  const doc=await sequelize.query<any>("INSERT INTO inventory.cost_adjustment_documents(tenant_id,document_reference,source_type,source_supplier_invoice_id,currency_code,total_minor,payload_hash,created_by) VALUES(:tenantId,:ref,'landed_cost',:invoice,:currency,:total,:payloadHash,:userId) RETURNING id",{replacements:{tenantId,ref:input.documentReference,invoice:input.sourceSupplierInvoiceId??null,currency:input.currencyCode,total:input.totalMinor,payloadHash,userId},type:QueryTypes.SELECT,transaction:tx});
  for(const a of rows)await sequelize.query("INSERT INTO inventory.cost_layer_adjustments(tenant_id,document_id,layer_type,stock_cost_layer_id,batch_cost_layer_id,original_value_minor,remaining_value_minor) VALUES(:tenantId,:doc,:type,:stock,:batch,:amount,:amount)",{replacements:{tenantId,doc:doc[0].id,type:a.layerType,stock:a.layerType==="stock"?a.costLayerId:null,batch:a.layerType==="batch"?a.costLayerId:null,amount:a.amountMinor},transaction:tx});
  const functional=await convertToFunctional(tx,tenantId,input.totalMinor,input.currencyCode,input.effectiveDate);
  const warehouses=[...new Set(rows.map(x=>x.warehouseId))];
  const wh=await sequelize.query<any>("SELECT DISTINCT store_id FROM store.warehouses WHERE tenant_id=:tenantId AND id IN (:ids)",{replacements:{tenantId,ids:warehouses},type:QueryTypes.SELECT,transaction:tx});
  if(wh.length!==1)fail("LANDED_COST_SINGLE_STORE_REQUIRED",409);
  const journal=await createJournalInTransaction(tx,tenantId,userId,{entryDate:input.effectiveDate,description:"Landed cost "+input.documentReference,reference:input.documentReference,sourceType:"landed_cost",sourceId:doc[0].id,currencyCode:String(settings[0].functional_currency_code).trim(),lines:[{accountCode:"1200",storeId:wh[0].store_id,debitMinor:functional,creditMinor:"0",description:"Capitalize landed cost"},{accountCode:"5100",storeId:wh[0].store_id,debitMinor:"0",creditMinor:functional,description:"Reclassify landed cost from purchases"}],post:true});
  return{id:doc[0].id,replayed:false,totalMinor:input.totalMinor,functionalMinor:functional,journal};
 });
}
export async function listCostAdjustments(tenantId:string){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>("SELECT d.id,d.document_reference AS document_reference,d.source_type,d.currency_code,d.total_minor::text,d.status,d.created_at,COUNT(a.id)::int allocation_count FROM inventory.cost_adjustment_documents d LEFT JOIN inventory.cost_layer_adjustments a ON a.document_id=d.id AND a.tenant_id=d.tenant_id WHERE d.tenant_id=:tenantId GROUP BY d.id ORDER BY d.created_at DESC LIMIT 200",{replacements:{tenantId},type:QueryTypes.SELECT,transaction:tx}));
}
export async function matchSupplierInvoiceLineToPurchaseOrder(tenantId:string,userId:string,input:{invoiceId:string;invoiceLineId:string;purchaseOrderLineId:string;quantity:string;invoiceUnitPriceMinor:string}){
 const q=milli(input.quantity);
 if(!/^\\d{1,14}$/.test(input.invoiceUnitPriceMinor))fail("INVALID_INVOICE_UNIT_PRICE",400);
 const invoicePrice=BigInt(input.invoiceUnitPriceMinor);
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT i.id invoice_id,i.supplier_id,i.currency_code,i.status,
   l.id line_id,l.taxable_minor::text taxable_minor,l.purchase_order_line_id,
   l.matched_quantity::text matched_quantity,l.invoice_unit_price_minor::text invoice_unit_price_minor,
   l.variance_minor::text variance_minor,l.variance_status
   FROM finance.supplier_invoices i JOIN finance.supplier_invoice_lines l
    ON l.invoice_id=i.id AND l.tenant_id=i.tenant_id
   WHERE i.tenant_id=:tenantId AND i.id=:invoiceId AND l.id=:lineId
   FOR UPDATE OF i,l`,
   {replacements:{tenantId,invoiceId:input.invoiceId,lineId:input.invoiceLineId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length||rows[0].status!=="posted")fail("POSTED_SUPPLIER_INVOICE_LINE_REQUIRED",404);
  const po=await sequelize.query<any>(`SELECT l.id,l.unit_price::text unit_price,
   l.received_quantity::text received_quantity,l.variant_id,p.supplier_id,p.currency_code,p.warehouse_id
   FROM procurement.purchase_order_lines l JOIN procurement.purchase_orders p
    ON p.id=l.purchase_order_id AND p.tenant_id=l.tenant_id
   WHERE l.tenant_id=:tenantId AND l.id=:id
    AND p.status IN ('approved','submitted','partially_received','received')
   FOR UPDATE OF l,p`,
   {replacements:{tenantId,id:input.purchaseOrderLineId},type:QueryTypes.SELECT,transaction:tx});
  if(!po.length||po[0].supplier_id!==rows[0].supplier_id||
    String(po[0].currency_code).trim()!==String(rows[0].currency_code).trim())
   fail("SUPPLIER_PO_INVOICE_MISMATCH",409);
  if(rows[0].purchase_order_line_id){
   const same=rows[0].purchase_order_line_id===input.purchaseOrderLineId&&
    milli(String(rows[0].matched_quantity))===q&&
    BigInt(rows[0].invoice_unit_price_minor)===invoicePrice;
   if(same)return {id:rows[0].line_id,varianceMinor:String(rows[0].variance_minor),
    varianceStatus:rows[0].variance_status,replayed:true};
   fail("SUPPLIER_INVOICE_LINE_ALREADY_MATCHED",409);
  }
  const used=await sequelize.query<any>(`SELECT COALESCE(SUM(matched_quantity),0)::numeric(18,3)::text quantity
   FROM finance.supplier_invoice_lines WHERE tenant_id=:tenantId
    AND purchase_order_line_id=:poLine AND id<>:lineId`,
   {replacements:{tenantId,poLine:input.purchaseOrderLineId,lineId:input.invoiceLineId},type:QueryTypes.SELECT,transaction:tx});
  const usedMilli=milli(String(used[0].quantity));
  const receivedMilli=milli(String(po[0].received_quantity));
  if(q+usedMilli>receivedMilli)fail("INVOICE_MATCH_EXCEEDS_RECEIVED_QUANTITY",409);
  const poPrice=decimalMajorToMinor(String(po[0].unit_price));
  const computed=calculateSupplierInvoiceMatch(q,invoicePrice,poPrice);
  if(BigInt(computed.invoiceLineValueMinor)!==BigInt(rows[0].taxable_minor))
   fail("INVOICE_LINE_VALUE_DOES_NOT_MATCH_QUANTITY_PRICE",409);
  const updated=await sequelize.query<any>(`UPDATE finance.supplier_invoice_lines SET
   purchase_order_line_id=:poLine,matched_quantity=:quantity,po_unit_price_minor=:poPrice,
   invoice_unit_price_minor=:invoicePrice,variance_minor=:variance,variance_status='matched'
   WHERE tenant_id=:tenantId AND id=:lineId AND purchase_order_line_id IS NULL
   RETURNING id,variance_minor::text variance_minor,variance_status`,
   {replacements:{tenantId,poLine:input.purchaseOrderLineId,quantity:input.quantity,
    poPrice:poPrice.toString(),invoicePrice:invoicePrice.toString(),variance:computed.varianceMinor,
    lineId:input.invoiceLineId},type:QueryTypes.SELECT,transaction:tx});
  if(!updated.length)fail("SUPPLIER_INVOICE_LINE_MATCH_RACE",409);
  if(BigInt(computed.varianceMinor)!==0n)await sequelize.query("INSERT INTO finance.supplier_invoice_match_exceptions(tenant_id,invoice_id,invoice_line_id,match_type,source_match_id,po_line_id,currency_code,variance_minor,status,opened_by) VALUES(:tenantId,:invoiceId,:lineId,'purchase_order',:sourceId,:poLine,:currency,:variance,'pending_review',:userId) ON CONFLICT(tenant_id,match_type,source_match_id) DO NOTHING",{replacements:{tenantId,invoiceId:input.invoiceId,lineId:input.invoiceLineId,sourceId:input.invoiceLineId,poLine:input.purchaseOrderLineId,currency:rows[0].currency_code,variance:computed.varianceMinor,userId},transaction:tx});
  return {...updated[0],replayed:false};
 });
}

export async function listSupplierInvoiceCostVariances(tenantId:string){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>("SELECT l.id AS invoice_line_id,i.invoice_number,i.invoice_date,i.currency_code,l.description,l.matched_quantity::text,l.po_unit_price_minor::text,l.invoice_unit_price_minor::text,l.variance_minor::text,l.variance_status,l.purchase_order_line_id FROM finance.supplier_invoice_lines l JOIN finance.supplier_invoices i ON i.id=l.invoice_id AND i.tenant_id=l.tenant_id WHERE l.tenant_id=:tenantId AND l.purchase_order_line_id IS NOT NULL ORDER BY i.invoice_date DESC LIMIT 200",{replacements:{tenantId},type:QueryTypes.SELECT,transaction:tx}));
}

export async function applySupplierInvoiceCostVariance(tenantId:string,userId:string,invoiceLineId:string){
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>("SELECT i.id invoice_id,i.invoice_number,i.invoice_date::text invoice_date,i.currency_code,i.functional_currency_code,i.exchange_rate::text exchange_rate,i.status invoice_status,l.id line_id,l.variance_minor::text variance_minor,l.variance_status,l.purchase_order_line_id,l.account_id,a.code account_code,a.account_type,p.id po_line_id,p.received_quantity::text received_quantity,po.warehouse_id,po.currency_code po_currency FROM finance.supplier_invoice_lines l JOIN finance.supplier_invoices i ON i.id=l.invoice_id AND i.tenant_id=l.tenant_id JOIN finance.accounts a ON a.id=l.account_id AND a.tenant_id=l.tenant_id JOIN procurement.purchase_order_lines p ON p.id=l.purchase_order_line_id AND p.tenant_id=l.tenant_id JOIN procurement.purchase_orders po ON po.id=p.purchase_order_id AND po.tenant_id=p.tenant_id WHERE l.tenant_id=:tenantId AND l.id=:lineId FOR UPDATE OF l,i,p",{replacements:{tenantId,lineId:invoiceLineId},type:QueryTypes.SELECT,transaction:tx});
  const r=rows[0];if(!r||r.invoice_status!=="posted"||r.variance_status!=="matched")fail("MATCHED_POSTED_INVOICE_LINE_REQUIRED",409);if(r.account_type!=="expense")fail("SUPPLIER_VARIANCE_REQUIRES_EXPENSE_ACCOUNT",409);
  const exceptionRows=await sequelize.query<any>("SELECT status FROM finance.supplier_invoice_match_exceptions WHERE tenant_id=:tenantId AND invoice_line_id=:lineId AND variance_minor<>0",{replacements:{tenantId,lineId:invoiceLineId},type:QueryTypes.SELECT,transaction:tx});
  if(exceptionRows.some(x=>x.status!=="accepted"))fail("SUPPLIER_INVOICE_MATCH_EXCEPTION_REVIEW_REQUIRED",409);
  const prior=await sequelize.query<any>("SELECT id,journal_number FROM finance.journal_entries WHERE tenant_id=:tenantId AND source_type='supplier_invoice_variance' AND source_id=:sourceId",{replacements:{tenantId,sourceId:invoiceLineId},type:QueryTypes.SELECT,transaction:tx});
  if(prior.length)return{replayed:true,journal:prior[0]};
  const variance=BigInt(r.variance_minor);if(variance===0n){await sequelize.query("UPDATE finance.supplier_invoice_lines SET variance_status='applied' WHERE tenant_id=:tenantId AND id=:lineId",{replacements:{tenantId,lineId:invoiceLineId},transaction:tx});return{replayed:false,varianceMinor:"0",journal:null};}
  await sequelize.query("SELECT pg_advisory_xact_lock(hashtext(:lockKey))",{replacements:{lockKey:tenantId+":"+r.po_line_id},transaction:tx});
  const layers=await sequelize.query<any>("SELECT 'stock'::text layer_type,cl.id,cl.remaining_quantity::text remaining_quantity,cl.unit_cost_minor::text unit_cost_minor,cl.currency_code,cl.warehouse_id FROM inventory.stock_cost_layers cl JOIN inventory.stock_movements m ON m.id::text=cl.source_id AND m.tenant_id=cl.tenant_id JOIN warehouse_ops.receipt_lines rl ON rl.id::text=m.reference_id AND rl.tenant_id=m.tenant_id WHERE cl.tenant_id=:tenantId AND rl.purchase_order_line_id=:poLine AND m.reference_type='grn_line' AND cl.remaining_quantity>0 UNION ALL SELECT 'batch'::text,cl.id,cl.remaining_quantity::text,cl.unit_cost_minor::text,cl.currency_code,cl.warehouse_id FROM inventory.batch_cost_layers cl JOIN inventory.stock_movements m ON m.id::text=cl.source_id AND m.tenant_id=cl.tenant_id JOIN warehouse_ops.receipt_lines rl ON rl.id::text=m.reference_id AND rl.tenant_id=m.tenant_id WHERE cl.tenant_id=:tenantId AND rl.purchase_order_line_id=:poLine AND m.reference_type='grn_line' AND cl.remaining_quantity>0 ORDER BY warehouse_id,id",{replacements:{tenantId,poLine:r.po_line_id},type:QueryTypes.SELECT,transaction:tx});
  const received=milli(String(r.received_quantity));let remaining=0n;for(const l of layers)remaining+=milli(String(l.remaining_quantity));
  if(remaining>received)fail("COST_LAYER_QUANTITY_EXCEEDS_PO_RECEIPT",409);
  const functionalVariance=BigInt(await convertToFunctional(tx,tenantId,variance.toString(),String(r.currency_code).trim(),String(r.invoice_date).slice(0,10)));if(functionalVariance===0n)fail("FX_VARIANCE_ROUNDS_TO_ZERO",409);
  const remainingVariance=received===0n?0n:(variance*remaining+(variance>=0n?received/2n:-received/2n))/received;
  const consumedVariance=variance-remainingVariance;
  let documentId:string|null=null;
  if(remainingVariance!==0n&&remaining>0n){
   const doc=await sequelize.query<any>("INSERT INTO inventory.cost_adjustment_documents(tenant_id,document_reference,source_type,source_supplier_invoice_id,currency_code,total_minor,created_by) VALUES(:tenantId,:ref,'supplier_invoice_variance',:invoice,:currency,:total,:userId) RETURNING id",{replacements:{tenantId,ref:"SIVAR-"+invoiceLineId,invoice:r.invoice_id,currency:r.currency_code,total:remainingVariance.toString(),userId},type:QueryTypes.SELECT,transaction:tx});
   documentId=doc[0].id;let allocated=0n;
   for(let i=0;i<layers.length;i++){
    const l=layers[i],qty=milli(String(l.remaining_quantity));
    const amount=i===layers.length-1?remainingVariance-allocated:(remainingVariance*qty+(remainingVariance>=0n?remaining/2n:-remaining/2n))/remaining;
    allocated+=amount;if(amount===0n)continue;
    const table=l.layer_type==="stock"?"inventory.stock_cost_layers":"inventory.batch_cost_layers";
    const adj=await sequelize.query<any>("SELECT COALESCE(SUM(remaining_value_minor),0)::text amount FROM inventory.cost_layer_adjustments WHERE tenant_id=:tenantId AND "+(l.layer_type==="stock"?"stock_cost_layer_id":"batch_cost_layer_id")+"=:id",{replacements:{tenantId,id:l.id},type:QueryTypes.SELECT,transaction:tx});
    const base=(BigInt(l.unit_cost_minor)*qty+500n)/1000n,existing=BigInt(adj[0].amount);
    if(amount<0n&&-amount>base+existing)fail("NEGATIVE_VARIANCE_EXCEEDS_REMAINING_LAYER_VALUE",409);
    await sequelize.query("INSERT INTO inventory.cost_layer_adjustments(tenant_id,document_id,layer_type,stock_cost_layer_id,batch_cost_layer_id,original_value_minor,remaining_value_minor) VALUES(:tenantId,:doc,:type,:stock,:batch,:amount,:amount)",{replacements:{tenantId,doc:documentId,type:l.layer_type,stock:l.layer_type==="stock"?l.id:null,batch:l.layer_type==="batch"?l.id:null,amount:amount.toString()},transaction:tx});
   }
  }
  const functionalRemaining=received===0n?0n:(functionalVariance*remaining+(functionalVariance>=0n?received/2n:-received/2n))/received;
  const functionalConsumed=functionalVariance-functionalRemaining,lines:any[]=[];
  if(functionalVariance>0n){
   if(functionalRemaining>0n)lines.push({accountCode:"1200",storeId:null,warehouseId:r.warehouse_id,debitMinor:functionalRemaining.toString(),creditMinor:"0",description:"Supplier price variance capitalized to remaining inventory"});
   if(functionalConsumed>0n)lines.push({accountCode:"5000",storeId:null,warehouseId:r.warehouse_id,debitMinor:functionalConsumed.toString(),creditMinor:"0",description:"Supplier price variance for consumed stock"});
   lines.push({accountCode:r.account_code,debitMinor:"0",creditMinor:functionalVariance.toString(),description:"Reclassify supplier invoice price variance"});
  }else{
   lines.push({accountCode:r.account_code,debitMinor:(-functionalVariance).toString(),creditMinor:"0",description:"Supplier invoice price variance adjustment"});
   if(functionalRemaining<0n)lines.push({accountCode:"1200",storeId:null,warehouseId:r.warehouse_id,debitMinor:"0",creditMinor:(-functionalRemaining).toString(),description:"Reduce remaining inventory carrying value"});
   if(functionalConsumed<0n)lines.push({accountCode:"5000",storeId:null,warehouseId:r.warehouse_id,debitMinor:"0",creditMinor:(-functionalConsumed).toString(),description:"Reduce cost of consumed stock"});
  }
  const store=await sequelize.query<any>("SELECT store_id FROM store.warehouses WHERE tenant_id=:tenantId AND id=:warehouseId",{replacements:{tenantId,warehouseId:r.warehouse_id},type:QueryTypes.SELECT,transaction:tx});
  for(const l of lines)l.storeId=store[0]?.store_id??null;
  const journal=await createJournalInTransaction(tx,tenantId,userId,{entryDate:String(r.invoice_date).slice(0,10),description:"Supplier invoice price variance "+r.invoice_number,reference:invoiceLineId,sourceType:"supplier_invoice_variance",sourceId:invoiceLineId,currencyCode:String(r.functional_currency_code).trim(),lines,post:true});
  await sequelize.query("UPDATE finance.supplier_invoice_lines SET variance_status='applied' WHERE tenant_id=:tenantId AND id=:lineId",{replacements:{tenantId,lineId:invoiceLineId},transaction:tx});
  return{replayed:false,varianceMinor:variance.toString(),functionalVarianceMinor:functionalVariance.toString(),remainingVarianceMinor:remainingVariance.toString(),consumedVarianceMinor:consumedVariance.toString(),costAdjustmentDocumentId:documentId,journal};
 });
}


async function syncSupplierInvoiceGrnLineMatch(tx:any,tenantId:string,invoiceLineId:string){
 const line=await sequelize.query<any>("SELECT invoice_quantity::text AS quantity FROM finance.supplier_invoice_lines WHERE tenant_id=:tenantId AND id=:lineId FOR UPDATE",{replacements:{tenantId,lineId:invoiceLineId},type:QueryTypes.SELECT,transaction:tx});
 if(!line.length||!line[0].quantity)return;
 const rows=await sequelize.query<any>("SELECT count(*)::int AS match_count,COALESCE(sum(m.matched_quantity),0)::numeric(18,3)::text AS matched_quantity,min(m.po_line_id::text) AS min_po,max(m.po_line_id::text) AS max_po,min(m.po_unit_price_minor::numeric)::text AS min_po_price,max(m.po_unit_price_minor::numeric)::text AS max_po_price,min(m.invoice_unit_price_minor::numeric)::text AS min_invoice_price,max(m.invoice_unit_price_minor::numeric)::text AS max_invoice_price,COALESCE(sum(m.variance_minor),0)::text AS variance_minor,count(*) FILTER(WHERE m.status='price_discrepancy' AND COALESCE(e.status,'pending_review')<>'accepted')::int AS unresolved FROM procurement.supplier_invoice_receipt_matches m LEFT JOIN finance.supplier_invoice_match_exceptions e ON e.tenant_id=m.tenant_id AND e.match_type='grn' AND e.source_match_id=m.id WHERE m.tenant_id=:tenantId AND m.invoice_line_id=:lineId",{replacements:{tenantId,lineId:invoiceLineId},type:QueryTypes.SELECT,transaction:tx});
 const x=rows[0];if(!x.match_count||Number(x.unresolved)>0||x.min_po!==x.max_po||x.min_po_price!==x.max_po_price||x.min_invoice_price!==x.max_invoice_price||milli(String(x.matched_quantity))!==milli(String(line[0].quantity)))return;
 await sequelize.query("UPDATE finance.supplier_invoice_lines SET purchase_order_line_id=:poLine,matched_quantity=:quantity,po_unit_price_minor=:poPrice,invoice_unit_price_minor=:invoicePrice,variance_minor=:variance,variance_status='matched' WHERE tenant_id=:tenantId AND id=:lineId AND purchase_order_line_id IS NULL",{replacements:{tenantId,lineId:invoiceLineId,poLine:x.min_po,quantity:x.matched_quantity,poPrice:x.min_po_price,invoicePrice:x.min_invoice_price,variance:x.variance_minor},transaction:tx});
}

export async function matchSupplierInvoiceLineToGrn(tenantId:string,userId:string,input:{
 invoiceId:string;invoiceLineId:string;receiptLineId:string;quantity:string;invoiceUnitPriceMinor:string;idempotencyKey:string;
}){
 const q=milli(input.quantity);
 if(!/^\\d{1,14}$/.test(input.invoiceUnitPriceMinor))fail("INVALID_INVOICE_UNIT_PRICE",400);
 if(!/^[A-Za-z0-9._:-]{12,120}$/.test(input.idempotencyKey))fail("SUPPLIER_GRN_MATCH_IDEMPOTENCY_KEY_INVALID",400);
 const invoicePrice=BigInt(input.invoiceUnitPriceMinor);
 const fingerprint=hash({invoiceId:input.invoiceId,invoiceLineId:input.invoiceLineId,receiptLineId:input.receiptLineId,
  quantity:input.quantity,invoiceUnitPriceMinor:input.invoiceUnitPriceMinor});
 return withTenantTransaction(tenantId,async tx=>{
  await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:key,0))",
   {replacements:{key:tenantId+":supplier-grn-match:"+input.idempotencyKey},transaction:tx});
  const prior=await sequelize.query<any>(`SELECT id,request_fingerprint,matched_quantity::text,variance_minor::text,status
   FROM procurement.supplier_invoice_receipt_matches WHERE tenant_id=:tenantId AND idempotency_key=:key`,
   {replacements:{tenantId,key:input.idempotencyKey},type:QueryTypes.SELECT,transaction:tx});
  if(prior.length){
   if(prior[0].request_fingerprint!==fingerprint)fail("SUPPLIER_GRN_MATCH_IDEMPOTENCY_CONFLICT");
   return {id:prior[0].id,matchedQuantity:prior[0].matched_quantity,varianceMinor:prior[0].variance_minor,
    status:prior[0].status,replayed:true};
  }
  const invoice=await sequelize.query<any>(`SELECT i.id,i.supplier_id,i.currency_code,i.status,
   l.id AS line_id,l.taxable_minor::text,l.invoice_quantity::text
   FROM finance.supplier_invoices i JOIN finance.supplier_invoice_lines l
    ON l.invoice_id=i.id AND l.tenant_id=i.tenant_id
   WHERE i.tenant_id=:tenantId AND i.id=:invoiceId AND l.id=:lineId
   FOR UPDATE OF i,l`,
   {replacements:{tenantId,invoiceId:input.invoiceId,lineId:input.invoiceLineId},type:QueryTypes.SELECT,transaction:tx});
  if(!invoice.length||invoice[0].status!=="posted")fail("POSTED_SUPPLIER_INVOICE_LINE_REQUIRED",404);
  const receipt=await sequelize.query<any>(`SELECT rl.id,rl.purchase_order_line_id,rl.received_quantity::text,
   rl.accepted_quantity::text,rl.quality_required,r.status AS receipt_status,r.purchase_order_id,
   po.supplier_id,po.currency_code,pol.unit_price::text AS po_unit_price
   FROM warehouse_ops.receipt_lines rl
   JOIN warehouse_ops.receipts r ON r.id=rl.receipt_id AND r.tenant_id=rl.tenant_id
   JOIN procurement.purchase_order_lines pol ON pol.id=rl.purchase_order_line_id AND pol.tenant_id=rl.tenant_id
   JOIN procurement.purchase_orders po ON po.id=pol.purchase_order_id AND po.tenant_id=pol.tenant_id
   WHERE rl.tenant_id=:tenantId AND rl.id=:receiptLineId
   FOR SHARE OF rl,r,pol,po`,
   {replacements:{tenantId,receiptLineId:input.receiptLineId},type:QueryTypes.SELECT,transaction:tx});
  if(!receipt.length||receipt[0].receipt_status!=="received"||!receipt[0].purchase_order_line_id)
   fail("COMPLETED_PO_GOODS_RECEIPT_LINE_REQUIRED",409);
  const r=receipt[0];
  if(r.supplier_id!==invoice[0].supplier_id||String(r.currency_code).trim()!==String(invoice[0].currency_code).trim())
   fail("SUPPLIER_GRN_INVOICE_MISMATCH",409);
  const eligible=milli(String(r.quality_required?r.accepted_quantity:r.received_quantity));
  const already=await sequelize.query<any>(`SELECT COALESCE(sum(matched_quantity),0)::numeric(18,3)::text quantity
   FROM procurement.supplier_invoice_receipt_matches
   WHERE tenant_id=:tenantId AND receipt_line_id=:receiptLineId`,
   {replacements:{tenantId,receiptLineId:input.receiptLineId},type:QueryTypes.SELECT,transaction:tx});
  const consumed=milli(String(already[0].quantity));
  if(q+consumed>eligible)fail("SUPPLIER_GRN_MATCH_EXCEEDS_ACCEPTED_QUANTITY",409);
  const invoiceMatched=await sequelize.query<any>(`SELECT COALESCE(sum(matched_quantity),0)::numeric(18,3)::text quantity
   FROM procurement.supplier_invoice_receipt_matches
   WHERE tenant_id=:tenantId AND invoice_line_id=:invoiceLineId`,
   {replacements:{tenantId,invoiceLineId:input.invoiceLineId},type:QueryTypes.SELECT,transaction:tx});
  const previouslyMatched=milli(String(invoiceMatched[0].quantity));
  if(invoice[0].invoice_quantity&&previouslyMatched+q>milli(String(invoice[0].invoice_quantity)))
   fail("SUPPLIER_GRN_MATCH_EXCEEDS_INVOICE_QUANTITY",409);
  const poPrice=decimalMajorToMinor(String(r.po_unit_price));
  const computed=calculateSupplierInvoiceMatch(q,invoicePrice,poPrice);
  const lineTotal=BigInt(computed.invoiceLineValueMinor);
  if(invoice[0].invoice_quantity&&previouslyMatched+q===milli(String(invoice[0].invoice_quantity))&&
    lineTotal!==BigInt(invoice[0].taxable_minor))
   fail("SUPPLIER_GRN_MATCH_TOTAL_DIFFERS_FROM_INVOICE_LINE",409);
  const inserted=await sequelize.query<any>(`INSERT INTO procurement.supplier_invoice_receipt_matches
   (tenant_id,invoice_line_id,receipt_line_id,po_line_id,matched_quantity,po_unit_price_minor,
    invoice_unit_price_minor,variance_minor,status,idempotency_key,request_fingerprint,created_by)
   VALUES(:tenantId,:invoiceLineId,:receiptLineId,:poLineId,:quantity,:poPrice,:invoicePrice,:variance,
    :status,:key,:fingerprint,:userId)
   RETURNING id,matched_quantity::text AS "matchedQuantity",variance_minor::text AS "varianceMinor",status`,
   {replacements:{tenantId,invoiceLineId:input.invoiceLineId,receiptLineId:input.receiptLineId,
    poLineId:r.purchase_order_line_id,quantity:input.quantity,poPrice:poPrice.toString(),
    invoicePrice:invoicePrice.toString(),variance:computed.varianceMinor,
    status:computed.varianceMinor==="0"?"matched":"price_discrepancy",key:input.idempotencyKey,
    fingerprint,userId},type:QueryTypes.SELECT,transaction:tx});
  if(BigInt(computed.varianceMinor)!==0n)await sequelize.query("INSERT INTO finance.supplier_invoice_match_exceptions(tenant_id,invoice_id,invoice_line_id,match_type,source_match_id,po_line_id,receipt_line_id,currency_code,variance_minor,status,opened_by) VALUES(:tenantId,:invoiceId,:lineId,'grn',:sourceId,:poLine,:receiptLine,:currency,:variance,'pending_review',:userId) ON CONFLICT(tenant_id,match_type,source_match_id) DO NOTHING",{replacements:{tenantId,invoiceId:input.invoiceId,lineId:input.invoiceLineId,sourceId:inserted[0].id,poLine:r.purchase_order_line_id,receiptLine:input.receiptLineId,currency:invoice[0].currency_code,variance:computed.varianceMinor,userId},transaction:tx});
  await syncSupplierInvoiceGrnLineMatch(tx,tenantId,input.invoiceLineId);
  return {...inserted[0],replayed:false};
 });
}
export async function listSupplierInvoiceGrnMatches(tenantId:string,invoiceLineId:string){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT m.id,m.invoice_line_id AS "invoiceLineId",
  m.receipt_line_id AS "receiptLineId",r.receipt_number AS "receiptNumber",m.po_line_id AS "purchaseOrderLineId",
  m.matched_quantity::text AS "matchedQuantity",m.po_unit_price_minor::text AS "poUnitPriceMinor",
  m.invoice_unit_price_minor::text AS "invoiceUnitPriceMinor",m.variance_minor::text AS "varianceMinor",
  m.status,m.created_at AS "createdAt"
  FROM procurement.supplier_invoice_receipt_matches m
  JOIN warehouse_ops.receipt_lines rl ON rl.id=m.receipt_line_id AND rl.tenant_id=m.tenant_id
  JOIN warehouse_ops.receipts r ON r.id=rl.receipt_id AND r.tenant_id=rl.tenant_id
  WHERE m.tenant_id=:tenantId AND m.invoice_line_id=:invoiceLineId
  ORDER BY m.created_at,m.id`,
  {replacements:{tenantId,invoiceLineId},type:QueryTypes.SELECT,transaction:tx}));
}

export async function listMovingAverageCosts(tenantId:string,input:{warehouseId?:string;locationId?:string;variantId?:string;coverageStatus?:"complete"|"partial"|"overallocated"|"mixed_currency"|"unavailable"}){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT b.warehouse_id AS "warehouseId",w.name AS "warehouseName",
  b.location_id AS "locationId",l.name AS "locationName",b.variant_id AS "variantId",
  v.sku,b.currency_code AS "currencyCode",b.on_hand_quantity::text AS "onHandQuantity",
  b.costed_quantity::text AS "costedQuantity",b.inventory_value_minor::text AS "inventoryValueMinor",
  b.average_unit_cost_minor::text AS "averageUnitCostMinor",b.coverage_status AS "coverageStatus",
  b.updated_at AS "updatedAt"
  FROM inventory.moving_average_cost_balances b
  JOIN store.warehouses w ON w.id=b.warehouse_id AND w.tenant_id=b.tenant_id
  JOIN inventory.stock_locations l ON l.id=b.location_id AND l.tenant_id=b.tenant_id
  JOIN catalogue.product_variants v ON v.id=b.variant_id AND v.tenant_id=b.tenant_id
  WHERE b.tenant_id=:tenantId AND (:warehouseId IS NULL OR b.warehouse_id=:warehouseId)
   AND (:locationId IS NULL OR b.location_id=:locationId) AND (:variantId IS NULL OR b.variant_id=:variantId)
   AND (:coverageStatus IS NULL OR b.coverage_status=:coverageStatus)
  ORDER BY w.name,l.name,v.sku,b.currency_code LIMIT 2000`,
  {replacements:{tenantId,warehouseId:input.warehouseId??null,locationId:input.locationId??null,variantId:input.variantId??null,coverageStatus:input.coverageStatus??null},type:QueryTypes.SELECT,transaction:tx}));
}

export async function listSupplierInvoiceMatchExceptions(tenantId:string){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT e.id,e.invoice_id AS "invoiceId",i.invoice_number AS "invoiceNumber",e.invoice_line_id AS "invoiceLineId",l.description,e.match_type AS "matchType",e.source_match_id AS "sourceMatchId",e.po_line_id AS "purchaseOrderLineId",e.receipt_line_id AS "receiptLineId",e.currency_code AS "currencyCode",e.variance_minor::text AS "varianceMinor",e.status,e.opened_by AS "openedBy",e.opened_at AS "openedAt",e.resolved_by AS "resolvedBy",e.resolved_at AS "resolvedAt",e.resolution_note AS "resolutionNote",
  COALESCE((SELECT json_agg(event_row ORDER BY event_row."createdAt",event_row.id) FROM (
   SELECT ev.id,ev.actor_user_id AS "actorUserId",ev.event_type AS "eventType",ev.metadata,ev.created_at AS "createdAt"
   FROM finance.supplier_invoice_match_exception_events ev
   WHERE ev.tenant_id=e.tenant_id AND ev.exception_id=e.id
   ORDER BY ev.created_at DESC,ev.id DESC LIMIT 100
  ) event_row),'[]'::json) AS events
  FROM finance.supplier_invoice_match_exceptions e
  JOIN finance.supplier_invoices i ON i.id=e.invoice_id AND i.tenant_id=e.tenant_id
  JOIN finance.supplier_invoice_lines l ON l.id=e.invoice_line_id AND l.tenant_id=e.tenant_id
  WHERE e.tenant_id=:tenantId
  ORDER BY CASE WHEN e.status='pending_review' THEN 0 ELSE 1 END,e.opened_at DESC LIMIT 300`,
  {replacements:{tenantId},type:QueryTypes.SELECT,transaction:tx}));
}
export async function resolveSupplierInvoiceMatchException(tenantId:string,userId:string,exceptionId:string,input:{decision:"accepted"|"rejected"|"credit_note_required"|"disputed";note:string}){
 if(input.note.trim().length<5)fail("SUPPLIER_INVOICE_MATCH_EXCEPTION_NOTE_REQUIRED",400);
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>("SELECT * FROM finance.supplier_invoice_match_exceptions WHERE tenant_id=:tenantId AND id=:id FOR UPDATE",{replacements:{tenantId,id:exceptionId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)fail("SUPPLIER_INVOICE_MATCH_EXCEPTION_NOT_FOUND",404);
  const e=rows[0];if(e.opened_by===userId)fail("SUPPLIER_INVOICE_MATCH_MAKER_CANNOT_RESOLVE",403);
  if(e.status==="accepted"){if(e.status===input.decision&&e.resolved_by===userId)return {exceptionId,status:e.status,replayed:true};fail("SUPPLIER_INVOICE_MATCH_EXCEPTION_ALREADY_RESOLVED",409);}
  if(!["pending_review","rejected","credit_note_required","disputed"].includes(e.status))fail("SUPPLIER_INVOICE_MATCH_EXCEPTION_ALREADY_RESOLVED",409);
  if(e.status===input.decision&&e.resolved_by===userId)return {exceptionId,status:e.status,replayed:true};
  if(e.resolved_by===userId)fail("SUPPLIER_INVOICE_MATCH_REVIEWER_CANNOT_REVIEW_AGAIN",403);
  const updated=await sequelize.query<any>("UPDATE finance.supplier_invoice_match_exceptions SET status=:decision,resolved_by=:userId,resolved_at=now(),resolution_note=:note WHERE tenant_id=:tenantId AND id=:id RETURNING id,status,resolved_at AS \"resolvedAt\"",{replacements:{tenantId,id:exceptionId,userId,decision:input.decision,note:input.note.trim()},type:QueryTypes.SELECT,transaction:tx});
  await sequelize.query("INSERT INTO finance.supplier_invoice_match_exception_events(tenant_id,exception_id,actor_user_id,event_type,metadata) VALUES(:tenantId,:id,:userId,:event,CAST(:metadata AS jsonb))",{replacements:{tenantId,id:exceptionId,userId,event:input.decision,metadata:JSON.stringify({note:input.note.trim(),invoiceId:e.invoice_id,invoiceLineId:e.invoice_line_id,matchType:e.match_type,varianceMinor:String(e.variance_minor)})},transaction:tx});
  if(input.decision==="accepted"&&e.match_type==="grn")await syncSupplierInvoiceGrnLineMatch(tx,tenantId,e.invoice_line_id);
  return {...updated[0],replayed:false};
 });
}
