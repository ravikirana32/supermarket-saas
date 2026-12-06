import {Router} from "express";
import {createHmac,timingSafeEqual,createHash} from "node:crypto";
import {z} from "zod";
import {requireAuth,requireRecentMfa} from "../auth/middleware.js";
import {resolveTenantContext} from "../tenancy/context.js";
import {requireTenantPermission} from "../tenancy/authorization.js";
import {resolveStoreContext} from "../stores/middleware.js";
import {requireStorePermission} from "../stores/authorization.js";
import {listStoreMarketplacePickups,markStoreMarketplacePickupReady,collectStoreMarketplacePickup} from "./marketplace-pickup-service.js";
import {listStorePickupWindows,createStorePickupWindow,cancelStorePickupWindow} from "./store-pickup-availability-service.js";
import {env} from "../config/env.js";
import {rateLimit} from "../security/rate-limit.js";
import {verifyRefundDisputeWebhookSignature} from "../billing/refund-dispute-webhook-contract.js";
import {syncCommerceOrderDisputeWebhook,listStoreOrderDisputes,getStoreOrderDispute,addOrderDisputeEvidence,transitionOrderDispute,listCustomerOrderDisputes,listStoreDisputeEvidenceManualReview,recordStoreDisputeEvidenceManualReview,listStoreDisputeEvidenceManualReviewHistory} from "./dispute-service.js";
import {submitCommerceOrderDisputeEvidence,reconcileCommerceOrderDisputeEvidenceSubmission} from "./dispute-provider-evidence-service.js";
import {listAvailableDeliverySlots} from "../delivery/service.js";
import {getCustomerProfile,getOrCreateCart,addCartLine,updateCartLine,getCart,quoteCartDelivery,checkoutCart,
 confirmOrderPayment,cancelOrder,listCustomerOrders,getCustomerOrder,listStoreOrders,transitionStoreOrder,
 listCustomerAddresses,saveCustomerAddress,setDefaultCustomerAddress,deleteCustomerAddress,
 getCustomerPreferences,updateCustomerPreferences,createCommercePaymentSession} from "./service.js";
import {createOrderCancellationRequest,listCustomerCancellationRequests,listCustomerReturnableLines,listStoreCancellationRequests,reviewOrderCancellationRequest,completeOrderReturnInspection,confirmCommerceOrderRefund,confirmManualCommerceOrderRefund,reconcileRazorpayCommerceOrderRefund,retryRazorpayCommerceOrderRefund} from "./cancellation-service.js";
import {listReturnInspectionLines,inspectOrderReturnLine} from "./return-service.js";
import {createOrderExchangeSettlementPaymentSession,confirmOrderExchangeSettlementPayment,reconcileOrderExchangeSettlementPayment,dispatchOrderExchangeSettlementRefund,confirmOrderExchangeSettlementRefund} from "./exchange-settlement-payment-service.js";
import {createOrderExchangeReplacementFulfilment,dispatchOrderExchangeReplacementFulfilment,getOrderExchangeReplacementFulfilment,assignOrderExchangeReplacementTracking,issueExchangeReplacementDeliveryProofOtp,submitExchangeReplacementDeliveryProof,getExchangeReplacementDeliveryProofPhoto,getCustomerOrderExchangeFulfilmentStatus} from "./exchange-replacement-fulfilment-service.js";
import {createOrderExchangeQuote,acceptOrderExchangeQuote,cancelOrderExchangeQuote,listCustomerOrderExchangeQuotes,getCustomerOrderExchangeSettlementStatus} from "./exchange-service.js";
import {reserveOrderExchangeReplacementStock,listOrderExchangeReplacementReservations,recoverOrderExchangeReplacementStockReservation,compensateOrderExchangeReplacementStockReservation} from "./exchange-replacement-reservation-service.js";
import {processOrderExchangeInspectionInventoryEffects} from "./exchange-inspection-service.js";
import {listStoreOrderExchangeQuotes,listStoreOrderExchangeInspectionLines,inspectOrderExchangeReturnLine,completeOrderExchangeInspection} from "./exchange-inspection-service.js";
import {verifyRazorpayPaymentLinkCallback,verifyRazorpayPaymentLinkWebhook} from "./razorpay-payment-service.js";
import {verifyRazorpayRefundWebhook} from "../billing/razorpay-refund-adapter.js";
import {createExchangeReplacementCarrierShipment,reconcileExchangeReplacementCarrierShipment} from "../delivery/carrier-adapter.js";

declare global { namespace Express { interface Request { rawBody?:Buffer; } } }
export const commerceRouter=Router();
const profile=z.object({displayName:z.string().trim().min(2).max(180),
 email:z.string().email().nullable().optional(),phone:z.string().trim().min(7).max(32).nullable().optional()});
const address=z.object({recipientName:z.string().trim().min(2).max(180),phone:z.string().trim().min(7).max(32),
 line1:z.string().trim().min(3).max(180),line2:z.string().max(180).nullable().optional(),
 locality:z.string().max(120).nullable().optional(),city:z.string().trim().min(2).max(100),
 district:z.string().max(100).nullable().optional(),stateCode:z.string().length(2),
 postalCode:z.string().trim().min(4).max(12),countryCode:z.string().length(2).default("IN"),
 latitude:z.number().min(-90).max(90).nullable().optional(),longitude:z.number().min(-180).max(180).nullable().optional()
}).refine(v=>(v.latitude==null)===(v.longitude==null),{message:"Latitude and longitude must be supplied together"});

