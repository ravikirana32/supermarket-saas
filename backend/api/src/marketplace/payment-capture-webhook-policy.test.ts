import {describe,expect,it} from "vitest";
import {assessPaymentAttemptReuse,assessPaymentCapture} from "./payment-capture-webhook-policy.js";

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

describe("marketplace payment attempt retry policy",()=>{
 const latest={idempotencyKey:"attempt-key-1",providerOrderId:"order_1",status:"failed"};
 it("allows a new key after definitive failure",()=>expect(assessPaymentAttemptReuse(latest,"attempt-key-2")).toBe("create_new"));
 it("does not create a second attempt for a replayed failed key",()=>expect(assessPaymentAttemptReuse(latest,"attempt-key-1")).toBe("failed_attempt_replay"));
 it("replays the exact still-created attempt",()=>expect(assessPaymentAttemptReuse({...latest,status:"created"},"attempt-key-1")).toBe("replay"));
 it("requires reconciliation for ambiguous or captured attempts",()=>{
  expect(assessPaymentAttemptReuse({...latest,status:"outcome_unknown"},"attempt-key-1")).toBe("reconcile");
  expect(assessPaymentAttemptReuse({...latest,status:"captured"},"attempt-key-1")).toBe("reconcile");
 });
 it("rejects a different key while a non-failed attempt is active",()=>expect(assessPaymentAttemptReuse({...latest,status:"created"},"attempt-key-2")).toBe("idempotency_conflict"));
});
