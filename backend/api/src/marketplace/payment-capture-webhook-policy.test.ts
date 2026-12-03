import {describe,expect,it} from "vitest";
import {assessPaymentCapture,assessPaymentFailure} from "./payment-capture-webhook-policy.js";

const base = {
  attemptStatus:"created",
  storedPaymentId:null,
  incomingPaymentId:"pay_123",
  anotherAttemptCaptured:false,
};

describe("Razorpay marketplace capture attempt correlation",()=>{
  it("accepts the payment for its matching active attempt",()=>{
    expect(assessPaymentCapture(base)).toEqual({status:"accept"});
  });
  it("treats an already captured same payment as a duplicate",()=>{
    expect(assessPaymentCapture({...base,attemptStatus:"captured",storedPaymentId:"pay_123"})).toEqual({status:"duplicate"});
  });
  it("holds a capture arriving after a failed attempt for operator review",()=>{
    expect(assessPaymentCapture({...base,attemptStatus:"failed"})).toEqual({status:"attention_required",reason:"CAPTURE_AFTER_FAILED_ATTEMPT"});
  });
  it("holds a second attempt capture when another attempt already captured",()=>{
    expect(assessPaymentCapture({...base,anotherAttemptCaptured:true})).toEqual({status:"attention_required",reason:"ANOTHER_ATTEMPT_ALREADY_CAPTURED"});
  });
  it("rejects a conflicting payment ID and malformed provider IDs",()=>{
    expect(assessPaymentCapture({...base,storedPaymentId:"pay_other"})).toEqual({status:"attention_required",reason:"PAYMENT_ID_CONFLICT"});
    expect(assessPaymentCapture({...base,incomingPaymentId:""})).toEqual({status:"invalid",reason:"PAYMENT_ID_INVALID"});
  });
});


describe("Razorpay marketplace payment failure policy",()=>{
 it("records a failed payment without terminalizing the parent order attempt",()=>{
  expect(assessPaymentFailure({attemptStatus:"created",storedPaymentId:null,incomingPaymentId:"pay_123",providerStatus:"failed"})).toEqual({status:"recorded"});
 });
 it("treats a duplicate failure callback as idempotent when the same payment is already recorded",()=>expect(assessPaymentFailure({attemptStatus:"failed",storedPaymentId:"pay_123",incomingPaymentId:"pay_123",providerStatus:"failed"})).toEqual({status:"duplicate"}));
 it("does not downgrade a captured payment",()=>expect(assessPaymentFailure({attemptStatus:"captured",storedPaymentId:"pay_123",incomingPaymentId:"pay_123",providerStatus:"failed"})).toMatchObject({status:"conflict",reason:"PAYMENT_FAILURE_AFTER_CAPTURE"}));
 it("rejects conflicting payment identity and invalid status",()=>{
  expect(assessPaymentFailure({attemptStatus:"created",storedPaymentId:"pay_old",incomingPaymentId:"pay_new",providerStatus:"failed"}).status).toBe("conflict");
  expect(assessPaymentFailure({attemptStatus:"created",storedPaymentId:null,incomingPaymentId:"pay_123",providerStatus:"captured"}).status).toBe("invalid");
 });
});