commerceRouter.post("/commerce/payment-adapter/confirm",async(req,res,next)=>{
 try{
  if(!env.PAYMENT_ADAPTER_SECRET)return res.status(503).json({error:"PAYMENT_ADAPTER_NOT_CONFIGURED"});
  const signature=String(req.header("x-payment-signature")??"").toLowerCase(),raw=req.rawBody;
  if(!raw||!/^[a-f0-9]{64}$/.test(signature))return res.status(401).json({error:"PAYMENT_SIGNATURE_REQUIRED"});
  const expected=createHmac("sha256",env.PAYMENT_ADAPTER_SECRET).update(raw).digest(),supplied=Buffer.from(signature,"hex");
  if(supplied.length!==expected.length||!timingSafeEqual(supplied,expected))return res.status(401).json({error:"PAYMENT_SIGNATURE_INVALID"});
  const p=z.object({tenantId:z.string().uuid(),paymentId:z.string().uuid(),providerCode:z.string().min(2).max(60),
   providerEventId:z.string().min(4).max(160),providerReference:z.string().min(4).max(160),
   amountMinor:z.string().regex(/^\d{1,14}$/),currencyCode:z.string().length(3),success:z.boolean()}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  const result=await confirmOrderPayment(p.data.tenantId,{...p.data,payloadHash:createHash("sha256").update(raw).digest("hex")});
  return res.json({data:result});
 }catch(e){return next(e);}
});

commerceRouter.post("/commerce/payment-adapter/refund-confirm",rateLimit({windowMs:60_000,max:120}),async(req,res,next)=>{
 try{
  if(!env.PAYMENT_ADAPTER_SECRET)return res.status(503).json({error:"PAYMENT_ADAPTER_NOT_CONFIGURED"});
  const signature=String(req.header("x-payment-signature")??"").toLowerCase(),raw=req.rawBody;
  if(!raw||!/^[a-f0-9]{64}$/.test(signature))return res.status(401).json({error:"PAYMENT_SIGNATURE_REQUIRED"});
  const expected=createHmac("sha256",env.PAYMENT_ADAPTER_SECRET).update(raw).digest(),supplied=Buffer.from(signature,"hex");
  if(supplied.length!==expected.length||!timingSafeEqual(supplied,expected))return res.status(401).json({error:"PAYMENT_SIGNATURE_INVALID"});
  const p=z.object({tenantId:z.string().uuid(),refundId:z.string().uuid(),providerCode:z.string().min(2).max(60),
   providerEventId:z.string().min(4).max(180),providerReference:z.string().min(3).max(180),
   amountMinor:z.string().regex(/^[1-9][0-9]{0,17}$/),currencyCode:z.string().length(3),success:z.boolean()}).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  const result=await confirmCommerceOrderRefund(p.data.tenantId,{...p.data,payloadHash:createHash("sha256").update(raw).digest("hex")});
  return res.status(result.replayed?200:202).json({data:result});
 }catch(e){return next(e);}
});

commerceRouter.post("/commerce/payment-adapter/disputes/webhook",rateLimit({windowMs:60_000,max:120}),async(req,res,next)=>{
 try{
  if(!env.REFUND_DISPUTE_WEBHOOK_SECRET)return res.status(503).json({error:"REFUND_DISPUTE_WEBHOOK_NOT_CONFIGURED"});
  const raw=req.rawBody,signature=String(req.header("x-dispute-signature")??"");
  if(!raw||!signature)return res.status(401).json({error:"WEBHOOK_SIGNATURE_REQUIRED"});
  if(!verifyRefundDisputeWebhookSignature(raw,signature,env.REFUND_DISPUTE_WEBHOOK_SECRET))return res.status(401).json({error:"WEBHOOK_SIGNATURE_INVALID"});
  const p=z.object({tenantId:z.string().uuid(),providerCode:z.string().trim().regex(/^[a-zA-Z0-9_-]{2,60}$/),
   providerDisputeId:z.string().trim().min(3).max(180),providerEventId:z.string().trim().min(3).max(180),
   providerPaymentReference:z.string().trim().min(3).max(180),amountMinor:z.string().regex(/^[1-9][0-9]{0,17}$/),
   currencyCode:z.string().length(3),reasonCode:z.string().trim().min(2).max(80),
   status:z.enum(["needs_response","under_review","won","lost","closed"]),
   evidenceDueAt:z.string().datetime().nullable().optional(),occurredAt:z.string().datetime()}).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  const result=await syncCommerceOrderDisputeWebhook(p.data.tenantId,{...p.data,
   payloadHash:createHash("sha256").update(raw).digest("hex")});
  return res.status(result.replayed?200:202).json({data:result});
 }catch(e){return next(e);}
});

commerceRouter.get("/commerce/razorpay/payment-link/return",rateLimit({windowMs:60_000,max:120}),async(req,res,next)=>{
 try{
  if(!env.RAZORPAY_KEY_ID||!env.RAZORPAY_KEY_SECRET||!env.RAZORPAY_PAYMENT_RETURN_URL)
   return res.status(503).json({error:"RAZORPAY_STANDARD_CHECKOUT_NOT_CONFIGURED"});
  const p=z.object({razorpay_payment_id:z.string().min(8).max(80),razorpay_payment_link_id:z.string().min(8).max(80),
   razorpay_payment_link_reference_id:z.string().trim().min(1).max(40),razorpay_payment_link_status:z.string().min(3).max(32),
   razorpay_signature:z.string().regex(/^[a-f0-9]{64}$/i)}).safeParse(req.query);
  if(!p.success)return res.status(400).json({error:"RAZORPAY_PAYMENT_LINK_CALLBACK_INVALID",details:p.error.flatten()});
  const verified=await verifyRazorpayPaymentLinkCallback({paymentLinkId:p.data.razorpay_payment_link_id,
   paymentId:p.data.razorpay_payment_id,referenceId:p.data.razorpay_payment_link_reference_id,
   status:p.data.razorpay_payment_link_status,signature:p.data.razorpay_signature,
   keyId:env.RAZORPAY_KEY_ID,keySecret:env.RAZORPAY_KEY_SECRET,returnOrigin:new URL(env.RAZORPAY_PAYMENT_RETURN_URL).origin});
  const exchangeResult=await confirmOrderExchangeSettlementPayment(verified.tenantId,{settlementId:verified.paymentId,quoteId:verified.orderId,
   paymentLinkId:verified.paymentLinkId,providerReference:verified.providerReference,amountMinor:verified.amountMinor,currencyCode:verified.currencyCode,
   providerEventId:"razorpay-exchange-return:"+verified.paymentLinkId+":"+verified.providerReference,payloadHash:verified.payloadHash});
  const result=exchangeResult??await confirmOrderPayment(verified.tenantId,{paymentId:verified.paymentId,providerCode:"razorpay",
   providerEventId:"razorpay-payment-link-return:"+verified.paymentLinkId+":"+verified.providerReference,
   providerReference:verified.providerReference,amountMinor:verified.amountMinor,currencyCode:verified.currencyCode,
   payloadHash:verified.payloadHash,success:true,providerSessionId:verified.paymentLinkId});
  const redirect=new URL(verified.returnUrl);redirect.searchParams.set("payment_status",result.paymentStatus??"paid");
  return res.redirect(303,redirect.toString());
 }catch(e){return next(e);}
});
commerceRouter.post("/commerce/razorpay/payment-links/webhook",rateLimit({windowMs:60_000,max:120}),async(req,res,next)=>{
 try{
  if(!env.RAZORPAY_KEY_ID||!env.RAZORPAY_KEY_SECRET||!env.RAZORPAY_PAYMENT_LINK_WEBHOOK_SECRET||!env.RAZORPAY_PAYMENT_RETURN_URL)
   return res.status(503).json({error:"RAZORPAY_STANDARD_CHECKOUT_NOT_CONFIGURED"});
  const raw=req.rawBody,signature=String(req.header("x-razorpay-signature")??""),eventId=String(req.header("x-razorpay-event-id")??"");
  if(!raw||!signature||!eventId)return res.status(401).json({error:"RAZORPAY_WEBHOOK_SIGNATURE_REQUIRED"});
  const verified=await verifyRazorpayPaymentLinkWebhook(raw,signature,eventId,{keyId:env.RAZORPAY_KEY_ID,
   keySecret:env.RAZORPAY_KEY_SECRET,webhookSecret:env.RAZORPAY_PAYMENT_LINK_WEBHOOK_SECRET,
   returnOrigin:new URL(env.RAZORPAY_PAYMENT_RETURN_URL).origin});
  if(verified.ignored)return res.json({data:verified});
  const exchangeResult=await confirmOrderExchangeSettlementPayment(verified.tenantId,{settlementId:verified.paymentId,quoteId:verified.orderId,
   paymentLinkId:verified.paymentLinkId,providerReference:verified.providerReference,amountMinor:verified.amountMinor,currencyCode:verified.currencyCode,
   providerEventId:verified.eventId,payloadHash:verified.payloadHash});
  const result=exchangeResult??await confirmOrderPayment(verified.tenantId,{paymentId:verified.paymentId,providerCode:"razorpay",
   providerEventId:verified.eventId,providerReference:verified.providerReference,amountMinor:verified.amountMinor,
   currencyCode:verified.currencyCode,payloadHash:verified.payloadHash,success:true,providerSessionId:verified.paymentLinkId});
  return res.json({data:{...result,event:verified.event}});
 }catch(e){return next(e);}
});

commerceRouter.post("/commerce/razorpay/refunds/webhook",rateLimit({windowMs:60_000,max:120}),async(req,res,next)=>{
 try{
  if(env.RAZORPAY_REFUNDS_ENABLED!=="true"||!env.RAZORPAY_KEY_ID||!env.RAZORPAY_KEY_SECRET||!env.RAZORPAY_REFUND_WEBHOOK_SECRET)
   return res.status(503).json({error:"RAZORPAY_REFUNDS_NOT_CONFIGURED"});
  const raw=req.rawBody,signature=String(req.header("x-razorpay-signature")??""),eventId=String(req.header("x-razorpay-event-id")??"");
  if(!raw||!signature||!eventId)return res.status(401).json({error:"RAZORPAY_REFUND_WEBHOOK_SIGNATURE_REQUIRED"});
  const verified=await verifyRazorpayRefundWebhook(raw,signature,eventId,{keyId:env.RAZORPAY_KEY_ID,
   keySecret:env.RAZORPAY_KEY_SECRET,webhookSecret:env.RAZORPAY_REFUND_WEBHOOK_SECRET});
  if(verified.ignored)return res.json({data:verified});
  const exchangeResult=await confirmOrderExchangeSettlementRefund(verified.tenantId,{refundId:verified.refundId,providerCode:"razorpay",
   providerEventId:verified.eventId,providerReference:verified.providerReference,paymentId:verified.paymentId,
   amountMinor:verified.amountMinor,currencyCode:verified.currencyCode,payloadHash:verified.payloadHash,success:verified.success});
  const result=exchangeResult??await confirmCommerceOrderRefund(verified.tenantId,{refundId:verified.refundId,providerCode:"razorpay",
   providerEventId:verified.eventId,providerReference:verified.providerReference,amountMinor:verified.amountMinor,
   currencyCode:verified.currencyCode,payloadHash:verified.payloadHash,success:verified.success});
  return res.json({data:{...result,event:verified.event}});
 }catch(e){return next(e);}
});

commerceRouter.use("/commerce",requireAuth,resolveTenantContext);
const customerAddress=z.object({
 id:z.string().uuid().optional(),label:z.string().trim().min(1).max(60).default("Home"),
 recipientName:z.string().trim().min(2).max(180),phone:z.string().trim().min(7).max(32),
 line1:z.string().trim().min(3).max(180),line2:z.string().max(180).nullable().optional(),
 locality:z.string().max(120).nullable().optional(),city:z.string().trim().min(2).max(100),
 district:z.string().max(100).nullable().optional(),stateCode:z.string().length(2).transform(v=>v.toUpperCase()),
 postalCode:z.string().trim().min(4).max(12),countryCode:z.string().length(2).default("IN").transform(v=>v.toUpperCase()),
 isDefault:z.boolean().default(false)
}).strict();
commerceRouter.get("/commerce/customer/addresses",requireTenantPermission("commerce.cart.manage"),async(req,res,next)=>{
 try{return res.json({data:await listCustomerAddresses(req.tenant!.tenantId,req.auth!.userId)});}catch(e){return next(e);}
});
commerceRouter.post("/commerce/customer/addresses",requireTenantPermission("commerce.cart.manage"),async(req,res,next)=>{
 try{const p=customerAddress.safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
 return res.status(201).json({data:await saveCustomerAddress(req.tenant!.tenantId,req.auth!.userId,p.data)});}catch(e){return next(e);}
});
commerceRouter.put("/commerce/customer/addresses/:addressId",requireTenantPermission("commerce.cart.manage"),async(req,res,next)=>{
 try{const p=customerAddress.extend({id:z.string().uuid().optional()}).safeParse({...req.body,id:req.params.addressId});if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
 return res.json({data:await saveCustomerAddress(req.tenant!.tenantId,req.auth!.userId,p.data)});}catch(e){return next(e);}
});
commerceRouter.post("/commerce/customer/addresses/:addressId/default",requireTenantPermission("commerce.cart.manage"),async(req,res,next)=>{
 try{return res.json({data:await setDefaultCustomerAddress(req.tenant!.tenantId,req.auth!.userId,req.params.addressId)});}catch(e){return next(e);}
});
commerceRouter.delete("/commerce/customer/addresses/:addressId",requireTenantPermission("commerce.cart.manage"),async(req,res,next)=>{
 try{return res.json({data:await deleteCustomerAddress(req.tenant!.tenantId,req.auth!.userId,req.params.addressId)});}catch(e){return next(e);}
});
const customerPreferences=z.object({
 orderUpdates:z.boolean().default(true),promotions:z.boolean().default(false),
 preferredLocale:z.string().trim().min(2).max(20).nullable().optional()
}).strict();
commerceRouter.get("/commerce/customer/preferences",requireTenantPermission("commerce.cart.manage"),async(req,res,next)=>{
 try{return res.json({data:await getCustomerPreferences(req.tenant!.tenantId,req.auth!.userId)});}catch(e){return next(e);}
});
commerceRouter.put("/commerce/customer/preferences",requireTenantPermission("commerce.cart.manage"),async(req,res,next)=>{
 try{const p=customerPreferences.safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
 return res.json({data:await updateCustomerPreferences(req.tenant!.tenantId,req.auth!.userId,{orderUpdates:p.data.orderUpdates,
  promotions:p.data.promotions,preferredLocale:p.data.preferredLocale??null})});}catch(e){return next(e);}
});
commerceRouter.get("/commerce/payments/:paymentId/status",requireTenantPermission("commerce.order.read"),async(req,res,next)=>{
 try{
  const p=z.string().uuid().safeParse(req.params.paymentId);
  if(!p.success)return res.status(400).json({error:"INVALID_PAYMENT_ID"});
  return res.json({data:await getCommercePaymentStatus(req.tenant!.tenantId,req.auth!.userId,p.data)});
 }catch(e){return next(e);}
});
const razorpayDirectEnabled=()=>env.RAZORPAY_STANDARD_CHECKOUT_ENABLED==="true"&&Boolean(env.RAZORPAY_KEY_ID&&env.RAZORPAY_KEY_SECRET&&env.RAZORPAY_PAYMENT_RETURN_URL&&env.RAZORPAY_PAYMENT_CALLBACK_URL);
const paymentAdapterEnabled=()=>Boolean(env.PAYMENT_ADAPTER_SESSION_URL&&env.PAYMENT_ADAPTER_PROVIDER_CODE&&env.PAYMENT_ADAPTER_SECRET&&env.PAYMENT_ADAPTER_RETURN_URL&&env.PAYMENT_ADAPTER_CALLBACK_URL&&env.PAYMENT_ADAPTER_CHECKOUT_ORIGINS);
commerceRouter.get("/commerce/payment/session-config",requireTenantPermission("commerce.cart.manage"),(req,res)=>{
 const direct=razorpayDirectEnabled(),adapter=paymentAdapterEnabled();
 return res.json({data:{enabled:direct||adapter,providerCode:direct?"razorpay":adapter?env.PAYMENT_ADAPTER_PROVIDER_CODE:null}});
});
commerceRouter.post("/commerce/payments/:paymentId/session",requireTenantPermission("commerce.cart.manage"),async(req,res,next)=>{
 try{
  const p=z.object({paymentId:z.string().uuid()}).safeParse({paymentId:req.params.paymentId});
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  const direct=razorpayDirectEnabled(),adapter=paymentAdapterEnabled();
  if(!direct&&!adapter)return res.status(503).json({error:"PAYMENT_SESSION_PROVIDER_NOT_CONFIGURED"});
  const config=direct?{adapterUrl:"",providerCode:"razorpay",secret:env.RAZORPAY_KEY_SECRET!,
   returnUrl:env.RAZORPAY_PAYMENT_RETURN_URL!,callbackUrl:env.RAZORPAY_PAYMENT_CALLBACK_URL!,
   allowedCheckoutOrigins:["https://rzp.io"]}:{adapterUrl:env.PAYMENT_ADAPTER_SESSION_URL!,
   providerCode:env.PAYMENT_ADAPTER_PROVIDER_CODE!,secret:env.PAYMENT_ADAPTER_SECRET!,
   returnUrl:env.PAYMENT_ADAPTER_RETURN_URL!,callbackUrl:env.PAYMENT_ADAPTER_CALLBACK_URL!,
   allowedCheckoutOrigins:env.PAYMENT_ADAPTER_CHECKOUT_ORIGINS!.split(",").map(x=>x.trim()).filter(Boolean)};
  const data=await createCommercePaymentSession(req.tenant!.tenantId,req.auth!.userId,p.data.paymentId,config);
  return res.json({data});
 }catch(e){return next(e);}
});
commerceRouter.get("/commerce/customer/profile",requireTenantPermission("commerce.cart.manage"),async(req,res,next)=>{
 try{return res.json({data:await getCustomerProfile(req.tenant!.tenantId,req.auth!.userId)});}catch(e){return next(e);}
});
commerceRouter.get("/commerce/delivery/slots",requireTenantPermission("commerce.cart.manage"),async(req,res,next)=>{
 try{const p=z.object({storeId:z.string().uuid(),from:z.string().datetime(),to:z.string().datetime()}).safeParse(req.query);
 if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
 return res.json({data:await listAvailableDeliverySlots(req.tenant!.tenantId,p.data.storeId,p.data.from,p.data.to)});
 }catch(e){return next(e);}
});
commerceRouter.post("/commerce/carts",requireTenantPermission("commerce.cart.manage"),async(req,res,next)=>{
 try{
  const p=z.object({storeId:z.string().uuid(),profile}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(201).json({data:await getOrCreateCart(req.tenant!.tenantId,req.auth!.userId,{storeId:p.data.storeId,profile:p.data.profile})});
 }catch(e){return next(e);}
});
commerceRouter.get("/commerce/carts/:cartId",requireTenantPermission("commerce.cart.manage"),async(req,res,next)=>{
 try{return res.json({data:await getCart(req.tenant!.tenantId,req.auth!.userId,req.params.cartId)});}catch(e){return next(e);}
});
commerceRouter.post("/commerce/carts/:cartId/lines",requireTenantPermission("commerce.cart.manage"),async(req,res,next)=>{
 try{
  const p=z.object({variantId:z.string().uuid(),quantity:z.string().regex(/^\d{1,9}(\.\d{1,3})?$/)}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(201).json({data:await addCartLine(req.tenant!.tenantId,req.auth!.userId,{cartId:req.params.cartId,...p.data})});
 }catch(e){return next(e);}
});
commerceRouter.patch("/commerce/carts/:cartId/lines/:lineId",requireTenantPermission("commerce.cart.manage"),async(req,res,next)=>{
 try{
  const p=z.object({quantity:z.string().regex(/^\d{1,9}(\.\d{1,3})?$/).nullable()}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await updateCartLine(req.tenant!.tenantId,req.auth!.userId,{cartId:req.params.cartId,lineId:req.params.lineId,quantity:p.data.quantity})});
 }catch(e){return next(e);}
});
commerceRouter.post("/commerce/delivery/quote",requireTenantPermission("commerce.cart.manage"),async(req,res,next)=>{
 try{const p=z.object({cartId:z.string().uuid(),address,paymentMethod:z.enum(["online","cash_on_delivery"]),
  deliverySlotId:z.string().uuid().nullable().optional()}).safeParse(req.body);
 if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
 return res.json({data:await quoteCartDelivery(req.tenant!.tenantId,req.auth!.userId,{...p.data,
  deliverySlotId:p.data.deliverySlotId??null})});
 }catch(e){return next(e);}
});
commerceRouter.post("/commerce/checkout",requireTenantPermission("commerce.cart.manage"),async(req,res,next)=>{
 try{
  const p=z.object({cartId:z.string().uuid(),idempotencyKey:z.string().min(12).max(120),
   paymentMethod:z.enum(["online","cash_on_delivery"]),providerCode:z.string().trim().min(2).max(60).nullable().optional(),
   fulfilmentMethod:z.enum(["pickup","delivery"]),address:address.nullable().optional(),deliverySlotId:z.string().uuid().nullable().optional(),
   customerNote:z.string().max(500).nullable().optional(),promotionCode:z.string().trim().min(2).max(60).nullable().optional(),promotionCodes:z.array(z.string().trim().min(2).max(60)).max(3).optional(),loyaltyPointsToRedeem:z.string().regex(/^[1-9][0-9]{0,11}$/).nullable().optional(),profile}).superRefine((v,ctx)=>{
    if(v.paymentMethod==="online"&&!v.providerCode)ctx.addIssue({code:z.ZodIssueCode.custom,path:["providerCode"],message:"Payment provider is required"});
    if(v.fulfilmentMethod==="delivery"&&!v.address)ctx.addIssue({code:z.ZodIssueCode.custom,path:["address"],message:"Delivery address is required"});
   }).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  if(p.data.paymentMethod==="online"){
   const direct=razorpayDirectEnabled(),adapter=paymentAdapterEnabled();
   if(!direct&&!adapter)return res.status(503).json({error:"PAYMENT_SESSION_PROVIDER_NOT_CONFIGURED"});
   const allowed=direct?"razorpay":env.PAYMENT_ADAPTER_PROVIDER_CODE;
   if(p.data.providerCode!==allowed)return res.status(400).json({error:"PAYMENT_PROVIDER_NOT_ALLOWED"});
  }
  const result=await checkoutCart(req.tenant!.tenantId,req.auth!.userId,{...p.data,
   profile:p.data.profile,address:p.data.address??null,providerCode:p.data.providerCode??null,
   customerNote:p.data.customerNote??null});
  return res.status(result.replayed?200:201).json({data:result});
 }catch(e){return next(e);}
});
commerceRouter.get("/commerce/orders",requireTenantPermission("commerce.order.read"),async(req,res,next)=>{
 try{return res.json({data:await listCustomerOrders(req.tenant!.tenantId,req.auth!.userId)});}catch(e){return next(e);}
});
commerceRouter.get("/commerce/orders/:orderId",requireTenantPermission("commerce.order.read"),async(req,res,next)=>{
 try{return res.json({data:await getCustomerOrder(req.tenant!.tenantId,req.auth!.userId,req.params.orderId)});}catch(e){return next(e);}
});
commerceRouter.get("/commerce/orders/:orderId/disputes",requireTenantPermission("commerce.order.read"),async(req,res,next)=>{
 try{return res.json({data:await listCustomerOrderDisputes(req.tenant!.tenantId,req.auth!.userId,req.params.orderId)});}
 catch(e){return next(e);}
});
commerceRouter.post("/commerce/orders/:orderId/exchange-quotes",requireTenantPermission("commerce.order.read"),async(req,res,next)=>{
 try{
  const p=z.object({idempotencyKey:z.string().min(12).max(120),reason:z.string().trim().min(5).max(500),
   returnLines:z.array(z.object({orderLineId:z.string().uuid(),quantity:z.string().regex(/^\d{1,12}(\.\d{1,3})?$/)})).min(1).max(100),
   replacementLines:z.array(z.object({variantId:z.string().uuid(),quantity:z.string().regex(/^\d{1,12}(\.\d{1,3})?$/)})).min(1).max(100)
  }).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(201).json({data:await createOrderExchangeQuote(req.tenant!.tenantId,req.auth!.userId,req.params.orderId,p.data)});
 }catch(e){return next(e);}
});
commerceRouter.get("/commerce/orders/:orderId/exchange-quotes",requireTenantPermission("commerce.order.read"),async(req,res,next)=>{
 try{return res.json({data:await listCustomerOrderExchangeQuotes(req.tenant!.tenantId,req.auth!.userId,req.params.orderId)});}catch(e){return next(e);}
});

commerceRouter.get("/commerce/orders/:orderId/exchange-quotes/:quoteId/settlement-status",requireTenantPermission("commerce.order.read"),async(req,res,next)=>{
 try{const p=z.object({orderId:z.string().uuid(),quoteId:z.string().uuid()}).safeParse(req.params);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});
 return res.json({data:await getCustomerOrderExchangeSettlementStatus(req.tenant!.tenantId,req.auth!.userId,p.data.orderId,p.data.quoteId)});}catch(e){return next(e);}
});

