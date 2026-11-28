import { Router } from "express";
import { z } from "zod";
import { requireAuth, requireRecentMfa } from "../auth/middleware.js";
import { resolveTenantContext } from "../tenancy/context.js";
import { requireTenantPermission } from "../tenancy/authorization.js";
import { createPriceList, upsertPriceListItem, activatePriceList, createTaxCode, addTaxRate, quotePrice, listPriceHistory, listTaxCodes, updateTaxCode, setTaxCodeStatus, archiveTaxCode, listTaxRates, deactivateTaxRate } from "./service.js";
import { listPriceLists, updatePriceList, changePriceListStatus, archivePriceList, bulkUpsertPrices, previewBulkPrices, exportPriceListItems, createPromotion, listPromotions, setPromotionStatus, archivePromotion, approvePromotion, evaluatePromotion, getGstOutwardSummary } from "./gr03-service.js";

export const pricingRouter = Router();
function parsePricingCsv(csv:string):Array<Record<string,string>>{const rows:string[][]=[];let row:string[]=[],cell="",quoted=false;for(let i=0;i<csv.length;i++){const ch=csv[i];if(quoted){if(ch==='"'&&csv[i+1]==='"'){cell+='"';i++;}else if(ch==='"')quoted=false;else cell+=ch;}else if(ch==='"')quoted=true;else if(ch===','){row.push(cell);cell="";}else if(ch==='\n'){row.push(cell.replace(/\r$/, ""));rows.push(row);row=[];cell="";}else cell+=ch;}if(quoted)throw new Error("CSV_UNTERMINATED_QUOTE");if(cell.length||row.length){row.push(cell);rows.push(row);}if(!rows.length)return[];const headers=rows.shift()!.map(x=>x.trim());if(new Set(headers).size!==headers.length)throw new Error("CSV_DUPLICATE_HEADERS");return rows.filter(r=>r.some(x=>x.trim())).map(r=>Object.fromEntries(headers.map((h,i)=>[h,(r[i]??"").trim()])));}
pricingRouter.use(requireAuth, resolveTenantContext);


pricingRouter.get("/pricing/tax-codes", requireTenantPermission("pricing.tax.manage"), async (req,res,next) => {
  try { return res.json({data:await listTaxCodes(req.tenant!.tenantId,req.query.includeArchived === "true")}); }
  catch(e) { return next(e); }
});
pricingRouter.patch("/pricing/tax-codes/:taxCodeId", requireRecentMfa, requireTenantPermission("pricing.tax.manage"), async (req,res,next) => {
  try {
    const parsed=z.object({description:z.string().trim().min(2).max(200).optional(),hsnSacCode:z.string().max(16).nullable().optional(),
      supplyType:z.enum(["goods","services"]).optional(),taxTreatment:z.enum(["taxable","nil_rated","exempt","non_gst"]).optional(),reverseCharge:z.boolean().optional()}).safeParse(req.body);
    if(!parsed.success) return res.status(400).json({error:"VALIDATION_ERROR",details:parsed.error.flatten()});
    return res.json({data:await updateTaxCode(req.tenant!.tenantId,req.params.taxCodeId,parsed.data,req.auth?.userId)});
  } catch(e) { return next(e); }
});
pricingRouter.post("/pricing/tax-codes/:taxCodeId/activate", requireRecentMfa, requireTenantPermission("pricing.tax.manage"), async (req,res,next) => {
  try { return res.json({data:await setTaxCodeStatus(req.tenant!.tenantId,req.params.taxCodeId,true,req.auth?.userId)}); } catch(e) { return next(e); }
});
pricingRouter.post("/pricing/tax-codes/:taxCodeId/deactivate", requireRecentMfa, requireTenantPermission("pricing.tax.manage"), async (req,res,next) => {
  try { return res.json({data:await setTaxCodeStatus(req.tenant!.tenantId,req.params.taxCodeId,false,req.auth?.userId)}); } catch(e) { return next(e); }
});
pricingRouter.delete("/pricing/tax-codes/:taxCodeId", requireRecentMfa, requireTenantPermission("pricing.tax.manage"), async (req,res,next) => {
  try { return res.json({data:await archiveTaxCode(req.tenant!.tenantId,req.params.taxCodeId,req.auth?.userId)}); } catch(e) { return next(e); }
});
pricingRouter.get("/pricing/tax-codes/:taxCodeId/rates", requireTenantPermission("pricing.tax.manage"), async (req,res,next) => {
  try { return res.json({data:await listTaxRates(req.tenant!.tenantId,req.params.taxCodeId)}); } catch(e) { return next(e); }
});
pricingRouter.post("/pricing/tax-codes/:taxCodeId/rates/:rateId/deactivate", requireRecentMfa, requireTenantPermission("pricing.tax.manage"), async (req,res,next) => {
  try { return res.json({data:await deactivateTaxRate(req.tenant!.tenantId,req.params.taxCodeId,req.params.rateId,req.auth?.userId)}); } catch(e) { return next(e); }
});

