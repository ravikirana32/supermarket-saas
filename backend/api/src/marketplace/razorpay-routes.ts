import {Router} from "express";
import {z} from "zod";
import {requireAuth} from "../auth/middleware.js";
import {createMarketplaceRazorpayOrder,processMarketplaceRazorpayWebhook} from "./razorpay-route-service.js";

export const marketplaceRazorpayRouter=Router();
marketplaceRazorpayRouter.post("/marketplace/razorpay/webhook",async(req,res,next)=>{
 try{const raw=(req as typeof req & {rawBody?:Buffer}).rawBody;if(!raw)return res.status(400).json({error:"RAW_WEBHOOK_BODY_REQUIRED"});const signature=String(req.header("x-razorpay-signature")??"");const eventId=String(req.header("x-razorpay-event-id")??"");if(!eventId||eventId.length>180)return res.status(400).json({error:"RAZORPAY_EVENT_ID_REQUIRED"});return res.json({data:await processMarketplaceRazorpayWebhook(raw,signature,eventId)});}catch(e){return next(e);}
});
marketplaceRazorpayRouter.post("/marketplace/orders/:parentOrderId/razorpay/order",requireAuth,async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.parentOrderId),p=z.object({idempotencyKey:z.string().trim().min(12).max(120),amountMinor:z.string().regex(/^[1-9][0-9]{0,17}$/).optional()}).strict().safeParse(req.body);if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});const data=await createMarketplaceRazorpayOrder(req.auth!.userId,id.data,p.data.idempotencyKey,p.data.amountMinor);return res.status(data.replayed?200:201).json({data});}catch(e){return next(e);}
});