commerceRouter.post("/commerce/orders/:orderId/exchange-quotes/:quoteId/accept",requireTenantPermission("commerce.order.read"),async(req,res,next)=>{
 try{return res.json({data:await acceptOrderExchangeQuote(req.tenant!.tenantId,req.auth!.userId,req.params.orderId,req.params.quoteId)});}catch(e){return next(e);}
});
commerceRouter.post("/commerce/orders/:orderId/exchange-quotes/:quoteId/cancel",requireTenantPermission("commerce.order.read"),async(req,res,next)=>{
 try{const p=z.object({note:z.string().trim().min(5).max(500)}).strict().safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});
 return res.json({data:await cancelOrderExchangeQuote(req.tenant!.tenantId,req.auth!.userId,req.params.orderId,req.params.quoteId,p.data.note)});}catch(e){return next(e);}
});
commerceRouter.post("/commerce/orders/:orderId/cancellation-requests",requireTenantPermission("commerce.order.read"),async(req,res,next)=>{
 try{
  const p=z.object({idempotencyKey:z.string().min(12).max(120),reason:z.string().trim().min(5).max(500),
   returnLines:z.array(z.object({orderLineId:z.string().uuid(),quantity:z.string().regex(/^\d{1,12}(\.\d{1,3})?$/)})).min(1).max(100).optional()}).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(201).json({data:await createOrderCancellationRequest(req.tenant!.tenantId,req.auth!.userId,req.params.orderId,p.data)});
 }catch(e){return next(e);}
});
commerceRouter.get("/commerce/orders/:orderId/returnable-lines",requireTenantPermission("commerce.order.read"),async(req,res,next)=>{
 try{return res.json({data:await listCustomerReturnableLines(req.tenant!.tenantId,req.auth!.userId,req.params.orderId)});}
 catch(e){return next(e);}
});
commerceRouter.get("/commerce/orders/:orderId/cancellation-requests",requireTenantPermission("commerce.order.read"),async(req,res,next)=>{
 try{return res.json({data:await listCustomerCancellationRequests(req.tenant!.tenantId,req.auth!.userId,req.params.orderId)});}
 catch(e){return next(e);}
});
commerceRouter.post("/commerce/orders/:orderId/cancel",requireTenantPermission("commerce.order.read"),async(req,res,next)=>{
 try{return res.json({data:await cancelOrder(req.tenant!.tenantId,req.auth!.userId,req.params.orderId)});}catch(e){return next(e);}
});



