import { Router } from "express";
import { z } from "zod";
import { requireAuth, requireRecentMfa } from "../auth/middleware.js";
import { resolveTenantContext } from "../tenancy/context.js";
import {
  getSupplierPortalProfile, listSupplierPortalPurchaseOrders,
  getSupplierPortalPurchaseOrder, respondToSupplierPortalPurchaseOrder
} from "./supplier-portal-service.js";

import { listSupplierPortalDeliveryWindows, bookSupplierPortalDelivery } from "./supplier-operations-service.js";
import { raw } from "express";
import { uploadSupplierPortalTdsCertificateDocument } from "./supplier-portal-service.js";
import { listSupplierPortalForeignTaxProfiles,submitSupplierPortalForeignTaxProfile } from "./supplier-portal-service.js";

export const supplierPortalRouter = Router();
supplierPortalRouter.use(requireAuth, resolveTenantContext);

supplierPortalRouter.get("/procurement/supplier-portal/profile", async (req, res, next) => {
  try { return res.json({ data: await getSupplierPortalProfile(req.tenant!.tenantId, req.auth!.userId) }); }
  catch (error) { return next(error); }
});

supplierPortalRouter.get("/procurement/supplier-portal/purchase-orders", async (req, res, next) => {
  try { return res.json({ data: await listSupplierPortalPurchaseOrders(req.tenant!.tenantId, req.auth!.userId) }); }
  catch (error) { return next(error); }
});

supplierPortalRouter.get("/procurement/supplier-portal/purchase-orders/:purchaseOrderId", async (req, res, next) => {
  try { return res.json({ data: await getSupplierPortalPurchaseOrder(req.tenant!.tenantId, req.auth!.userId, req.params.purchaseOrderId) }); }
  catch (error) { return next(error); }
});

supplierPortalRouter.post("/procurement/supplier-portal/purchase-orders/:purchaseOrderId/respond", requireRecentMfa, async (req, res, next) => {
  try {
    const parsed = z.object({
      response: z.enum(["accepted", "rejected"]),
      idempotencyKey: z.string().min(12).max(120),
      expectedDeliveryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
      supplierReference: z.string().max(120).nullable().optional(),
      comments: z.string().max(1000).nullable().optional()
    }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "VALIDATION_ERROR", details: parsed.error.flatten() });
    return res.status(201).json({ data: await respondToSupplierPortalPurchaseOrder(req.tenant!.tenantId, req.auth!.userId, {
      purchaseOrderId: req.params.purchaseOrderId, ...parsed.data
    }) });
  } catch (error) { return next(error); }
});

supplierPortalRouter.get("/procurement/supplier-portal/purchase-orders/:purchaseOrderId/delivery-windows",async(req,res,next)=>{
 try{return res.json({data:await listSupplierPortalDeliveryWindows(req.tenant!.tenantId,req.auth!.userId,req.params.purchaseOrderId)});}
 catch(error){return next(error);}
});
supplierPortalRouter.post("/procurement/supplier-portal/purchase-orders/:purchaseOrderId/delivery-bookings",requireRecentMfa,async(req,res,next)=>{
 try{
  const parsed=z.object({windowId:z.string().uuid(),scheduledStart:z.string().datetime({offset:true}),scheduledEnd:z.string().datetime({offset:true}),idempotencyKey:z.string().min(12).max(120),reference:z.string().max(120).nullable().optional(),notes:z.string().max(500).nullable().optional()}).strict().safeParse(req.body);
  if(!parsed.success)return res.status(400).json({error:"VALIDATION_ERROR",details:parsed.error.flatten()});
  return res.status(201).json({data:await bookSupplierPortalDelivery(req.tenant!.tenantId,req.auth!.userId,{purchaseOrderId:req.params.purchaseOrderId,...parsed.data})});
 }catch(error){return next(error);}
});

supplierPortalRouter.get("/procurement/supplier-portal/foreign-tax-profiles",async(req,res,next)=>{
 try{return res.json({data:await listSupplierPortalForeignTaxProfiles(req.tenant!.tenantId,req.auth!.userId)});}catch(error){return next(error);}
});
supplierPortalRouter.post("/procurement/supplier-portal/foreign-tax-profiles",requireRecentMfa,async(req,res,next)=>{
 try{const p=z.object({supplierId:z.string().uuid(),countryCode:z.string().length(2),taxIdentificationNumber:z.string().trim().min(2).max(60),legalEntityType:z.enum(["individual","company","huf","firm","association_of_persons","trust","body_of_individuals","local_authority","artificial_juridical_person","government"]),taxFormType:z.enum(["w8_ben","w8_ben_e","residency_certificate","other"]),treatyReliefClaimed:z.boolean(),treatyArticle:z.string().trim().max(120).nullable().optional(),validFrom:z.string().date(),validTo:z.string().date(),evidenceReference:z.string().trim().min(4).max(500)}).strict().safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});return res.status(201).json({data:await submitSupplierPortalForeignTaxProfile(req.tenant!.tenantId,req.auth!.userId,p.data)});}catch(error){return next(error);}
});
supplierPortalRouter.post("/procurement/supplier-portal/tds-certificates/:certificateId/documents",requireRecentMfa,raw({type:["application/pdf","image/png","image/jpeg"],limit:"2mb"}),async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.certificateId),fileName=String(req.header("x-file-name")??"");if(!id.success||!Buffer.isBuffer(req.body))return res.status(400).json({error:"DOCUMENT_BODY_REQUIRED"});let decoded=fileName;try{decoded=decodeURIComponent(fileName);}catch{return res.status(400).json({error:"INVALID_FILE_NAME"});}return res.status(201).json({data:await uploadSupplierPortalTdsCertificateDocument(req.tenant!.tenantId,req.auth!.userId,id.data,req.body,decoded,String(req.header("content-type")??""))});}catch(error){return next(error);}
});
supplierPortalRouter.get("/procurement/supplier-portal/tds-certificates",async(req,res,next)=>{
 try{return res.json({data:await listSupplierPortalTdsCertificates(req.tenant!.tenantId,req.auth!.userId)});}
 catch(error){return next(error);}
});
supplierPortalRouter.post("/procurement/supplier-portal/tds-certificates",requireRecentMfa,async(req,res,next)=>{
 try{
  const parsed=z.object({supplierId:z.string().uuid(),sectionCode:z.string().trim().min(2).max(20),certificateNumber:z.string().trim().min(1).max(100),
   authorizedRateBasisPoints:z.number().int().min(0).max(10000),maxBaseMinor:z.string().regex(/^\\d{1,16}$/).nullable().optional(),
   validFrom:z.string().date(),validTo:z.string().date(),evidenceReference:z.string().trim().min(4).max(500),idempotencyKey:z.string().min(12).max(120)}).strict().safeParse(req.body);
  if(!parsed.success)return res.status(400).json({error:"VALIDATION_ERROR",details:parsed.error.flatten()});
  return res.status(201).json({data:await submitSupplierPortalTdsCertificate(req.tenant!.tenantId,req.auth!.userId,parsed.data)});
 }catch(error){return next(error);}
});
