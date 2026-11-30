import { describe, expect, it } from "vitest";
import { normalizeSubscriptionPaymentFailureCode } from "./commercialization-service.js";

describe("P278 subscription payment failure contracts",()=>{
 it("normalizes stable machine codes",()=>{expect(normalizeSubscriptionPaymentFailureCode(" insufficient_funds ")).toBe("INSUFFICIENT_FUNDS");});
 it("rejects free-form provider messages",()=>{expect(()=>normalizeSubscriptionPaymentFailureCode("Card declined: contact bank")).toThrow("INVALID_PAYMENT_FAILURE_CODE");});
});