commerceRouter.get("/commerce/stores/:storeId/pickup-windows",resolveStoreContext,requireStorePermission("commerce.order.manage"),async(req,res,next)=>{
 try{return res.json({data:await listStorePickupWindows(req.tenant!.tenantId,req.params.storeId)});}catch(e){return next(e);}
});
commerceRouter.post("/commerce/stores/:storeId/pickup-windows",resolveStoreContext,requireStorePermission("commerce.order.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const p=z.object({startsAt:z.string().datetime(),endsAt:z.string().datetime(),capacity:z.number().int().min(1).max(50)}).strict().safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});return res.status(201).json({data:await createStorePickupWindow(req.tenant!.tenantId,req.params.storeId,req.auth!.userId,p.data)});}catch(e){return next(e);}
});
commerceRouter.post("/commerce/stores/:storeId/pickup-windows/:windowId/cancel",resolveStoreContext,requireStorePermission("commerce.order.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.windowId);if(!id.success)return res.status(400).json({error:"VALIDATION_ERROR"});return res.json({data:await cancelStorePickupWindow(req.tenant!.tenantId,req.params.storeId,id.data)});}catch(e){return next(e);}
});
commerceRouter.get("/commerce/stores/:storeId/marketplace-pickups",resolveStoreContext,
 requireStorePermission("commerce.order.manage"),async(req,res,next)=>{
  try{return res.json({data:await listStoreMarketplacePickups(req.tenant!.tenantId,req.params.storeId)});}catch(e){return next(e);}
 });
