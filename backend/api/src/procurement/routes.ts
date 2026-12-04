import { Router } from "express";
import { approvePurchaseOrderStep, rejectPurchaseOrderStep } from "./gr6-service.js";
import { z } from "zod";
import { requireAuth,requireRecentMfa } from "../auth/middleware.js";
import { createSupplierTaxProfile,listSupplierTaxProfiles,reviewSupplierTaxProfile,createSupplierForeignTaxProfile,listSupplierForeignTaxProfiles,reviewSupplierForeignTaxProfile } from "./supplier-tax-profile-service.js";
import { resolveTenantContext } from "../tenancy/context.js";
import { requireTenantPermission } from "../tenancy/authorization.js";
import { createSupplier,listSuppliers,upsertSupplierProduct,addSupplierPrice,createPurchaseOrder,
 addPurchaseOrderLine,transitionPurchaseOrder,markPurchaseOrderSubmitted,supplierPerformance,
 addSupplierAddress,addSupplierContact,createSupplierReturn,addSupplierReturnLine,dispatchSupplierReturn } from "./service.js";
import {recordSupplierReturnReceipt,getSupplierReturnReceipt} from "./supplier-return-receipt-service.js";

export const procurementRouter=Router();
procurementRouter.use(requireAuth,resolveTenantContext);
const uuid=z.string().uuid();
const money=z.string().regex(/^\d{1,12}(\.\d{1,4})?$/);
const qty=z.string().regex(/^\d{1,12}(\.\d{1,3})?$/).refine(v=>Number(v)>0);
procurementRouter.post("/procurement/suppliers",requireTenantPermission("procurement.supplier.manage"),async(req,res,next)=>{
 try{const p=z.object({supplierCode:z.string().min(1).max(40),legalName:z.string().min(2).max(180),
  displayName:z.string().max(180).nullable().optional(),gstin:z.string().max(15).nullable().optional(),
  taxNumber:z.string().max(60).nullable().optional(),email:z.string().email().max(254).nullable().optional(),
  phone:z.string().max(30).nullable().optional(),website:z.string().url().max(240).nullable().optional(),
  paymentTermsDays:z.number().int().min(0).max(365).default(0),currencyCode:z.string().length(3).default("INR"),
  notes:z.string().max(1000).nullable().optional()}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(201).json({data:await createSupplier(req.tenant!.tenantId,p.data)});
 }catch(e){return next(e);}
});
procurementRouter.get("/procurement/suppliers",requireTenantPermission("procurement.supplier.read"),async(req,res,next)=>{
 try{return res.json({data:await listSuppliers(req.tenant!.tenantId)});}catch(e){return next(e);}
});
procurementRouter.get("/procurement/suppliers/:supplierId/tax-profile",requireTenantPermission("procurement.supplier.read"),async(req,res,next)=>{
 try{const id=uuid.safeParse(req.params.supplierId);if(!id.success)return res.status(400).json({error:"INVALID_SUPPLIER_ID"});return res.json({data:await listSupplierTaxProfiles(req.tenant!.tenantId,id.data)});}catch(e){return next(e);}
});
procurementRouter.put("/procurement/suppliers/:supplierId/tax-profile",requireTenantPermission("procurement.supplier.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const id=uuid.safeParse(req.params.supplierId),p=z.object({panNumber:z.string().trim().regex(/^[A-Za-z]{5}[0-9]{4}[A-Za-z]$/),legalEntityType:z.enum(["individual","company","huf","firm","association_of_persons","trust","body_of_individuals","local_authority","artificial_juridical_person","government"])}).strict().safeParse(req.body);if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.success?undefined:p.error.flatten()});return res.status(201).json({data:await createSupplierTaxProfile(req.tenant!.tenantId,req.auth!.userId,id.data,p.data)});}catch(e){return next(e);}
});
procurementRouter.get("/procurement/suppliers/:supplierId/foreign-tax-profile",requireTenantPermission("procurement.supplier.read"),async(req,res,next)=>{
 try{const id=uuid.safeParse(req.params.supplierId);if(!id.success)return res.status(400).json({error:"VALIDATION_ERROR"});return res.json({data:await listSupplierForeignTaxProfiles(req.tenant!.tenantId,id.data)});}catch(e){return next(e);}
});
procurementRouter.put("/procurement/suppliers/:supplierId/foreign-tax-profile",requireTenantPermission("procurement.supplier.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const id=uuid.safeParse(req.params.supplierId),p=z.object({countryCode:z.string().length(2),taxIdentificationNumber:z.string().trim().min(2).max(60),legalEntityType:z.enum(["individual","company","huf","firm","association_of_persons","trust","body_of_individuals","local_authority","artificial_juridical_person","government"]),taxFormType:z.enum(["w8_ben","w8_ben_e","residency_certificate","other"]),treatyReliefClaimed:z.boolean(),treatyArticle:z.string().trim().max(120).nullable().optional(),validFrom:z.string().date(),validTo:z.string().date(),evidenceReference:z.string().trim().min(4).max(500)}).strict().safeParse(req.body);if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.success?undefined:p.error.flatten()});return res.status(201).json({data:await createSupplierForeignTaxProfile(req.tenant!.tenantId,req.auth!.userId,id.data,p.data)});}catch(e){return next(e);}
});
procurementRouter.post("/procurement/supplier-foreign-tax-profiles/:profileId/review",requireTenantPermission("procurement.supplier.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const id=uuid.safeParse(req.params.profileId),p=z.object({decision:z.enum(["accepted","rejected"]),note:z.string().trim().min(5).max(500)}).strict().safeParse(req.body);if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.success?undefined:p.error.flatten()});return res.json({data:await reviewSupplierForeignTaxProfile(req.tenant!.tenantId,req.auth!.userId,id.data,p.data)});}catch(e){return next(e);}
});
procurementRouter.post("/procurement/supplier-tax-profiles/:profileId/review",requireTenantPermission("procurement.supplier.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const id=uuid.safeParse(req.params.profileId),p=z.object({decision:z.enum(["accepted","rejected"]),evidenceReference:z.string().trim().min(4).max(500),note:z.string().trim().min(5).max(500)}).strict().safeParse(req.body);if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.success?undefined:p.error.flatten()});return res.json({data:await reviewSupplierTaxProfile(req.tenant!.tenantId,req.auth!.userId,id.data,p.data)});}catch(e){return next(e);}
});
procurementRouter.put("/procurement/suppliers/:supplierId/products",requireTenantPermission("procurement.supplier.manage"),async(req,res,next)=>{
 try{const p=z.object({variantId:uuid,supplierSku:z.string().max(100).nullable().optional(),
  supplierProductName:z.string().max(180).nullable().optional(),purchaseUom:z.string().max(30).optional(),
  packSize:qty.optional(),leadTimeDays:z.number().int().min(0).max(3650).optional(),
  minimumOrderQuantity:qty.optional(),preferred:z.boolean().optional()}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await upsertSupplierProduct(req.tenant!.tenantId,{supplierId:req.params.supplierId,...p.data})});
 }catch(e){return next(e);}
});
procurementRouter.post("/procurement/supplier-products/:supplierProductId/prices",requireTenantPermission("procurement.supplier.manage"),async(req,res,next)=>{
 try{const p=z.object({unitPrice:money,currencyCode:z.string().length(3).default("INR"),minimumQuantity:qty.optional(),
  effectiveFrom:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),effectiveTo:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional()}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(201).json({data:await addSupplierPrice(req.tenant!.tenantId,{supplierProductId:req.params.supplierProductId,actorUserId:req.auth!.userId,...p.data})});
 }catch(e){return next(e);}
});
procurementRouter.post("/procurement/purchase-orders",requireTenantPermission("procurement.po.manage"),async(req,res,next)=>{
 try{const p=z.object({supplierId:uuid,warehouseId:uuid,poNumber:z.string().min(1).max(60),
  expectedDeliveryDate:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  currencyCode:z.string().length(3).default("INR"),notes:z.string().max(1000).nullable().optional()}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(201).json({data:await createPurchaseOrder(req.tenant!.tenantId,{...p.data,actorUserId:req.auth!.userId})});
 }catch(e){return next(e);}
});
procurementRouter.post("/procurement/purchase-orders/:purchaseOrderId/lines",requireTenantPermission("procurement.po.manage"),async(req,res,next)=>{
 try{const p=z.object({supplierProductId:uuid,orderedQuantity:qty,unitPrice:money,taxRate:z.number().min(0).max(100).default(0)}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(201).json({data:await addPurchaseOrderLine(req.tenant!.tenantId,{purchaseOrderId:req.params.purchaseOrderId,...p.data})});
 }catch(e){return next(e);}
});
procurementRouter.post("/procurement/purchase-orders/:purchaseOrderId/:action",async(req,res,next)=>{
 try{
  const action=z.enum(["submit","approve","reject","cancel"]).safeParse(req.params.action);
  if(!action.success)return res.status(400).json({error:"INVALID_PO_ACTION"});
  const permission=action.data==="approve"||action.data==="reject"?"procurement.po.approve":"procurement.po.manage";
  return requireTenantPermission(permission)(req,res,async authError=>{
   if(authError)return next(authError);
   const p=z.object({comments:z.string().max(500).optional()}).safeParse(req.body??{});
   if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
   try{const result=action.data==="approve"
     ? await approvePurchaseOrderStep(req.tenant!.tenantId,{purchaseOrderId:req.params.purchaseOrderId,actorUserId:req.auth!.userId,comments:p.data.comments})
     : action.data==="reject"
      ? await rejectPurchaseOrderStep(req.tenant!.tenantId,{purchaseOrderId:req.params.purchaseOrderId,actorUserId:req.auth!.userId,comments:p.data.comments})
      : await transitionPurchaseOrder(req.tenant!.tenantId,{purchaseOrderId:req.params.purchaseOrderId,
       action:action.data,actorUserId:req.auth!.userId,comments:p.data.comments});
    return res.json({data:result});}catch(e){return next(e);}
  });
 }catch(e){return next(e);}
});
procurementRouter.post("/procurement/purchase-orders/:purchaseOrderId/mark-submitted",requireTenantPermission("procurement.po.manage"),async(req,res,next)=>{
 try{return res.json({data:await markPurchaseOrderSubmitted(req.tenant!.tenantId,req.params.purchaseOrderId)});}catch(e){return next(e);}
});

procurementRouter.post("/procurement/suppliers/:supplierId/addresses",requireTenantPermission("procurement.supplier.manage"),async(req,res,next)=>{
 try{const p=z.object({addressType:z.enum(["registered","billing","shipping","warehouse"]),line1:z.string().min(1).max(180),
  line2:z.string().max(180).nullable().optional(),city:z.string().min(1).max(100),stateCode:z.string().max(20).nullable().optional(),
  postalCode:z.string().max(20).nullable().optional(),countryCode:z.string().length(2).default("IN"),isPrimary:z.boolean().default(false)}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(201).json({data:await addSupplierAddress(req.tenant!.tenantId,{supplierId:req.params.supplierId,...p.data})});
 }catch(e){return next(e);}
});
procurementRouter.post("/procurement/suppliers/:supplierId/contacts",requireTenantPermission("procurement.supplier.manage"),async(req,res,next)=>{
 try{const p=z.object({fullName:z.string().min(1).max(140),roleTitle:z.string().max(100).nullable().optional(),
  email:z.string().email().max(254).nullable().optional(),phone:z.string().max(30).nullable().optional(),isPrimary:z.boolean().default(false)}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(201).json({data:await addSupplierContact(req.tenant!.tenantId,{supplierId:req.params.supplierId,...p.data})});
 }catch(e){return next(e);}
});
procurementRouter.post("/procurement/supplier-returns",requireTenantPermission("procurement.return.manage"),async(req,res,next)=>{
 try{const p=z.object({supplierId:uuid,warehouseId:uuid,locationId:uuid,returnNumber:z.string().min(1).max(60),reason:z.string().max(500).nullable().optional()}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(201).json({data:await createSupplierReturn(req.tenant!.tenantId,{...p.data,actorUserId:req.auth!.userId})});
 }catch(e){return next(e);}
});
procurementRouter.post("/procurement/supplier-returns/:returnId/lines",requireTenantPermission("procurement.return.manage"),async(req,res,next)=>{
 try{const p=z.object({variantId:uuid,batchId:uuid.nullable().optional(),quantity:qty,reason:z.string().max(300).nullable().optional()}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(201).json({data:await addSupplierReturnLine(req.tenant!.tenantId,{returnId:req.params.returnId,...p.data})});
 }catch(e){return next(e);}
});
procurementRouter.post("/procurement/supplier-returns/:returnId/dispatch",requireTenantPermission("procurement.return.manage"),async(req,res,next)=>{
 try{return res.json({data:await dispatchSupplierReturn(req.tenant!.tenantId,{returnId:req.params.returnId,actorUserId:req.auth!.userId})});}
 catch(e){return next(e);}
});


procurementRouter.post("/procurement/supplier-returns/:returnId/receipt",requireTenantPermission("procurement.return.manage"),async(req,res,next)=>{
 try{
  const p=z.object({supplierReference:z.string().trim().min(1).max(120),receivedAt:z.string().datetime(),
   notes:z.string().trim().max(1000).nullable().optional(),idempotencyKey:z.string().min(12).max(120),
   lines:z.array(z.object({returnLineId:uuid,acceptedQuantity:z.string().regex(/^\\d{1,12}(\\.\\d{1,3})?$/),
    rejectedQuantity:z.string().regex(/^\\d{1,12}(\\.\\d{1,3})?$/),discrepancyReason:z.string().trim().max(500).nullable().optional()}).strict()).min(1).max(200)}).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(201).json({data:await recordSupplierReturnReceipt(req.tenant!.tenantId,{...p.data,returnId:req.params.returnId,actorUserId:req.auth!.userId})});
 }catch(e){return next(e);}
});
procurementRouter.get("/procurement/supplier-returns/:returnId/receipt",requireTenantPermission("procurement.return.manage"),async(req,res,next)=>{
 try{return res.json({data:await getSupplierReturnReceipt(req.tenant!.tenantId,req.params.returnId)});}catch(e){return next(e);}
});

procurementRouter.get("/procurement/reports/supplier-performance",requireTenantPermission("procurement.report.read"),async(req,res,next)=>{
 try{return res.json({data:await supplierPerformance(req.tenant!.tenantId)});}catch(e){return next(e);}
});
