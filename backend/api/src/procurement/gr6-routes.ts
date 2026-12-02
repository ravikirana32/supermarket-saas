import { Router } from "express";
import { z } from "zod";
import { requireAuth, requireRecentMfa } from "../auth/middleware.js";
import { resolveTenantContext } from "../tenancy/context.js";
import { requireTenantPermission } from "../tenancy/authorization.js";
import { addSupplierDocument, acknowledgeSupplierReturn, amendPurchaseOrder, approvePurchaseOrderStep,
 archiveSupplier, compareSupplierQuotes, recordSupplierCreditNote, setPurchaseApprovalPolicy, rejectPurchaseOrderStep,
 updateSupplierAddress, archiveSupplierContact, listSupplierDocuments, listPurchaseOrderVersions, getPurchaseApprovalPolicy,
 setSupplierPriceApprovalPolicy, approveSupplierPrice, listPendingSupplierPrices, recordSupplierDebitNote,
 settleSupplierCredit, supplierPerformanceExpanded, updateSupplierContact, listSupplierReturnSettlements } from "./gr6-service.js";

import { listSupplierDocumentExpiry,runSupplierDocumentExpirySweep,upsertSupplierDeliveryWindow,listSupplierDeliveryWindows,bookSupplierDelivery,matchSupplierInvoiceReceipt,createSupplierRebateAgreement,activateSupplierRebateAgreement,accrueSupplierRebateForInvoice,listSupplierRebateAccruals,transitionSupplierDeliveryBooking } from "./supplier-operations-service.js";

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


procurementGr6Router.get("/procurement/suppliers/:supplierId/documents/expiry",requireTenantPermission("procurement.supplier.read"),async(req,res,next)=>{
 try{const p=z.object({days:z.coerce.number().int().min(1).max(365).default(45)}).safeParse(req.query);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await listSupplierDocumentExpiry(req.tenant!.tenantId,req.params.supplierId,p.data.days)});}catch(e){return next(e);}
});
procurementGr6Router.post("/procurement/supplier-documents/expiry-sweep",requireTenantPermission("procurement.supplier.document.manage"),async(req,res,next)=>{
 try{return res.json({data:await runSupplierDocumentExpirySweep(req.tenant!.tenantId)});}catch(e){return next(e);}
});
procurementGr6Router.post("/procurement/supplier-delivery-windows",requireTenantPermission("procurement.supplier.manage"),async(req,res,next)=>{
 try{const p=z.object({supplierId:uuid,warehouseId:uuid,weekday:z.number().int().min(0).max(6),startTime:z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/),endTime:z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/),capacity:z.number().int().min(1).max(500).default(1),timezone:z.string().min(3).max(80).default("Asia/Kolkata"),effectiveFrom:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),effectiveTo:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional()}).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(201).json({data:await upsertSupplierDeliveryWindow(req.tenant!.tenantId,{...p.data,actorUserId:req.auth!.userId})});}catch(e){return next(e);}
});
procurementGr6Router.get("/procurement/suppliers/:supplierId/delivery-windows",requireTenantPermission("procurement.supplier.read"),async(req,res,next)=>{
 try{return res.json({data:await listSupplierDeliveryWindows(req.tenant!.tenantId,req.params.supplierId)});}catch(e){return next(e);}
});
procurementGr6Router.post("/procurement/supplier-delivery-bookings",requireTenantPermission("procurement.po.manage"),async(req,res,next)=>{
 try{const p=z.object({purchaseOrderId:uuid,windowId:uuid,scheduledStart:z.string().datetime({offset:true}),scheduledEnd:z.string().datetime({offset:true}),idempotencyKey:z.string().min(12).max(120),reference:z.string().max(120).nullable().optional(),notes:z.string().max(500).nullable().optional()}).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(201).json({data:await bookSupplierDelivery(req.tenant!.tenantId,{...p.data,actorUserId:req.auth!.userId})});}catch(e){return next(e);}
});
procurementGr6Router.post("/procurement/supplier-invoice-lines/:invoiceLineId/three-way-match",requireTenantPermission("finance.supplier.variance.manage"),async(req,res,next)=>{
 try{const p=z.object({purchaseOrderLineId:uuid,receiptLineId:uuid,invoiceQuantity:qty,matchedQuantity:qty,invoiceUnitPriceMinor:z.string().regex(/^(0|[1-9]\d{0,13})$/),idempotencyKey:z.string().min(12).max(120)}).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(201).json({data:await matchSupplierInvoiceReceipt(req.tenant!.tenantId,{invoiceLineId:req.params.invoiceLineId,...p.data,actorUserId:req.auth!.userId})});}catch(e){return next(e);}
});
procurementGr6Router.post("/procurement/supplier-rebates",requireTenantPermission("procurement.supplier.manage"),async(req,res,next)=>{
 try{const p=z.object({supplierId:uuid,agreementCode:z.string().min(2).max(60),rebateType:z.enum(["percent","per_unit"]),rebateValue:money.refine(v=>Number(v)>0),minimumPurchaseMinor:z.string().regex(/^\d{1,14}$/).default("0"),maximumRebateMinor:z.string().regex(/^\d{1,14}$/).nullable().optional(),currencyCode:z.string().length(3).default("INR"),effectiveFrom:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),effectiveTo:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),notes:z.string().max(500).nullable().optional()}).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(201).json({data:await createSupplierRebateAgreement(req.tenant!.tenantId,{...p.data,actorUserId:req.auth!.userId})});}catch(e){return next(e);}
});
procurementGr6Router.post("/procurement/supplier-rebates/:agreementId/activate",requireTenantPermission("procurement.supplier.manage"),requireRecentMfa,async(req,res,next)=>{
 try{return res.json({data:await activateSupplierRebateAgreement(req.tenant!.tenantId,req.params.agreementId,req.auth!.userId)});}catch(e){return next(e);}
});
procurementGr6Router.post("/procurement/supplier-rebates/:agreementId/invoices/:invoiceId/accrue",requireTenantPermission("procurement.supplier.manage"),async(req,res,next)=>{
 try{return res.status(201).json({data:await accrueSupplierRebateForInvoice(req.tenant!.tenantId,{agreementId:req.params.agreementId,invoiceId:req.params.invoiceId,actorUserId:req.auth!.userId})});}catch(e){return next(e);}
});
procurementGr6Router.get("/procurement/suppliers/:supplierId/rebate-accruals",requireTenantPermission("procurement.supplier.read"),async(req,res,next)=>{
 try{return res.json({data:await listSupplierRebateAccruals(req.tenant!.tenantId,req.params.supplierId)});}catch(e){return next(e);}
});

procurementGr6Router.post("/procurement/supplier-delivery-bookings/:bookingId/:status",requireTenantPermission("procurement.po.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const p=z.enum(["confirmed","arrived","received","cancelled"]).safeParse(req.params.status);if(!p.success)return res.status(400).json({error:"INVALID_DELIVERY_BOOKING_STATUS"});
  return res.json({data:await transitionSupplierDeliveryBooking(req.tenant!.tenantId,{bookingId:req.params.bookingId,status:p.data,actorUserId:req.auth!.userId})});}catch(e){return next(e);}
});
