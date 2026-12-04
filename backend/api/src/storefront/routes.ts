import {Router} from "express";
import {z} from "zod";
import {requireAuth} from "../auth/middleware.js";
import {resolveTenantContext} from "../tenancy/context.js";
import {resolveStoreContext} from "../stores/middleware.js";
import {requireStorePermission} from "../stores/authorization.js";
import {rateLimit} from "../security/rate-limit.js";
import {listAvailableDeliverySlots} from "../delivery/service.js";
import {createOrderCancellationRequest,listCustomerCancellationRequests,listCustomerReturnableLines} from "../commerce/cancellation-service.js";
import {listCustomerOrderDisputes} from "../commerce/dispute-service.js";
import {env} from "../config/env.js";
import {applyCustomerReferralCode,getCustomerLoyalty,getCustomerLoyaltyRedemptionQuote,getOrCreateCustomerReferralCode} from "../loyalty/service.js";
import {upsertStorefront,getStorefrontSettings,setStorefrontStatus,getPublicStorefront,listPublicCategories,listPublicProducts,getPublicProduct,getPublicCheckoutContext} from "./service.js";
import {requestGuestCheckoutChallenge,confirmGuestCheckoutChallenge,resolveGuestCheckoutSession,guestCheckout,listGuestOrders,getGuestOrder,cancelGuestOrder,revokeGuestCheckoutSession,claimGuestCheckoutAccount,createGuestCommercePaymentSession,getGuestCommercePaymentStatus} from "./guest-checkout-service.js";
import {createOrderExchangeSettlementPaymentSession,reconcileOrderExchangeSettlementPayment} from "../commerce/exchange-settlement-payment-service.js";
import {issueExchangeReplacementDeliveryProofOtp,submitExchangeReplacementDeliveryProof,getExchangeReplacementDeliveryProofPhoto,getCustomerOrderExchangeFulfilmentStatus} from "../commerce/exchange-replacement-fulfilment-service.js";
import {createOrderExchangeQuote,acceptOrderExchangeQuote,cancelOrderExchangeQuote,listCustomerOrderExchangeQuotes,getCustomerOrderExchangeSettlementStatus} from "../commerce/exchange-service.js";