pricingRouter.post("/pricing/tax-codes", requireRecentMfa, requireTenantPermission("pricing.tax.manage"), async (req,res,next) => {
  try {
    const parsed=z.object({code:z.string().trim().min(1).max(32),description:z.string().min(2).max(200),
      hsnSacCode:z.string().max(16).nullable().optional(),supplyType:z.enum(["goods","services"]),taxTreatment:z.enum(["taxable","nil_rated","exempt","non_gst"]).optional(),reverseCharge:z.boolean().optional()}).safeParse(req.body);
    if(!parsed.success) return res.status(400).json({error:"VALIDATION_ERROR",details:parsed.error.flatten()});
    return res.status(201).json({data:await createTaxCode(req.tenant!.tenantId,parsed.data,req.auth?.userId)});
  } catch(e) { return next(e); }
});
pricingRouter.post("/pricing/tax-codes/:taxCodeId/rates", requireRecentMfa, requireTenantPermission("pricing.tax.manage"), async (req,res,next) => {
  try {
    const parsed=z.object({stateCode:z.string().regex(/^[0-9A-Z]{2,3}$/),
      cgstBps:z.number().int().min(0).max(10000),sgstBps:z.number().int().min(0).max(10000),
      igstBps:z.number().int().min(0).max(10000),cessBps:z.number().int().min(0).max(10000).optional(),rateLabel:z.string().max(80).nullable().optional(),
      effectiveFrom:z.string().date(),effectiveTo:z.string().date().nullable().optional()}).refine(v=>v.cgstBps+v.sgstBps<=10000 && v.igstBps+(v.cessBps??0)<=10000,{message:"Tax rate total is out of range"})
      .refine(v=>((v.cgstBps===0&&v.sgstBps===0)||v.cgstBps===v.sgstBps) && !(v.igstBps>0&&(v.cgstBps>0||v.sgstBps>0)),{message:"Use equal CGST/SGST for intrastate or IGST for interstate rates"}).safeParse(req.body);
    if(!parsed.success) return res.status(400).json({error:"VALIDATION_ERROR",details:parsed.error.flatten()});
    return res.status(201).json({data:await addTaxRate(req.tenant!.tenantId,{taxCodeId:req.params.taxCodeId,...parsed.data},req.auth?.userId)});
  } catch(e) { return next(e); }
});
pricingRouter.post("/pricing/price-lists", requireTenantPermission("pricing.price_list.manage"), async (req,res,next) => {
  try {
    const parsed=z.object({code:z.string().trim().min(2).max(60),name:z.string().min(2).max(120),
      channel:z.enum(["pos","ecommerce","marketplace","all"]),storeId:z.string().uuid().nullable().optional(),
      currencyCode:z.string().length(3).optional(),validFrom:z.string().date(),validTo:z.string().date().nullable().optional()}).safeParse(req.body);
    if(!parsed.success) return res.status(400).json({error:"VALIDATION_ERROR",details:parsed.error.flatten()});
    return res.status(201).json({data:await createPriceList(req.tenant!.tenantId,parsed.data,req.auth?.userId)});
  } catch(e) { return next(e); }
});
pricingRouter.put("/pricing/price-lists/:priceListId/items/:variantId", requireRecentMfa, requireTenantPermission("pricing.price_list.manage"), async (req,res,next) => {
  try {
    const parsed=z.object({mrpMinor:z.string().regex(/^\d{1,14}$/),sellingPriceMinor:z.string().regex(/^\d{1,14}$/),
      purchaseCostMinor:z.string().regex(/^\d{1,14}$/).nullable().optional(),isTaxInclusive:z.boolean()})
      .refine(v=>BigInt(v.sellingPriceMinor)<=BigInt(v.mrpMinor),{message:"Selling price cannot exceed MRP"}).safeParse(req.body);
    if(!parsed.success) return res.status(400).json({error:"VALIDATION_ERROR",details:parsed.error.flatten()});
    return res.json({data:await upsertPriceListItem(req.tenant!.tenantId,{priceListId:req.params.priceListId,variantId:req.params.variantId,...parsed.data,actorUserId:req.auth?.userId})});
  } catch(e) { return next(e); }
});
pricingRouter.post("/pricing/price-lists/:priceListId/activate", requireRecentMfa, requireTenantPermission("pricing.price_list.manage"), async (req,res,next) => {
  try { return res.json({data:await activatePriceList(req.tenant!.tenantId,req.params.priceListId,req.auth?.userId)}); }
  catch(e) { return next(e); }
});

