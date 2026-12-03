import {describe,expect,it} from "vitest";
import {validateRazorpayWebhookEnvelope} from "./razorpay-webhook-contract.js";

describe("Razorpay webhook envelope validation",()=>{
  it("accepts supported provider event IDs and event types",()=>{
    expect(validateRazorpayWebhookEnvelope("evt_1234567890","payment.captured")).toBe("valid");
    expect(validateRazorpayWebhookEnvelope("evt-payment-failed:123","payment.failed")).toBe("valid");
    expect(validateRazorpayWebhookEnvelope("evt-refund:123","refund.processed")).toBe("valid");
  });
  it("rejects missing, whitespace-padded and oversized event IDs",()=>{
    expect(validateRazorpayWebhookEnvelope("","payment.captured")).toBe("INVALID_EVENT_ID");
    expect(validateRazorpayWebhookEnvelope(" evt_123","payment.captured")).toBe("INVALID_EVENT_ID");
    expect(validateRazorpayWebhookEnvelope("x".repeat(181),"payment.captured")).toBe("INVALID_EVENT_ID");
  });
  it("rejects event IDs containing control characters",()=>{
    expect(validateRazorpayWebhookEnvelope("evt_123\n","payment.captured")).toBe("INVALID_EVENT_ID");
  });
  it("rejects unsupported event types before persistence",()=>{
    expect(validateRazorpayWebhookEnvelope("evt_123","payment.authorized")).toBe("UNSUPPORTED_EVENT");
    expect(validateRazorpayWebhookEnvelope("evt_123","")).toBe("UNSUPPORTED_EVENT");
  });
});