export const storefrontRouter=Router();
const configSchema=z.object({
 slug:z.string().trim().min(3).max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
 displayName:z.string().trim().min(2).max(180),tagline:z.string().max(240).nullable().optional(),
 description:z.string().max(5000).nullable().optional(),primaryColor:z.string().regex(/^#[0-9A-Fa-f]{6}$/),
 accentColor:z.string().regex(/^#[0-9A-Fa-f]{6}$/),supportEmail:z.string().email().nullable().optional(),
 supportPhone:z.string().max(32).nullable().optional(),deliveryEnabled:z.boolean(),pickupEnabled:z.boolean(),
 minimumOrderMinor:z.string().regex(/^\d{1,14}$/),seoTitle:z.string().max(180).nullable().optional(),
 seoDescription:z.string().max(320).nullable().optional()
}).strict();

storefrontRouter.get("/stores/:storeId/storefront",requireAuth,resolveTenantContext,resolveStoreContext,
 requireStorePermission("storefront.manage"),async(req,res,next)=>{
 try{return res.json({data:await getStorefrontSettings(req.tenant!.tenantId,req.store!.id)});}catch(e){return next(e);}
});
storefrontRouter.put("/stores/:storeId/storefront",requireAuth,resolveTenantContext,resolveStoreContext,
 requireStorePermission("storefront.manage"),async(req,res,next)=>{
 try{const p=configSchema.safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
 return res.json({data:await upsertStorefront(req.tenant!.tenantId,req.store!.id,p.data)});}catch(e){return next(e);}
});
storefrontRouter.post("/stores/:storeId/storefront/status",requireAuth,resolveTenantContext,resolveStoreContext,
 requireStorePermission("storefront.publish"),async(req,res,next)=>{
 try{const p=z.object({status:z.enum(["published","draft","suspended"])}).safeParse(req.body);
 if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
 return res.json({data:await setStorefrontStatus(req.tenant!.tenantId,req.store!.id,p.data.status)});}catch(e){return next(e);}
});

const guestAddress=z.object({recipientName:z.string().trim().min(2).max(180),phone:z.string().trim().min(7).max(32),
 line1:z.string().trim().min(3).max(180),line2:z.string().max(180).nullable().optional(),
 locality:z.string().max(120).nullable().optional(),city:z.string().trim().min(2).max(100),
 district:z.string().max(100).nullable().optional(),stateCode:z.string().length(2).transform(v=>v.toUpperCase()),
 postalCode:z.string().trim().min(4).max(12),countryCode:z.string().length(2).default("IN").transform(v=>v.toUpperCase()),
 latitude:z.number().min(-90).max(90).nullable().optional(),longitude:z.number().min(-180).max(180).nullable().optional()
}).strict().refine(v=>(v.latitude==null)===(v.longitude==null),{message:"Latitude and longitude must be supplied together"});
const guestContext=async(req:any)=>getPublicCheckoutContext(req.params.tenantSlug,req.params.storeSlug,req.params.storeCode);
const guestSession=async(req:any,ctx:any)=>resolveGuestCheckoutSession(ctx.tenantId,ctx.storeId,String(req.header("x-guest-checkout-token")??""));

storefrontRouter.post("/public/storefront/:tenantSlug/:storeSlug/:storeCode/guest/challenges",
 rateLimit({windowMs:60_000,max:5}),async(req,res,next)=>{
 try{
  const p=z.object({channel:z.enum(["email","sms"]),destination:z.string().trim().min(7).max(320),
   displayName:z.string().trim().min(2).max(180)}).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  const ctx=await guestContext(req);if(!ctx.deliveryEnabled)return res.status(409).json({error:"GUEST_DELIVERY_CHECKOUT_NOT_ENABLED"});
  return res.status(202).json({data:await requestGuestCheckoutChallenge(ctx.tenantId,ctx.storeId,p.data)});
 }catch(e){return next(e);}
});
storefrontRouter.post("/public/storefront/:tenantSlug/:storeSlug/:storeCode/guest/challenges/verify",
 rateLimit({windowMs:60_000,max:10}),async(req,res,next)=>{
 try{
  const p=z.object({challengeId:z.string().uuid(),code:z.string().regex(/^\d{6}$/),
   allowTransactionalFallback:z.boolean().default(false)}).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  const ctx=await guestContext(req);const result=await confirmGuestCheckoutChallenge(ctx.tenantId,ctx.storeId,p.data);
  if(!result.verified)return res.status(401).json({error:"GUEST_VERIFICATION_CODE_INVALID",remainingAttempts:result.remainingAttempts});
  return res.json({data:result});
 }catch(e){return next(e);}
});
storefrontRouter.get("/public/storefront/:tenantSlug/:storeSlug/:storeCode/guest/delivery/slots",
 rateLimit({windowMs:60_000,max:30}),async(req,res,next)=>{
 try{
  const p=z.object({from:z.string().datetime(),to:z.string().datetime()}).safeParse(req.query);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  const ctx=await guestContext(req);const session=await guestSession(req,ctx);
  return res.json({data:await listAvailableDeliverySlots(ctx.tenantId,ctx.storeId,p.data.from,p.data.to)});
 }catch(e){return next(e);}
});
const razorpayGuestEnabled=()=>env.RAZORPAY_STANDARD_CHECKOUT_ENABLED==="true"&&Boolean(env.RAZORPAY_KEY_ID&&env.RAZORPAY_KEY_SECRET&&env.RAZORPAY_PAYMENT_RETURN_URL&&env.RAZORPAY_PAYMENT_CALLBACK_URL);
const paymentAdapterGuestEnabled=()=>Boolean(env.PAYMENT_ADAPTER_SESSION_URL&&env.PAYMENT_ADAPTER_PROVIDER_CODE&&env.PAYMENT_ADAPTER_SECRET&&env.PAYMENT_ADAPTER_RETURN_URL&&env.PAYMENT_ADAPTER_CALLBACK_URL&&env.PAYMENT_ADAPTER_CHECKOUT_ORIGINS);
storefrontRouter.get("/public/storefront/:tenantSlug/:storeSlug/:storeCode/guest/payment/session-config",rateLimit({windowMs:60_000,max:60}),async(req,res,next)=>{
 try{const ctx=await guestContext(req),direct=razorpayGuestEnabled(),adapter=paymentAdapterGuestEnabled();
  return res.json({data:{enabled:Boolean(ctx.deliveryEnabled&&(direct||adapter)),providerCode:direct?"razorpay":adapter?env.PAYMENT_ADAPTER_PROVIDER_CODE:null}});}
 catch(e){return next(e);}
});
storefrontRouter.post("/public/storefront/:tenantSlug/:storeSlug/:storeCode/guest/payments/:paymentId/session",rateLimit({windowMs:60_000,max:10}),async(req,res,next)=>{
 try{
  const id=z.string().uuid().safeParse(req.params.paymentId);if(!id.success)return res.status(400).json({error:"INVALID_PAYMENT_ID"});
  const ctx=await guestContext(req);const session=await guestSession(req,ctx);
  const direct=razorpayGuestEnabled(),adapter=paymentAdapterGuestEnabled();
  if(!direct&&!adapter)return res.status(503).json({error:"PAYMENT_SESSION_PROVIDER_NOT_CONFIGURED"});
  const config=direct?{adapterUrl:"",providerCode:"razorpay",secret:env.RAZORPAY_KEY_SECRET!,
   returnUrl:env.RAZORPAY_PAYMENT_RETURN_URL!,callbackUrl:env.RAZORPAY_PAYMENT_CALLBACK_URL!,
   allowedCheckoutOrigins:["https://rzp.io"]}:{adapterUrl:env.PAYMENT_ADAPTER_SESSION_URL!,
   providerCode:env.PAYMENT_ADAPTER_PROVIDER_CODE!,secret:env.PAYMENT_ADAPTER_SECRET!,
   returnUrl:env.PAYMENT_ADAPTER_RETURN_URL!,callbackUrl:env.PAYMENT_ADAPTER_CALLBACK_URL!,
   allowedCheckoutOrigins:env.PAYMENT_ADAPTER_CHECKOUT_ORIGINS!.split(",").map(x=>x.trim()).filter(Boolean)};
  const result=await createGuestCommercePaymentSession(ctx.tenantId,session,id.data,config);
  return res.json({data:result});
 }catch(e){return next(e);}
});

storefrontRouter.get("/public/storefront/:tenantSlug/:storeSlug/:storeCode/guest/payments/:paymentId/status",rateLimit({windowMs:60_000,max:60}),async(req,res,next)=>{
 try{
  const id=z.string().uuid().safeParse(req.params.paymentId);if(!id.success)return res.status(400).json({error:"INVALID_PAYMENT_ID"});
  const ctx=await guestContext(req);const session=await guestSession(req,ctx);
  return res.json({data:await getGuestCommercePaymentStatus(ctx.tenantId,session,id.data)});
 }catch(e){return next(e);}
});
storefrontRouter.post("/public/storefront/:tenantSlug/:storeSlug/:storeCode/guest/checkout",
 rateLimit({windowMs:60_000,max:20}),async(req,res,next)=>{
 try{
  const p=z.object({lines:z.array(z.object({variantId:z.string().uuid(),quantity:z.string().regex(/^[1-9][0-9]{0,5}$/)}).strict()).min(1).max(100),
   idempotencyKey:z.string().regex(/^[A-Za-z0-9._:-]{12,120}$/),address:guestAddress,deliverySlotId:z.string().uuid().nullable().optional(),
   promotionCode:z.string().trim().min(2).max(60).nullable().optional(),loyaltyPointsToRedeem:z.string().regex(/^[1-9][0-9]{0,11}$/).nullable().optional(),customerNote:z.string().max(500).nullable().optional(),paymentMethod:z.enum(["cash_on_delivery","online"]).default("cash_on_delivery"),providerCode:z.string().trim().min(2).max(60).nullable().optional()}).strict()
   .superRefine((v,ctx)=>{if(new Set(v.lines.map(x=>x.variantId)).size!==v.lines.length)ctx.addIssue({code:z.ZodIssueCode.custom,path:["lines"],message:"Duplicate product variants are not allowed"});})
   .safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  const ctx=await guestContext(req);if(!ctx.deliveryEnabled)return res.status(409).json({error:"GUEST_DELIVERY_CHECKOUT_NOT_ENABLED"});
  const session=await guestSession(req,ctx);
  if(p.data.paymentMethod==="online"){
   const direct=razorpayGuestEnabled(),adapter=paymentAdapterGuestEnabled();
   if(!direct&&!adapter)return res.status(503).json({error:"PAYMENT_SESSION_PROVIDER_NOT_CONFIGURED"});
   const allowed=direct?"razorpay":env.PAYMENT_ADAPTER_PROVIDER_CODE;
   if(p.data.providerCode!==allowed)return res.status(400).json({error:"PAYMENT_PROVIDER_NOT_ALLOWED"});
  }
  const result=await guestCheckout(ctx.tenantId,ctx.storeId,session,{...p.data,deliverySlotId:p.data.deliverySlotId??null});
  return res.status(result.replayed?200:201).json({data:result});
 }catch(e){return next(e);}
});
storefrontRouter.get("/public/storefront/:tenantSlug/:storeSlug/:storeCode/guest/loyalty/redemption-quote",rateLimit({windowMs:60_000,max:30}),async(req,res,next)=>{
 try{const p=z.object({points:z.string().regex(/^[1-9][0-9]{0,11}$/)}).safeParse(req.query);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  const ctx=await guestContext(req);const session=await guestSession(req,ctx);
  return res.json({data:await getCustomerLoyaltyRedemptionQuote(ctx.tenantId,session.userId,ctx.storeId,p.data.points)});
 }catch(e){return next(e);}
});
storefrontRouter.get("/public/storefront/:tenantSlug/:storeSlug/:storeCode/guest/loyalty/referral",rateLimit({windowMs:60_000,max:30}),async(req,res,next)=>{
 try{const ctx=await guestContext(req);const session=await guestSession(req,ctx);
  return res.json({data:await getOrCreateCustomerReferralCode(ctx.tenantId,session.userId,ctx.storeId)});
 }catch(e){return next(e);}
});
storefrontRouter.post("/public/storefront/:tenantSlug/:storeSlug/:storeCode/guest/loyalty/referral",rateLimit({windowMs:60_000,max:10}),async(req,res,next)=>{
 try{const p=z.object({code:z.string().trim().min(5).max(24)}).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  const ctx=await guestContext(req);const session=await guestSession(req,ctx);
  return res.status(201).json({data:await applyCustomerReferralCode(ctx.tenantId,session.userId,ctx.storeId,p.data.code)});
 }catch(e){return next(e);}
});
storefrontRouter.get("/public/storefront/:tenantSlug/:storeSlug/:storeCode/guest/loyalty",rateLimit({windowMs:60_000,max:60}),async(req,res,next)=>{
 try{const ctx=await guestContext(req);const session=await guestSession(req,ctx);
  return res.json({data:await getCustomerLoyalty(ctx.tenantId,session.userId,ctx.storeId)});
 }catch(e){return next(e);}
});
storefrontRouter.get("/public/storefront/:tenantSlug/:storeSlug/:storeCode/guest/orders",
 rateLimit({windowMs:60_000,max:60}),async(req,res,next)=>{
 try{const ctx=await guestContext(req);const session=await guestSession(req,ctx);return res.json({data:await listGuestOrders(ctx.tenantId,session)});}
 catch(e){return next(e);}
});
storefrontRouter.get("/public/storefront/:tenantSlug/:storeSlug/:storeCode/guest/orders/:orderId",
 rateLimit({windowMs:60_000,max:60}),async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.orderId);if(!id.success)return res.status(400).json({error:"INVALID_ORDER_ID"});
 const ctx=await guestContext(req);const session=await guestSession(req,ctx);return res.json({data:await getGuestOrder(ctx.tenantId,session,id.data)});}
 catch(e){return next(e);}
});
storefrontRouter.post("/public/storefront/:tenantSlug/:storeSlug/:storeCode/guest/orders/:orderId/cancel",
 rateLimit({windowMs:60_000,max:20}),async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.orderId);if(!id.success)return res.status(400).json({error:"INVALID_ORDER_ID"});
 const ctx=await guestContext(req);const session=await guestSession(req,ctx);return res.json({data:await cancelGuestOrder(ctx.tenantId,session,id.data)});}
 catch(e){return next(e);}
});
storefrontRouter.get("/public/storefront/:tenantSlug/:storeSlug/:storeCode/guest/orders/:orderId/disputes",
 rateLimit({windowMs:60_000,max:30}),async(req,res,next)=>{
 try{
  const id=z.string().uuid().safeParse(req.params.orderId);if(!id.success)return res.status(400).json({error:"INVALID_ORDER_ID"});
  const ctx=await guestContext(req);const session=await guestSession(req,ctx);
  return res.json({data:await listCustomerOrderDisputes(ctx.tenantId,session.userId,id.data,session.storeId)});
 }catch(e){return next(e);}
});
storefrontRouter.get("/public/storefront/:tenantSlug/:storeSlug/:storeCode/guest/orders/:orderId/exchange-quotes",rateLimit({windowMs:60_000,max:30}),async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.orderId);if(!id.success)return res.status(400).json({error:"INVALID_ORDER_ID"});const ctx=await guestContext(req);const session=await guestSession(req,ctx);return res.json({data:await listCustomerOrderExchangeQuotes(ctx.tenantId,session.userId,id.data,session.storeId)});}catch(e){return next(e);}
});
storefrontRouter.post("/public/storefront/:tenantSlug/:storeSlug/:storeCode/guest/orders/:orderId/exchange-quotes",rateLimit({windowMs:60_000,max:10}),async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.orderId);if(!id.success)return res.status(400).json({error:"INVALID_ORDER_ID"});
 const p=z.object({idempotencyKey:z.string().min(12).max(120),reason:z.string().trim().min(5).max(500),
 returnLines:z.array(z.object({orderLineId:z.string().uuid(),quantity:z.string().regex(/^\\d{1,12}(\\.\\d{1,3})?$/)})).min(1).max(100),
 replacementLines:z.array(z.object({variantId:z.string().uuid(),quantity:z.string().regex(/^\\d{1,12}(\\.\\d{1,3})?$/)})).min(1).max(100)}).strict().safeParse(req.body);
 if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});const ctx=await guestContext(req);const session=await guestSession(req,ctx);
 return res.status(201).json({data:await createOrderExchangeQuote(ctx.tenantId,session.userId,id.data,p.data,session.storeId)});
 }catch(e){return next(e);}
});
storefrontRouter.post("/public/storefront/:tenantSlug/:storeSlug/:storeCode/guest/orders/:orderId/exchange-quotes/:quoteId/accept",rateLimit({windowMs:60_000,max:10}),async(req,res,next)=>{
 try{const ctx=await guestContext(req);const session=await guestSession(req,ctx);return res.json({data:await acceptOrderExchangeQuote(ctx.tenantId,session.userId,req.params.orderId,req.params.quoteId)});}catch(e){return next(e);}
});
storefrontRouter.post("/public/storefront/:tenantSlug/:storeSlug/:storeCode/guest/orders/:orderId/exchange-quotes/:quoteId/cancel",rateLimit({windowMs:60_000,max:10}),async(req,res,next)=>{
 try{const p=z.object({note:z.string().trim().min(5).max(500)}).strict().safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});const ctx=await guestContext(req);const session=await guestSession(req,ctx);return res.json({data:await cancelOrderExchangeQuote(ctx.tenantId,session.userId,req.params.orderId,req.params.quoteId,p.data.note)});}catch(e){return next(e);}
});
storefrontRouter.get("/public/storefront/:tenantSlug/:storeSlug/:storeCode/guest/orders/:orderId/returnable-lines",
 rateLimit({windowMs:60_000,max:30}),async(req,res,next)=>{
 try{
  const id=z.string().uuid().safeParse(req.params.orderId);if(!id.success)return res.status(400).json({error:"INVALID_ORDER_ID"});
  const ctx=await guestContext(req);const session=await guestSession(req,ctx);
  return res.json({data:await listCustomerReturnableLines(ctx.tenantId,session.userId,id.data,session.storeId)});
 }catch(e){return next(e);}
});
storefrontRouter.post("/public/storefront/:tenantSlug/:storeSlug/:storeCode/guest/orders/:orderId/cancellation-requests",
 rateLimit({windowMs:60_000,max:10}),async(req,res,next)=>{
 try{
  const id=z.string().uuid().safeParse(req.params.orderId);if(!id.success)return res.status(400).json({error:"INVALID_ORDER_ID"});
  const p=z.object({idempotencyKey:z.string().min(12).max(120),reason:z.string().trim().min(5).max(500),
   returnLines:z.array(z.object({orderLineId:z.string().uuid(),quantity:z.string().regex(/^\\d{1,12}(\\.\\d{1,3})?$/)})).min(1).max(100).optional()}).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  const ctx=await guestContext(req);const session=await guestSession(req,ctx);
  return res.status(201).json({data:await createOrderCancellationRequest(ctx.tenantId,session.userId,id.data,p.data,session.storeId)});
 }catch(e){return next(e);}
});
storefrontRouter.get("/public/storefront/:tenantSlug/:storeSlug/:storeCode/guest/orders/:orderId/cancellation-requests",
 rateLimit({windowMs:60_000,max:30}),async(req,res,next)=>{
 try{
  const id=z.string().uuid().safeParse(req.params.orderId);if(!id.success)return res.status(400).json({error:"INVALID_ORDER_ID"});
  const ctx=await guestContext(req);const session=await guestSession(req,ctx);
  return res.json({data:await listCustomerCancellationRequests(ctx.tenantId,session.userId,id.data,session.storeId)});
 }catch(e){return next(e);}
});
storefrontRouter.post("/public/storefront/:tenantSlug/:storeSlug/:storeCode/guest/claim-account",
 rateLimit({windowMs:60_000,max:5}),async(req,res,next)=>{
 try{
  const p=z.object({password:z.string().min(12).max(128)}).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  const ctx=await guestContext(req);const session=await guestSession(req,ctx);
  return res.json({data:await claimGuestCheckoutAccount(ctx.tenantId,session,p.data.password)});
 }catch(e){return next(e);}
});
storefrontRouter.post("/public/storefront/:tenantSlug/:storeSlug/:storeCode/guest/logout",
 rateLimit({windowMs:60_000,max:20}),async(req,res,next)=>{
 try{const ctx=await guestContext(req);const session=await guestSession(req,ctx);return res.json({data:await revokeGuestCheckoutSession(ctx.tenantId,session)});}
 catch(e){return next(e);}
});

