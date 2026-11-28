import { Router, type Request } from "express";
import { createHash } from "node:crypto";
import { z } from "zod";
import { env } from "../config/env.js";
import { rateLimit } from "../security/rate-limit.js";
import { syncRefundDisputeWebhook } from "./refund-recovery-service.js";
import { verifyRefundDisputeWebhookSignature } from "./refund-dispute-webhook-contract.js";

declare global { namespace Express { interface Request { rawBody?: Buffer; } } }
export const refundDisputeWebhookRouter = Router();
const schema = z.object({ tenantId:z.string().uuid(), providerCode:z.string().trim().min(2).max(60),
  providerDisputeId:z.string().trim().min(3).max(160), eventId:z.string().trim().min(3).max(180),
  status:z.enum(["needs_response","under_review","won","lost","closed"]),
  occurredAt:z.string().datetime() }).strict();
refundDisputeWebhookRouter.post("/billing/provider-disputes/webhook",
 rateLimit({windowMs:60_000,max:120,key:req=>`${req.ip??"unknown"}:refund-dispute-webhook`}),async(req,res,next)=>{
 try {
  if(!env.REFUND_DISPUTE_WEBHOOK_SECRET)return res.status(503).json({error:"REFUND_DISPUTE_WEBHOOK_NOT_CONFIGURED"});
  const raw=(req as Request & {rawBody?:Buffer}).rawBody;
  const signature=String(req.header("x-dispute-signature")??"");
  if(!raw||!signature)return res.status(401).json({error:"WEBHOOK_SIGNATURE_REQUIRED"});
  if(!verifyRefundDisputeWebhookSignature(raw,signature,env.REFUND_DISPUTE_WEBHOOK_SECRET))return res.status(401).json({error:"WEBHOOK_SIGNATURE_INVALID"});
  const parsed=schema.safeParse(req.body);if(!parsed.success)return res.status(400).json({error:"VALIDATION_ERROR",details:parsed.error.flatten()});
  const data=await syncRefundDisputeWebhook(parsed.data.tenantId,{providerCode:parsed.data.providerCode,
   providerDisputeId:parsed.data.providerDisputeId,providerEventId:parsed.data.eventId,
   providerStatus:parsed.data.status,occurredAt:parsed.data.occurredAt,payloadHash:createHash("sha256").update(raw).digest("hex")});
  return res.status(data.replayed?200:202).json({data});
 } catch(error) { return next(error); }
});
