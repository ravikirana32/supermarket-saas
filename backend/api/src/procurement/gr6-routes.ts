import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../auth/middleware.js";
import { resolveTenantContext } from "../tenancy/context.js";
import { requireTenantPermission } from "../tenancy/authorization.js";
import { addSupplierDocument, acknowledgeSupplierReturn, amendPurchaseOrder, approvePurchaseOrderStep,
 archiveSupplier, compareSupplierQuotes, recordSupplierCreditNote, setPurchaseApprovalPolicy, rejectPurchaseOrderStep,
 updateSupplierAddress, archiveSupplierContact, listSupplierDocuments, listPurchaseOrderVersions, getPurchaseApprovalPolicy,
 setSupplierPriceApprovalPolicy, approveSupplierPrice, listPendingSupplierPrices, recordSupplierDebitNote,
 settleSupplierCredit, supplierPerformanceExpanded, updateSupplierContact, listSupplierReturnSettlements } from "./gr6-service.js";

export const procurementGr6Router=Router();
procurementGr6Router.use(requireAuth,resolveTenantContext);
const uuid=z.string().uuid();
const qty=z.string().regex(/^\d{1,12}(\.\d{1,3})?$/).refine(v=>Number(v)>0);
const money=z.string().regex(/^\d{1,12}(\.\d{1,4})?$/);
procurementGr6Router.get("/procurement/variants/:variantId/supplier-quotes",requireTenantPermission("procurement.supplier.read"),async(req,res,next)=>{
 try{const p=z.object({quantity:qty,currencyCode:z.string().length(3).optional()}).safeParse(req.query);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await compareSupplierQuotes(req.tenant!.tenantId,{variantId:req.params.variantId,...p.data})});}catch(e){return next(e);}
});
procurementGr6Router.put("/procurement/supplier-price-approval-policy",requireTenantPermission("procurement.supplier.price.policy.manage"),async(req,res,next)=>{
 try{const p=z.object({requireApproval:z.boolean()}).safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await setSupplierPriceApprovalPolicy(req.tenant!.tenantId,{...p.data,actorUserId:req.auth!.userId})});}catch(e){return next(e);}
});
procurementGr6Router.get("/procurement/supplier-prices/pending",requireTenantPermission("procurement.supplier.price.approve"),async(req,res,next)=>{
 try{return res.json({data:await listPendingSupplierPrices(req.tenant!.tenantId)});}catch(e){return next(e);}
});
procurementGr6Router.post("/procurement/supplier-prices/:priceId/approve",requireTenantPermission("procurement.supplier.price.approve"),async(req,res,next)=>{
 try{return res.json({data:await approveSupplierPrice(req.tenant!.tenantId,{priceId:req.params.priceId,actorUserId:req.auth!.userId})});}catch(e){return next(e);}
});
procurementGr6Router.get("/procurement/approval-policy",requireTenantPermission("procurement.po.policy.manage"),async(req,res,next)=>{
 try{return res.json({data:await getPurchaseApprovalPolicy(req.tenant!.tenantId)});}catch(e){return next(e);}
});
procurementGr6Router.put("/procurement/approval-policy",requireTenantPermission("procurement.po.policy.manage"),async(req,res,next)=>{
 try{const p=z.object({approvalThreshold:money,approvalLevels:z.number().int().min(1).max(5),preventSelfApproval:z.boolean().default(true)}).safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await setPurchaseApprovalPolicy(req.tenant!.tenantId,{...p.data,actorUserId:req.auth!.userId})});}catch(e){return next(e);}
});
procurementGr6Router.get("/procurement/purchase-orders/:purchaseOrderId/versions",requireTenantPermission("procurement.po.read"),async(req,res,next)=>{
 try{return res.json({data:await listPurchaseOrderVersions(req.tenant!.tenantId,req.params.purchaseOrderId)});}catch(e){return next(e);}
});
procurementGr6Router.post("/procurement/purchase-orders/:purchaseOrderId/approve-step",requireTenantPermission("procurement.po.approve"),async(req,res,next)=>{
 try{const p=z.object({comments:z.string().max(500).optional()}).safeParse(req.body??{});if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await approvePurchaseOrderStep(req.tenant!.tenantId,{purchaseOrderId:req.params.purchaseOrderId,actorUserId:req.auth!.userId,comments:p.data.comments})});}catch(e){return next(e);}
});
procurementGr6Router.post("/procurement/purchase-orders/:purchaseOrderId/reject-step",requireTenantPermission("procurement.po.approve"),async(req,res,next)=>{
 try{const p=z.object({comments:z.string().max(500).optional()}).safeParse(req.body??{});if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await rejectPurchaseOrderStep(req.tenant!.tenantId,{purchaseOrderId:req.params.purchaseOrderId,actorUserId:req.auth!.userId,comments:p.data.comments})});}catch(e){return next(e);}
});
procurementGr6Router.put("/procurement/purchase-orders/:purchaseOrderId/amend",requireTenantPermission("procurement.po.amend"),async(req,res,next)=>{
 try{const p=z.object({reason:z.string().min(5).max(500),lines:z.array(z.object({supplierProductId:uuid,orderedQuantity:qty,unitPrice:money})).min(1).max(500)}).safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await amendPurchaseOrder(req.tenant!.tenantId,{purchaseOrderId:req.params.purchaseOrderId,actorUserId:req.auth!.userId,...p.data})});}catch(e){return next(e);}
});
procurementGr6Router.post("/procurement/supplier-returns/:returnId/acknowledge",requireTenantPermission("procurement.return.settle"),async(req,res,next)=>{
 try{const p=z.object({status:z.enum(["accepted","rejected","disputed"]),supplierReference:z.string().max(120).optional(),notes:z.string().max(500).optional()}).safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await acknowledgeSupplierReturn(req.tenant!.tenantId,{returnId:req.params.returnId,actorUserId:req.auth!.userId,...p.data})});}catch(e){return next(e);}
});
procurementGr6Router.post("/procurement/supplier-returns/:returnId/credit-note",requireTenantPermission("procurement.return.settle"),async(req,res,next)=>{
 try{const p=z.object({creditNoteNumber:z.string().min(1).max(80),creditAmount:money.refine(v=>Number(v)>0),currencyCode:z.string().length(3).default("INR")}).safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(201).json({data:await recordSupplierCreditNote(req.tenant!.tenantId,{returnId:req.params.returnId,actorUserId:req.auth!.userId,...p.data})});}catch(e){return next(e);}
});
procurementGr6Router.get("/procurement/supplier-returns/:returnId/settlements",requireTenantPermission("procurement.return.settle"),async(req,res,next)=>{
 try{return res.json({data:await listSupplierReturnSettlements(req.tenant!.tenantId,req.params.returnId)});}catch(e){return next(e);}
});
procurementGr6Router.post("/procurement/supplier-returns/:returnId/debit-note",requireTenantPermission("procurement.return.settle"),async(req,res,next)=>{
 try{const p=z.object({debitNoteNumber:z.string().min(1).max(80),debitAmount:money.refine(v=>Number(v)>0)}).safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(201).json({data:await recordSupplierDebitNote(req.tenant!.tenantId,{returnId:req.params.returnId,actorUserId:req.auth!.userId,...p.data})});}catch(e){return next(e);}
});
procurementGr6Router.post("/procurement/supplier-returns/:returnId/settlements",requireTenantPermission("procurement.return.settle"),async(req,res,next)=>{
 try{const p=z.object({amount:money.refine(v=>Number(v)>0),idempotencyKey:z.string().min(8).max(120),settlementReference:z.string().max(120).optional()}).safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await settleSupplierCredit(req.tenant!.tenantId,{returnId:req.params.returnId,actorUserId:req.auth!.userId,...p.data})});}catch(e){return next(e);}
});
procurementGr6Router.put("/procurement/suppliers/:supplierId/contacts/:contactId",requireTenantPermission("procurement.supplier.manage"),async(req,res,next)=>{
 try{const p=z.object({fullName:z.string().min(1).max(140),roleTitle:z.string().max(100).nullable().optional(),email:z.string().email().max(254).nullable().optional(),phone:z.string().max(30).nullable().optional(),isPrimary:z.boolean().default(false)}).safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await updateSupplierContact(req.tenant!.tenantId,{supplierId:req.params.supplierId,contactId:req.params.contactId,...p.data})});}catch(e){return next(e);}
});
procurementGr6Router.put("/procurement/suppliers/:supplierId/addresses/:addressId",requireTenantPermission("procurement.supplier.manage"),async(req,res,next)=>{
 try{const p=z.object({addressType:z.enum(["registered","billing","shipping","warehouse"]),line1:z.string().min(1).max(180),line2:z.string().max(180).nullable().optional(),city:z.string().min(1).max(100),stateCode:z.string().max(20).nullable().optional(),postalCode:z.string().max(20).nullable().optional(),countryCode:z.string().length(2).default("IN"),isPrimary:z.boolean().default(false)}).safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await updateSupplierAddress(req.tenant!.tenantId,{supplierId:req.params.supplierId,addressId:req.params.addressId,...p.data})});}catch(e){return next(e);}
});
procurementGr6Router.post("/procurement/suppliers/:supplierId/contacts/:contactId/archive",requireTenantPermission("procurement.supplier.manage"),async(req,res,next)=>{
 try{return res.json({data:await archiveSupplierContact(req.tenant!.tenantId,{supplierId:req.params.supplierId,contactId:req.params.contactId})});}catch(e){return next(e);}
});
procurementGr6Router.get("/procurement/suppliers/:supplierId/documents",requireTenantPermission("procurement.supplier.read"),async(req,res,next)=>{
 try{return res.json({data:await listSupplierDocuments(req.tenant!.tenantId,req.params.supplierId)});}catch(e){return next(e);}
});
procurementGr6Router.post("/procurement/suppliers/:supplierId/archive",requireTenantPermission("procurement.supplier.archive"),async(req,res,next)=>{
 try{return res.json({data:await archiveSupplier(req.tenant!.tenantId,req.params.supplierId)});}catch(e){return next(e);}
});
procurementGr6Router.post("/procurement/suppliers/:supplierId/documents",requireTenantPermission("procurement.supplier.document.manage"),async(req,res,next)=>{
 try{const p=z.object({documentType:z.string().min(1).max(40),fileName:z.string().min(1).max(180),storageKey:z.string().min(1).max(500),mimeType:z.string().max(120).nullable().optional(),expiresOn:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional()}).safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(201).json({data:await addSupplierDocument(req.tenant!.tenantId,{supplierId:req.params.supplierId,actorUserId:req.auth!.userId,...p.data})});}catch(e){return next(e);}
});
procurementGr6Router.get("/procurement/reports/supplier-performance-expanded",requireTenantPermission("procurement.report.read"),async(req,res,next)=>{
 try{return res.json({data:await supplierPerformanceExpanded(req.tenant!.tenantId)});}catch(e){return next(e);}
});