commerceRouter.post("/commerce/stores/:storeId/marketplace-pickups/:legId/ready",resolveStoreContext,
 requireStorePermission("commerce.order.manage"),requireRecentMfa,async(req,res,next)=>{
  try{const id=z.string().uuid().safeParse(req.params.legId);if(!id.success)return res.status(400).json({error:"VALIDATION_ERROR"});return res.json({data:await markStoreMarketplacePickupReady(req.tenant!.tenantId,req.params.storeId,id.data,req.auth!.userId)});}catch(e){return next(e);}
 });
commerceRouter.post("/commerce/stores/:storeId/marketplace-pickups/:legId/collect",resolveStoreContext,
 requireStorePermission("commerce.order.manage"),requireRecentMfa,async(req,res,next)=>{
  try{const id=z.string().uuid().safeParse(req.params.legId),p=z.object({pickupCode:z.string().trim().min(8).max(16),codCollectedMinor:z.string().regex(/^\d{1,18}$/).optional(),codReference:z.string().trim().min(1).max(180).optional()}).strict().safeParse(req.body);if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.success?undefined:p.error.flatten()});return res.json({data:await collectStoreMarketplacePickup(req.tenant!.tenantId,req.params.storeId,id.data,req.auth!.userId,p.data)});}catch(e){return next(e);}
 });