storefrontRouter.get("/public/storefront/:tenantSlug/:storeSlug/:storeCode",rateLimit({windowMs:60_000,max:120}),async(req,res,next)=>{
 try{return res.json({data:await getPublicStorefront(req.params.tenantSlug,req.params.storeSlug,req.params.storeCode)});}catch(e){return next(e);}
});
storefrontRouter.get("/public/storefront/:tenantSlug/:storeSlug/:storeCode/categories",rateLimit({windowMs:60_000,max:120}),async(req,res,next)=>{
 try{return res.json({data:await listPublicCategories(req.params.tenantSlug,req.params.storeSlug,req.params.storeCode)});}catch(e){return next(e);}
});
storefrontRouter.get("/public/storefront/:tenantSlug/:storeSlug/:storeCode/products",rateLimit({windowMs:60_000,max:120}),async(req,res,next)=>{
 try{const p=z.object({search:z.string().trim().max(120).optional(),categoryId:z.string().uuid().optional(),
 limit:z.coerce.number().int().min(1).max(50).default(24),offset:z.coerce.number().int().min(0).default(0)}).safeParse(req.query);
 if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
 return res.json({data:await listPublicProducts(req.params.tenantSlug,req.params.storeSlug,req.params.storeCode,p.data)});}catch(e){return next(e);}
});
storefrontRouter.get("/public/storefront/:tenantSlug/:storeSlug/:storeCode/products/:variantId",rateLimit({windowMs:60_000,max:120}),async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.variantId);if(!id.success)return res.status(400).json({error:"INVALID_VARIANT_ID"});
 return res.json({data:await getPublicProduct(req.params.tenantSlug,req.params.storeSlug,req.params.storeCode,id.data)});}catch(e){return next(e);}
});

