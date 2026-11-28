import { describe, expect, it } from "vitest";
import { createHmac } from "node:crypto";
import { verifyRefundDisputeWebhookSignature } from "./refund-dispute-webhook-contract.js";

describe("refund dispute webhook signature",()=>{
 const raw=Buffer.from('{"eventId":"evt_123"}');
 const secret="s".repeat(40);
 const signature=createHmac("sha256",secret).update(raw).digest("hex");
 it("accepts an exact SHA-256 HMAC signature",()=>expect(verifyRefundDisputeWebhookSignature(raw,signature,secret)).toBe(true));
 it("accepts the prefixed provider signature format",()=>expect(verifyRefundDisputeWebhookSignature(raw,`sha256=${signature}`,secret)).toBe(true));
 it("rejects altered payloads",()=>expect(verifyRefundDisputeWebhookSignature(Buffer.from(`${raw} `),signature,secret)).toBe(false));
 it("rejects malformed signatures",()=>expect(verifyRefundDisputeWebhookSignature(raw,"not-a-signature",secret)).toBe(false));
 it("rejects short secrets",()=>expect(verifyRefundDisputeWebhookSignature(raw,signature,"short")).toBe(false));
});