pricingRouter.get("/pricing/price-lists",requireTenantPermission("pricing.price_list.manage"),async(req,res,next)=>{try{return res.json({data:await listPriceLists(req.tenant!.tenantId)});}catch(e){return next(e);}});
pricingRouter.patch("/pricing/price-lists/:priceListId",requireTenantPermission("pricing.price_list.manage"),async(req,res,next)=>{try{const p=z.object({name:z.string().min(2).max(120).optional(),validFrom:z.string().date().optional(),validTo:z.string().date().nullable().optional(),priority:z.number().int().min(0).max(10000).optional()}).safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});return res.json({data:await updatePriceList(req.tenant!.tenantId,req.params.priceListId,p.data,req.auth?.userId)});}catch(e){return next(e);}});
pricingRouter.post("/pricing/price-lists/:priceListId/deactivate",requireTenantPermission("pricing.price_list.manage"),async(req,res,next)=>{try{return res.json({data:await changePriceListStatus(req.tenant!.tenantId,req.params.priceListId,"inactive",req.auth?.userId)});}catch(e){return next(e);}});
pricingRouter.post("/pricing/price-lists/:priceListId/archive",requireRecentMfa,requireTenantPermission("pricing.price_list.manage"),async(req,res,next)=>{try{return res.json({data:await archivePriceList(req.tenant!.tenantId,req.params.priceListId,req.auth?.userId)});}catch(e){return next(e);}});
pricingRouter.post("/pricing/price-lists/:priceListId/preview-items",requireTenantPermission("pricing.price_list.manage"),async(req,res,next)=>{try{const p=z.object({items:z.array(z.object({variantId:z.string().uuid(),mrpMinor:z.string().regex(/^\d{1,14}$/),sellingPriceMinor:z.string().regex(/^\d{1,14}$/),purchaseCostMinor:z.string().regex(/^\d{1,14}$/).nullable().optional(),isTaxInclusive:z.boolean()})).min(1).max(1000)}).safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});return res.json({data:await previewBulkPrices(req.tenant!.tenantId,req.params.priceListId,p.data.items)});}catch(e){return next(e);}});
pricingRouter.get("/pricing/price-lists/:priceListId/export.csv",requireTenantPermission("pricing.price_list.manage"),async(req,res,next)=>{try{const rows=await exportPriceListItems(req.tenant!.tenantId,req.params.priceListId);const columns=["variantId","sku","mrpMinor","sellingPriceMinor","purchaseCostMinor","isTaxInclusive"];const esc=(v:unknown)=>`"${String(v??"").replace(/"/g,'""')}"`;const csv=[columns.join(","),...rows.map((r:any)=>columns.map(c=>esc(r[c])).join(","))].join("\n");res.type("text/csv").set("Content-Disposition",`attachment; filename="price-list-${req.params.priceListId}.csv"`).send(csv);}catch(e){return next(e);}});
pricingRouter.post("/pricing/price-lists/:priceListId/import.csv",requireRecentMfa,requireTenantPermission("pricing.price_list.manage"),async(req,res,next)=>{try{const p=z.object({csv:z.string().min(1).max(900000),mode:z.enum(["preview","commit"])}).safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});const records=parsePricingCsv(p.data.csv.replace(/^\uFEFF/,""));if(records.length<1||records.length>1000)return res.status(400).json({error:"CSV_ROW_LIMIT",maxRows:1000});const items=records.map(r=>({variantId:r.variantId??"",mrpMinor:r.mrpMinor??"",sellingPriceMinor:r.sellingPriceMinor??"",purchaseCostMinor:r.purchaseCostMinor||null,isTaxInclusive:/^(true|1|yes)$/i.test(r.isTaxInclusive??"false")}));if(items.some(x=>!z.string().uuid().safeParse(x.variantId).success||!/^\d{1,14}$/.test(x.mrpMinor)||!/^\d{1,14}$/.test(x.sellingPriceMinor)))return res.status(400).json({error:"CSV_REQUIRED_COLUMNS_OR_VALUES_INVALID",required:["variantId","mrpMinor","sellingPriceMinor","isTaxInclusive"]});if(p.data.mode==="preview")return res.json({data:await previewBulkPrices(req.tenant!.tenantId,req.params.priceListId,items)});return res.json({data:await bulkUpsertPrices(req.tenant!.tenantId,req.params.priceListId,items,req.auth?.userId)});}catch(e){return next(e);}});
pricingRouter.post("/pricing/price-lists/:priceListId/bulk-items",requireRecentMfa,requireTenantPermission("pricing.price_list.manage"),async(req,res,next)=>{try{const p=z.object({items:z.array(z.object({variantId:z.string().uuid(),mrpMinor:z.string().regex(/^\d{1,14}$/),sellingPriceMinor:z.string().regex(/^\d{1,14}$/),purchaseCostMinor:z.string().regex(/^\d{1,14}$/).nullable().optional(),isTaxInclusive:z.boolean()}).refine(x=>BigInt(x.sellingPriceMinor)<=BigInt(x.mrpMinor))).min(1).max(1000)}).safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});return res.json({data:await bulkUpsertPrices(req.tenant!.tenantId,req.params.priceListId,p.data.items,req.auth?.userId)});}catch(e){return next(e);}});
pricingRouter.get("/pricing/promotions",requireTenantPermission("pricing.promotion.manage"),async(req,res,next)=>{try{return res.json({data:await listPromotions(req.tenant!.tenantId)});}catch(e){return next(e);}});
pricingRouter.post("/pricing/promotions",requireTenantPermission("pricing.promotion.manage"),async(req,res,next)=>{try{const p=z.object({code:z.string().trim().min(2).max(60),name:z.string().min(2).max(120),discountType:z.enum(["percent","fixed"]),discountValue:z.string().regex(/^\d{1,14}$/),maxDiscountMinor:z.string().regex(/^\d{1,14}$/).nullable().optional(),minSubtotalMinor:z.string().regex(/^\d{1,14}$/).optional(),channel:z.enum(["pos","ecommerce","marketplace","all"]),couponCode:z.string().trim().min(2).max(60).nullable().optional(),validFrom:z.string().datetime(),validTo:z.string().datetime().nullable().optional(),usageLimit:z.number().int().positive().nullable().optional(),maxPerCustomer:z.number().int().positive().nullable().optional(),stackingMode:z.enum(["exclusive","stackable"]).default("exclusive"),requiresApproval:z.boolean().optional(),productIds:z.array(z.string().uuid()).max(500).optional()}).refine(v=>v.discountType!=="percent"||Number(v.discountValue)<=10000).safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});return res.status(201).json({data:await createPromotion(req.tenant!.tenantId,p.data,req.auth?.userId)});}catch(e){return next(e);}});
pricingRouter.post("/pricing/promotions/:promotionId/archive",requireRecentMfa,requireTenantPermission("pricing.promotion.manage"),async(req,res,next)=>{try{return res.json({data:await archivePromotion(req.tenant!.tenantId,req.params.promotionId,req.auth?.userId)});}catch(e){return next(e);}});
pricingRouter.post("/pricing/promotions/:promotionId/approve",requireRecentMfa,requireTenantPermission("pricing.promotion.manage"),async(req,res,next)=>{try{return res.json({data:await approvePromotion(req.tenant!.tenantId,req.params.promotionId,req.auth!.userId)});}catch(e){return next(e);}});
pricingRouter.post("/pricing/promotions/:promotionId/:status",requireRecentMfa,requireTenantPermission("pricing.promotion.manage"),async(req,res,next)=>{try{const status=z.enum(["active","inactive","draft"]).safeParse(req.params.status);if(!status.success)return res.status(400).json({error:"INVALID_PROMOTION_STATUS"});return res.json({data:await setPromotionStatus(req.tenant!.tenantId,req.params.promotionId,status.data,req.auth?.userId)});}catch(e){return next(e);}});
pricingRouter.post("/pricing/promotions/evaluate",requireTenantPermission("pricing.quote"),async(req,res,next)=>{try{const p=z.object({code:z.string().min(2).max(60),channel:z.enum(["pos","ecommerce","marketplace"]),subtotalMinor:z.string().regex(/^\d{1,14}$/),productIds:z.array(z.string().uuid()).max(500),productSubtotals:z.record(z.string().regex(/^\d{1,14}$/)).optional(),customerId:z.string().uuid().nullable().optional()}).safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});return res.json({data:await evaluatePromotion(req.tenant!.tenantId,p.data)});}catch(e){return next(e);}});
pricingRouter.get("/pricing/reports/gst-outward",requireTenantPermission("pricing.tax.report.read"),async(req,res,next)=>{try{const p=z.object({from:z.string().date(),to:z.string().date(),storeId:z.string().uuid().optional()}).refine(x=>x.from<=x.to).safeParse(req.query);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});return res.json({data:await getGstOutwardSummary(req.tenant!.tenantId,p.data)});}catch(e){return next(e);}});