storefrontRouter.post("/public/storefront/:tenantSlug/:storeSlug/:storeCode/guest/orders/:orderId/exchange-quotes/:quoteId/payment-session",rateLimit({windowMs:60_000,max:10}),async(req,res,next)=>{
 try{
  const id=z.object({orderId:z.string().uuid(),quoteId:z.string().uuid()}).safeParse(req.params);if(!id.success)return res.status(400).json({error:"VALIDATION_ERROR"});
  const ctx=await guestContext(req),session=await guestSession(req,ctx);
  if(!env.RAZORPAY_KEY_ID||!env.RAZORPAY_KEY_SECRET||!env.RAZORPAY_PAYMENT_RETURN_URL||!env.RAZORPAY_PAYMENT_CALLBACK_URL)return res.status(503).json({error:"RAZORPAY_STANDARD_CHECKOUT_NOT_CONFIGURED"});
  const data=await createOrderExchangeSettlementPaymentSession(ctx.tenantId,session.userId,id.data.quoteId,id.data.orderId,{keyId:env.RAZORPAY_KEY_ID,keySecret:env.RAZORPAY_KEY_SECRET,returnUrl:env.RAZORPAY_PAYMENT_RETURN_URL,callbackUrl:env.RAZORPAY_PAYMENT_CALLBACK_URL});
  return res.status(201).json({data});
 }catch(e){return next(e);}
});
storefrontRouter.post("/public/storefront/:tenantSlug/:storeSlug/:storeCode/guest/orders/:orderId/exchange-quotes/:quoteId/reconcile-payment",rateLimit({windowMs:60_000,max:20}),async(req,res,next)=>{
 try{const id=z.object({orderId:z.string().uuid(),quoteId:z.string().uuid()}).safeParse(req.params);if(!id.success)return res.status(400).json({error:"VALIDATION_ERROR"});
 const ctx=await guestContext(req),session=await guestSession(req,ctx);
 return res.json({data:await reconcileOrderExchangeSettlementPayment(ctx.tenantId,session.userId,id.data.quoteId,id.data.orderId)});
 }catch(e){return next(e);}
});
storefrontRouter.post("/public/storefront/:tenantSlug/:storeSlug/:storeCode/guest/exchange-quotes/:quoteId/request-delivery-proof-otp",rateLimit({windowMs:60_000,max:5}),async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.quoteId);if(!id.success)return res.status(400).json({error:"INVALID_EXCHANGE_QUOTE_ID"});
 const ctx=await guestContext(req),session=await guestSession(req,ctx);
 return res.json({data:await issueExchangeReplacementDeliveryProofOtp(ctx.tenantId,session.userId,id.data)});
 }catch(e){return next(e);}
});
storefrontRouter.post("/public/storefront/:tenantSlug/:storeSlug/:storeCode/guest/exchange-quotes/:quoteId/confirm-delivery-proof",rateLimit({windowMs:60_000,max:8}),async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.quoteId);if(!id.success)return res.status(400).json({error:"INVALID_EXCHANGE_QUOTE_ID"});
 const p=z.object({challengeId:z.string().uuid(),recipientName:z.string().trim().min(2).max(180),signatureText:z.string().trim().min(3).max(500),otpCode:z.string().regex(/^\\d{6}$/),photoDataUrl:z.string().max(820000).nullable().optional()}).strict().safeParse(req.body);
 if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
 const ctx=await guestContext(req),session=await guestSession(req,ctx);
 return res.json({data:await submitExchangeReplacementDeliveryProof(ctx.tenantId,session.userId,id.data,p.data)});
 }catch(e){return next(e);}
});
storefrontRouter.get("/public/storefront/:tenantSlug/:storeSlug/:storeCode/guest/exchange-quotes/:quoteId/delivery-proof-photo",rateLimit({windowMs:60_000,max:20}),async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.quoteId);if(!id.success)return res.status(400).json({error:"INVALID_EXCHANGE_QUOTE_ID"});
 const ctx=await guestContext(req),session=await guestSession(req,ctx);
 const photo=await getExchangeReplacementDeliveryProofPhoto(ctx.tenantId,session.userId,id.data);
 return res.type(photo.mimeType).set("cache-control","private, no-store").send(photo.bytes);
 }catch(e){return next(e);}
});