commerceRouter.get("/commerce/stores/:storeId/orders",resolveStoreContext,
 requireStorePermission("commerce.order.manage"),async(req,res,next)=>{
 try{
  const p=z.object({status:z.enum(["awaiting_payment","confirmed","processing","ready_for_pickup","out_for_delivery","completed","cancelled","payment_failed"]).optional()}).safeParse(req.query);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await listStoreOrders(req.tenant!.tenantId,req.store!.id,p.data.status)});
 }catch(e){return next(e);}
});
commerceRouter.get("/commerce/stores/:storeId/order-disputes",resolveStoreContext,
 requireStorePermission("commerce.order.manage"),async(req,res,next)=>{
 try{
  const p=z.object({status:z.enum(["open","evidence_submitted","won","lost","closed"]).optional()}).safeParse(req.query);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await listStoreOrderDisputes(req.tenant!.tenantId,req.store!.id,p.data.status)});
 }catch(e){return next(e);}
});
commerceRouter.get("/commerce/stores/:storeId/order-disputes/:disputeId",resolveStoreContext,
 requireStorePermission("commerce.order.manage"),async(req,res,next)=>{
 try{return res.json({data:await getStoreOrderDispute(req.tenant!.tenantId,req.store!.id,req.params.disputeId)});}
 catch(e){return next(e);}
});
commerceRouter.post("/commerce/stores/:storeId/order-disputes/:disputeId/evidence",resolveStoreContext,
 requireStorePermission("commerce.order.manage"),requireRecentMfa,async(req,res,next)=>{
 try{
  const p=z.object({evidenceType:z.enum(["receipt","delivery_proof","customer_communication","product_record","other"]),
   title:z.string().trim().min(3).max(180),referenceUri:z.string().url().max(1000),
   contentHash:z.string().regex(/^[a-f0-9]{64}$/i),note:z.string().trim().min(5).max(500)}).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(201).json({data:await addOrderDisputeEvidence(req.tenant!.tenantId,req.store!.id,req.auth!.userId,req.params.disputeId,p.data)});
 }catch(e){return next(e);}
});
commerceRouter.post("/commerce/stores/:storeId/order-disputes/:disputeId/evidence/submit",resolveStoreContext,
 requireStorePermission("commerce.order.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const p=z.object({idempotencyKey:z.string().trim().min(12).max(120),note:z.string().trim().min(8).max(500)}).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(202).json({data:await submitCommerceOrderDisputeEvidence(req.tenant!.tenantId,req.store!.id,req.auth!.userId,req.params.disputeId,p.data)});
 }catch(e){return next(e);}
});
commerceRouter.post("/commerce/stores/:storeId/order-disputes/:disputeId/evidence/submissions/:submissionId/reconcile",resolveStoreContext,
 requireStorePermission("commerce.order.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const p=z.object({note:z.string().trim().min(8).max(500)}).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await reconcileCommerceOrderDisputeEvidenceSubmission(req.tenant!.tenantId,req.store!.id,req.auth!.userId,req.params.submissionId,p.data.note)});
 }catch(e){return next(e);}
});
commerceRouter.post("/commerce/stores/:storeId/order-disputes/:disputeId/transition",resolveStoreContext,
 requireStorePermission("commerce.order.manage"),requireRecentMfa,async(req,res,next)=>{
 try{
  const p=z.object({status:z.enum(["evidence_submitted","closed"]),note:z.string().trim().min(5).max(500)}).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await transitionOrderDispute(req.tenant!.tenantId,req.store!.id,req.auth!.userId,req.params.disputeId,p.data)});
 }catch(e){return next(e);}
});
commerceRouter.get("/commerce/stores/:storeId/exchange-quotes",resolveStoreContext,requireStorePermission("commerce.order.manage"),async(req,res,next)=>{
 try{const p=z.object({status:z.enum(["accepted","inspection_complete"]).default("accepted")}).safeParse(req.query);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});
 return res.json({data:await listStoreOrderExchangeQuotes(req.tenant!.tenantId,req.store!.id,p.data.status)});}catch(e){return next(e);}
});
commerceRouter.get("/commerce/stores/:storeId/exchange-quotes/:quoteId/return-lines",resolveStoreContext,requireStorePermission("commerce.order.manage"),async(req,res,next)=>{
 try{return res.json({data:await listStoreOrderExchangeInspectionLines(req.tenant!.tenantId,req.store!.id,req.params.quoteId)});}catch(e){return next(e);}
});
commerceRouter.post("/commerce/stores/:storeId/exchange-quotes/:quoteId/inspect-return",resolveStoreContext,requireStorePermission("commerce.order.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const p=z.object({orderLineId:z.string().uuid(),quantity:z.string().regex(/^\\d{1,12}(\\.\\d{1,3})?$/),disposition:z.enum(["restock","dispose"]),warehouseId:z.string().uuid().nullable().optional(),locationId:z.string().uuid().nullable().optional(),batchId:z.string().uuid().nullable().optional(),idempotencyKey:z.string().min(12).max(120),note:z.string().trim().min(5).max(500)}).strict().safeParse(req.body);
 if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
 return res.status(201).json({data:await inspectOrderExchangeReturnLine(req.tenant!.tenantId,req.store!.id,req.auth!.userId,req.params.quoteId,p.data)});}catch(e){return next(e);}
});
commerceRouter.post("/commerce/stores/:storeId/exchange-quotes/:quoteId/complete-inspection",resolveStoreContext,requireStorePermission("commerce.order.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const p=z.object({note:z.string().trim().min(8).max(500)}).strict().safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});
 return res.json({data:await completeOrderExchangeInspection(req.tenant!.tenantId,req.store!.id,req.auth!.userId,req.params.quoteId,p.data.note)});}catch(e){return next(e);}
});
commerceRouter.get("/commerce/stores/:storeId/cancellation-requests",resolveStoreContext,
 requireStorePermission("commerce.order.manage"),async(req,res,next)=>{
 try{
  const p=z.object({status:z.enum(["requested","approved","rejected","refund_pending","manual_refund_review","refunded","closed"]).optional()}).safeParse(req.query);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await listStoreCancellationRequests(req.tenant!.tenantId,req.store!.id,p.data.status)});
 }catch(e){return next(e);}
});
commerceRouter.post("/commerce/stores/:storeId/cancellation-requests/:requestId/approve",resolveStoreContext,
 requireStorePermission("commerce.order.manage"),requireRecentMfa,async(req,res,next)=>{
 try{
  const p=z.object({note:z.string().trim().min(5).max(500),refundAmountMinor:z.string().regex(/^[1-9][0-9]{0,17}$/).optional()}).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await reviewOrderCancellationRequest(req.tenant!.tenantId,req.store!.id,req.auth!.userId,req.params.requestId,"approve",p.data.note,p.data.refundAmountMinor)});
 }catch(e){return next(e);}
});
commerceRouter.post("/commerce/stores/:storeId/cancellation-requests/:requestId/reject",resolveStoreContext,
 requireStorePermission("commerce.order.manage"),async(req,res,next)=>{
 try{
  const p=z.object({note:z.string().trim().min(5).max(500)}).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await reviewOrderCancellationRequest(req.tenant!.tenantId,req.store!.id,req.auth!.userId,req.params.requestId,"reject",p.data.note)});
 }catch(e){return next(e);}
});
commerceRouter.post("/commerce/stores/:storeId/order-refunds/:refundId/reconcile",resolveStoreContext,
 requireStorePermission("storefront.manage"),async(req,res,next)=>{
 try{const p=z.string().uuid().safeParse(req.params.refundId);if(!p.success)return res.status(400).json({error:"INVALID_REFUND_ID"});
  return res.json({data:await reconcileRazorpayCommerceOrderRefund(req.tenant!.tenantId,req.store!.id,p.data)});
 }catch(e){return next(e);}
});
commerceRouter.post("/commerce/stores/:storeId/order-refunds/:refundId/retry",resolveStoreContext,
 requireStorePermission("storefront.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const p=z.string().uuid().safeParse(req.params.refundId);if(!p.success)return res.status(400).json({error:"INVALID_REFUND_ID"});
  return res.json({data:await retryRazorpayCommerceOrderRefund(req.tenant!.tenantId,req.store!.id,req.auth!.userId,p.data)});
 }catch(e){return next(e);}
});
commerceRouter.post("/commerce/stores/:storeId/order-refunds/:refundId/manual-confirm",resolveStoreContext,
 requireStorePermission("commerce.order.manage"),requireRecentMfa,async(req,res,next)=>{
 try{
  const p=z.object({amountMinor:z.string().regex(/^[1-9][0-9]{0,17}$/),reference:z.string().trim().min(3).max(180),
   note:z.string().trim().min(5).max(500)}).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await confirmManualCommerceOrderRefund(req.tenant!.tenantId,req.store!.id,req.auth!.userId,req.params.refundId,p.data)});
 }catch(e){return next(e);}
});