pricingRouter.get("/pricing/reports/gst-outward.csv",requireTenantPermission("pricing.tax.report.read"),async(req,res,next)=>{try{const p=z.object({from:z.string().date(),to:z.string().date(),storeId:z.string().uuid().optional()}).refine(x=>x.from<=x.to).safeParse(req.query);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});const rows=await getGstOutwardSummary(req.tenant!.tenantId,p.data) as Array<Record<string,unknown>>;const cols=rows.length?Object.keys(rows[0]):["period_month","storeId","channel","currencyCode","supplierStateCode","placeOfSupplyStateCode","taxCode","hsnSacCode","taxTreatment","taxableMinor","cgstMinor","sgstMinor","igstMinor","cessMinor","taxMinor","totalMinor","documentCount"];const esc=(v:unknown)=>`"${String(v??"").replace(/"/g,'""')}"`;res.type("text/csv; charset=utf-8").set("Content-Disposition",'attachment; filename="gst-outward-summary.csv"').send([cols.join(","),...rows.map(r=>cols.map(c=>esc(r[c])).join(","))].join("\r\n"));}catch(e){return next(e);}});
pricingRouter.post("/pricing/quote", requireTenantPermission("pricing.quote"), async (req,res,next) => {
  try {
    const parsed=z.object({variantId:z.string().uuid(),quantity:z.string().regex(/^\d{1,9}(\.\d{1,3})?$/),
      channel:z.enum(["pos","ecommerce","marketplace"]),storeId:z.string().uuid().nullable().optional(),
      stateCode:z.string().regex(/^[0-9A-Z]{2,3}$/),supplyInterstate:z.boolean().optional(),asOf:z.string().date().optional()})
      .refine(v=>Number(v.quantity)>0,{message:"Quantity must be positive"}).safeParse(req.body);
    if(!parsed.success) return res.status(400).json({error:"VALIDATION_ERROR",details:parsed.error.flatten()});
    return res.json({data:await quotePrice(req.tenant!.tenantId,parsed.data)});
  } catch(e) { return next(e); }
});
pricingRouter.get("/pricing/variants/:variantId/history", requireTenantPermission("pricing.price_history.read"), async (req,res,next) => {
  try { return res.json({data:await listPriceHistory(req.tenant!.tenantId,req.params.variantId)}); }
  catch(e) { return next(e); }
});