storefrontRouter.get("/public/storefront/:tenantSlug/:storeSlug/:storeCode/guest/orders/:orderId/exchange-quotes/:quoteId/settlement-status",rateLimit({windowMs:60_000,max:30}),async(req,res,next)=>{
 try{const id=z.object({orderId:z.string().uuid(),quoteId:z.string().uuid()}).safeParse(req.params);if(!id.success)return res.status(400).json({error:"VALIDATION_ERROR"});
 const ctx=await guestContext(req),session=await guestSession(req,ctx);
 return res.json({data:await getCustomerOrderExchangeSettlementStatus(ctx.tenantId,session.userId,id.data.orderId,id.data.quoteId,session.storeId)});
 }catch(e){return next(e);}
});

storefrontRouter.get("/public/storefront/:tenantSlug/:storeSlug/:storeCode/guest/orders/:orderId/exchange-quotes/:quoteId/fulfilment-status",rateLimit({windowMs:60_000,max:30}),async(req,res,next)=>{
 try{const id=z.object({orderId:z.string().uuid(),quoteId:z.string().uuid()}).safeParse(req.params);if(!id.success)return res.status(400).json({error:"VALIDATION_ERROR"});
 const ctx=await guestContext(req),session=await guestSession(req,ctx);
 return res.json({data:await getCustomerOrderExchangeFulfilmentStatus(ctx.tenantId,session.userId,id.data.orderId,id.data.quoteId,session.storeId)});
 }catch(e){return next(e);}
});