commerceRouter.post("/commerce/stores/:storeId/cancellation-requests/:requestId/complete-return-inspection",resolveStoreContext,
 requireStorePermission("commerce.order.manage"),requireRecentMfa,async(req,res,next)=>{
 try{
  const p=z.object({note:z.string().trim().min(8).max(500)}).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await completeOrderReturnInspection(req.tenant!.tenantId,req.store!.id,req.auth!.userId,req.params.requestId,p.data.note)});
 }catch(e){return next(e);}
});
commerceRouter.get("/commerce/stores/:storeId/cancellation-requests/:requestId/return-lines",resolveStoreContext,
 requireStorePermission("commerce.order.manage"),async(req,res,next)=>{
 try{
  const p=z.object({requestId:z.string().uuid()}).safeParse(req.params);
  if(!p.success)return res.status(400).json({error:"INVALID_RETURN_REQUEST_ID"});
  return res.json({data:await listReturnInspectionLines(req.tenant!.tenantId,req.store!.id,p.data.requestId)});
 }catch(e){return next(e);}
});
commerceRouter.post("/commerce/stores/:storeId/cancellation-requests/:requestId/inspect-return",resolveStoreContext,
 requireStorePermission("commerce.order.manage"),requireRecentMfa,async(req,res,next)=>{
 try{
  const p=z.object({orderLineId:z.string().uuid(),quantity:z.string().regex(/^\d{1,12}(\.\d{1,3})?$/),
   disposition:z.enum(["restock","dispose"]),idempotencyKey:z.string().min(12).max(120),
   warehouseId:z.string().uuid().nullable().optional(),locationId:z.string().uuid().nullable().optional(),
   batchId:z.string().uuid().nullable().optional(),note:z.string().trim().min(5).max(500)}).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(201).json({data:await inspectOrderReturnLine(req.tenant!.tenantId,req.store!.id,
   req.auth!.userId,req.params.requestId,{...p.data,warehouseId:p.data.warehouseId??null,
    locationId:p.data.locationId??null,batchId:p.data.batchId??null})});
 }catch(e){return next(e);}
});

commerceRouter.patch("/commerce/stores/:storeId/orders/:orderId/status",resolveStoreContext,
 requireStorePermission("commerce.order.manage"),async(req,res,next)=>{
 try{
  const p=z.object({status:z.enum(["processing","ready_for_pickup","out_for_delivery","completed","cancelled"])}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await transitionStoreOrder(req.tenant!.tenantId,req.store!.id,req.auth!.userId,req.params.orderId,p.data.status)});
 }catch(e){return next(e);}
});

commerceRouter.get("/commerce/stores/:storeId/exchange-quotes/:quoteId/replacement-reservations",resolveStoreContext,requireStorePermission("commerce.order.manage"),async(req,res,next)=>{
 try{return res.json({data:await listOrderExchangeReplacementReservations(req.tenant!.tenantId,req.store!.id,req.params.quoteId)});}catch(e){return next(e);}
});
commerceRouter.post("/commerce/stores/:storeId/exchange-quotes/:quoteId/reserve-replacements",resolveStoreContext,requireStorePermission("commerce.order.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const p=z.object({idempotencyKey:z.string().min(12).max(120),lines:z.array(z.object({replacementLineId:z.string().uuid(),warehouseId:z.string().uuid(),locationId:z.string().uuid()}).strict()).min(1).max(100)}).strict().safeParse(req.body);
 if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
 return res.status(202).json({data:await reserveOrderExchangeReplacementStock(req.tenant!.tenantId,req.store!.id,req.auth!.userId,req.params.quoteId,p.data)});
 }catch(e){return next(e);}
});

commerceRouter.post("/commerce/stores/:storeId/exchange-quotes/:quoteId/recover-replacement-reservations",resolveStoreContext,requireStorePermission("commerce.order.manage"),requireRecentMfa,async(req,res,next)=>{
 try{return res.json({data:await recoverOrderExchangeReplacementStockReservation(req.tenant!.tenantId,req.store!.id,req.auth!.userId,req.params.quoteId)});}catch(e){return next(e);}
});

commerceRouter.post("/commerce/stores/:storeId/exchange-quotes/:quoteId/compensate-replacement-reservations",resolveStoreContext,requireStorePermission("commerce.order.manage"),requireRecentMfa,async(req,res,next)=>{
 try{return res.json({data:await compensateOrderExchangeReplacementStockReservation(req.tenant!.tenantId,req.store!.id,req.auth!.userId,req.params.quoteId)});}catch(e){return next(e);}
});

commerceRouter.post("/commerce/stores/:storeId/exchange-quotes/:quoteId/process-return-inventory",resolveStoreContext,requireStorePermission("commerce.order.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const p=z.object({limit:z.coerce.number().int().min(1).max(100).default(50)}).strict().safeParse(req.body??{});
 if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
 return res.json({data:await processOrderExchangeInspectionInventoryEffects(req.tenant!.tenantId,req.store!.id,req.auth!.userId,req.params.quoteId,p.data.limit)});
 }catch(e){return next(e);}
});

commerceRouter.post("/commerce/orders/:orderId/exchange-quotes/:quoteId/payment-session",requireTenantPermission("commerce.order.read"),async(req,res,next)=>{
 try{const id=z.object({orderId:z.string().uuid(),quoteId:z.string().uuid()}).safeParse(req.params);if(!id.success)return res.status(400).json({error:"VALIDATION_ERROR"});
 if(!env.RAZORPAY_KEY_ID||!env.RAZORPAY_KEY_SECRET||!env.RAZORPAY_PAYMENT_RETURN_URL||!env.RAZORPAY_PAYMENT_CALLBACK_URL)return res.status(503).json({error:"RAZORPAY_STANDARD_CHECKOUT_NOT_CONFIGURED"});
 const data=await createOrderExchangeSettlementPaymentSession(req.tenant!.tenantId,req.auth!.userId,id.data.quoteId,id.data.orderId,{keyId:env.RAZORPAY_KEY_ID,keySecret:env.RAZORPAY_KEY_SECRET,returnUrl:env.RAZORPAY_PAYMENT_RETURN_URL,callbackUrl:env.RAZORPAY_PAYMENT_CALLBACK_URL});
 return res.status(201).json({data});
 }catch(e){return next(e);}
});

commerceRouter.post("/commerce/orders/:orderId/exchange-quotes/:quoteId/reconcile-payment",requireTenantPermission("commerce.order.read"),async(req,res,next)=>{
 try{const id=z.object({orderId:z.string().uuid(),quoteId:z.string().uuid()}).safeParse(req.params);if(!id.success)return res.status(400).json({error:"VALIDATION_ERROR"});
 const data=await reconcileOrderExchangeSettlementPayment(req.tenant!.tenantId,req.auth!.userId,id.data.quoteId,id.data.orderId);
 return res.json({data});
 }catch(e){return next(e);}
});

commerceRouter.post("/commerce/stores/:storeId/exchange-quotes/:quoteId/dispatch-refund",resolveStoreContext,requireStorePermission("commerce.order.manage"),requireRecentMfa,async(req,res,next)=>{
 try{return res.status(202).json({data:await dispatchOrderExchangeSettlementRefund(req.tenant!.tenantId,req.store!.id,req.auth!.userId,req.params.quoteId)});}catch(e){return next(e);}
});

