import {describe,expect,it} from "vitest";
import {assessRefundWebhook,matchesMarketplaceRefund} from "./refund-webhook-policy.js";

const base = {
  event: "refund.processed" as const,
  currentStatus: "refund_pending",
  providerAmount: 1250,
  expectedAmount: "1250",
  providerPaymentId: "pay_123",
  expectedPaymentId: "pay_123",
  currency: "INR",
};

describe("Razorpay refund webhook policy", () => {
  it("confirms only a matching payment, amount and currency", () => {
    expect(assessRefundWebhook(base)).toEqual({status:"confirmed"});
  });
  it("rejects mismatched amount, payment and currency", () => {
    expect(assessRefundWebhook({...base,providerAmount:1251})).toEqual({status:"invalid",reason:"REFUND_AMOUNT_MISMATCH"});
    expect(assessRefundWebhook({...base,providerPaymentId:"pay_other"})).toEqual({status:"invalid",reason:"REFUND_PAYMENT_MISMATCH"});
    expect(assessRefundWebhook({...base,currency:"USD"})).toEqual({status:"invalid",reason:"REFUND_CURRENCY_MISMATCH"});
  });
  it("does not allow a failed event to downgrade a confirmed refund", () => {
    expect(assessRefundWebhook({...base,event:"refund.failed",currentStatus:"confirmed"}))
      .toEqual({status:"conflict",reason:"CONFLICTING_TERMINAL_REFUND_EVENT"});
  });
  it("does not allow a processed event to rewrite a failed refund", () => {
    expect(assessRefundWebhook({...base,currentStatus:"failed"}))
      .toEqual({status:"conflict",reason:"CONFLICTING_TERMINAL_REFUND_EVENT"});
  });
  it("treats same terminal events as idempotent duplicates", () => {
    expect(assessRefundWebhook({...base,currentStatus:"confirmed"})).toEqual({status:"duplicate"});
    expect(assessRefundWebhook({...base,event:"refund.failed",currentStatus:"failed"})).toEqual({status:"duplicate"});
  });
});

describe("Razorpay refund reconciliation identity",()=>{
 const provider={providerRefundId:"rfnd_123",expectedProviderRefundId:null,notes:{parentRefundId:"refund-1"},expectedRefundId:"refund-1",providerAmount:1250,expectedAmount:"1250",providerPaymentId:"pay_123",expectedPaymentId:"pay_123",currency:"INR"};
 it("accepts only an exact refund/payment/amount/currency match",()=>expect(matchesMarketplaceRefund(provider)).toBe(true));
 it.each([
  ["wrong refund ID",{...provider,notes:{parentRefundId:"other"}}],
  ["wrong provider refund",{...provider,providerRefundId:"rfnd_other"}],
  ["wrong amount",{...provider,providerAmount:1251}],
  ["wrong payment",{...provider,providerPaymentId:"pay_other"}],
  ["wrong currency",{...provider,currency:"USD"}],
  ["missing notes",{...provider,notes:null}],
 ] as const)("rejects %s",(_label,input)=>expect(matchesMarketplaceRefund(input)).toBe(false));
});
