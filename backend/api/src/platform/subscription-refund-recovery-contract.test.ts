import { describe, expect, it } from "vitest";
import { normalizeSubscriptionRefundFailureCode } from "./commercialization-service.js";

describe("P277 subscription refund recovery contracts",()=>{
 it("normalizes provider failure codes to stable uppercase machine codes",()=>{
  expect(normalizeSubscriptionRefundFailureCode("  insufficient_funds ")).toBe("INSUFFICIENT_FUNDS");
 });
 it("rejects free-form provider messages and unsafe failure codes",()=>{
  expect(()=>normalizeSubscriptionRefundFailureCode("Card declined: contact bank")).toThrow("INVALID_REFUND_FAILURE_CODE");
  expect(()=>normalizeSubscriptionRefundFailureCode("")).toThrow("INVALID_REFUND_FAILURE_CODE");
 });
});