commerceRouter.get("/commerce/stores/:storeId/exchange-quotes/:quoteId/replacement-fulfilment",resolveStoreContext,requireStorePermission("commerce.order.manage"),async(req,res,next)=>{
 try{return res.json({data:await getOrderExchangeReplacementFulfilment(req.tenant!.tenantId,req.store!.id,req.params.quoteId)});}catch(e){return next(e);}
});
commerceRouter.post("/commerce/stores/:storeId/exchange-quotes/:quoteId/create-replacement-fulfilment",resolveStoreContext,requireStorePermission("commerce.order.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const p=z.object({idempotencyKey:z.string().min(12).max(120),note:z.string().trim().min(5).max(500)}).strict().safeParse(req.body);
 if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
 return res.status(201).json({data:await createOrderExchangeReplacementFulfilment(req.tenant!.tenantId,req.store!.id,req.auth!.userId,req.params.quoteId,p.data)});
 }catch(e){return next(e);}
});
commerceRouter.post("/commerce/stores/:storeId/exchange-quotes/:quoteId/dispatch-replacement-fulfilment",resolveStoreContext,requireStorePermission("commerce.order.manage"),requireRecentMfa,async(req,res,next)=>{
 try{return res.status(202).json({data:await dispatchOrderExchangeReplacementFulfilment(req.tenant!.tenantId,req.store!.id,req.auth!.userId,req.params.quoteId)});}catch(e){return next(e);}
});

commerceRouter.post("/commerce/stores/:storeId/exchange-quotes/:quoteId/assign-replacement-tracking",resolveStoreContext,requireStorePermission("commerce.order.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const p=z.object({carrierCode:z.string().trim().min(2).max(40),trackingCode:z.string().trim().min(4).max(120),note:z.string().trim().min(5).max(500)}).strict().safeParse(req.body);
 if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
 return res.json({data:await assignOrderExchangeReplacementTracking(req.tenant!.tenantId,req.store!.id,req.auth!.userId,req.params.quoteId,p.data)});
 }catch(e){return next(e);}
});

commerceRouter.post("/commerce/customer/exchange-quotes/:quoteId/request-delivery-proof-otp",requireTenantPermission("commerce.order.read"),async(req,res,next)=>{
 try{return res.json({data:await issueExchangeReplacementDeliveryProofOtp(req.tenant!.tenantId,req.auth!.userId,req.params.quoteId)});}catch(e){return next(e);}
});
commerceRouter.post("/commerce/customer/exchange-quotes/:quoteId/confirm-delivery-proof",requireTenantPermission("commerce.order.read"),async(req,res,next)=>{
 try{const p=z.object({challengeId:z.string().uuid(),recipientName:z.string().trim().min(2).max(180),signatureText:z.string().trim().min(3).max(500),otpCode:z.string().regex(/^\\d{6}$/),photoDataUrl:z.string().max(820000).nullable().optional()}).strict().safeParse(req.body);
 if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
 return res.json({data:await submitExchangeReplacementDeliveryProof(req.tenant!.tenantId,req.auth!.userId,req.params.quoteId,p.data)});
 }catch(e){return next(e);}
});

commerceRouter.get("/commerce/customer/exchange-quotes/:quoteId/delivery-proof-photo",requireTenantPermission("commerce.order.read"),async(req,res,next)=>{
 try{const photo=await getExchangeReplacementDeliveryProofPhoto(req.tenant!.tenantId,req.auth!.userId,req.params.quoteId);
 return res.type(photo.mimeType).set("cache-control","private, no-store").send(photo.bytes);
 }catch(e){return next(e);}
});

commerceRouter.post("/commerce/stores/:storeId/exchange-quotes/:quoteId/create-replacement-carrier-shipment",resolveStoreContext,requireStorePermission("commerce.order.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const p=z.object({carrierCode:z.string().trim().min(2).max(60),packageDetails:z.object({weightKg:z.number().positive().max(1000),lengthCm:z.number().positive().max(500),widthCm:z.number().positive().max(500),heightCm:z.number().positive().max(500),pickupLocation:z.string().trim().min(2).max(100),courierId:z.number().int().positive().max(100000).nullable().default(null)}).strict().optional()}).strict().safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
 return res.status(202).json({data:await createExchangeReplacementCarrierShipment(req.tenant!.tenantId,req.store!.id,req.params.quoteId,p.data.carrierCode,req.auth!.userId,p.data.packageDetails)});}catch(e){return next(e);}
});

commerceRouter.post("/commerce/stores/:storeId/exchange-quotes/:quoteId/reconcile-replacement-carrier-shipment",resolveStoreContext,requireStorePermission("commerce.order.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const p=z.object({shipmentId:z.string().uuid()}).strict().safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
 return res.json({data:await reconcileExchangeReplacementCarrierShipment(req.tenant!.tenantId,req.store!.id,req.params.quoteId,p.data.shipmentId)});}catch(e){return next(e);}
});

commerceRouter.get("/commerce/orders/:orderId/exchange-quotes/:quoteId/fulfilment-status",requireTenantPermission("commerce.order.read"),async(req,res,next)=>{
 try{const p=z.object({orderId:z.string().uuid(),quoteId:z.string().uuid()}).safeParse(req.params);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});
 return res.json({data:await getCustomerOrderExchangeFulfilmentStatus(req.tenant!.tenantId,req.auth!.userId,p.data.orderId,p.data.quoteId)});}catch(e){return next(e);}
});

commerceRouter.get("/commerce/stores/:storeId/order-disputes/evidence/manual-review",resolveStoreContext,
 requireStorePermission("commerce.order.manage"),async(req,res,next)=>{
 try{
  const p=z.object({limit:z.coerce.number().int().min(1).max(100).default(50),cursor:z.string().uuid().optional()}).strict().safeParse(req.query);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await listStoreDisputeEvidenceManualReview(req.tenant!.tenantId,req.store!.id,p.data.limit,p.data.cursor)});
 }catch(e){return next(e);}
});

commerceRouter.get("/commerce/stores/:storeId/order-disputes/evidence/manual-review/:submissionId/history",resolveStoreContext,
 requireStorePermission("commerce.order.manage"),async(req,res,next)=>{
 try{
  const id=z.string().uuid().safeParse(req.params.submissionId);
  const p=z.object({limit:z.coerce.number().int().min(1).max(100).default(50),cursor:z.string().uuid().optional()}).strict().safeParse(req.query);
  if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.success?undefined:p.error.flatten()});
  return res.json({data:await listStoreDisputeEvidenceManualReviewHistory(req.tenant!.tenantId,req.store!.id,id.data,p.data.limit,p.data.cursor)});
 }catch(e){return next(e);}
});
commerceRouter.post("/commerce/stores/:storeId/order-disputes/evidence/manual-review/:submissionId",resolveStoreContext,
 requireStorePermission("commerce.order.manage"),requireRecentMfa,async(req,res,next)=>{
 try{
  const id=z.string().uuid().safeParse(req.params.submissionId);
  const p=z.object({action:z.enum(["provider_contacted","awaiting_provider","evidence_corrected","escalated"]),note:z.string().trim().min(8).max(500),idempotencyKey:z.string().regex(/^[A-Za-z0-9._:-]{12,120}$/)}).strict().safeParse(req.body);
  if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.success?undefined:p.error.flatten()});
  const result=await recordStoreDisputeEvidenceManualReview(req.tenant!.tenantId,req.store!.id,id.data,req.auth!.userId,p.data);
  return res.status(result.replayed?200:201).json({data:result});
 }catch(e){return next(e);}
});
