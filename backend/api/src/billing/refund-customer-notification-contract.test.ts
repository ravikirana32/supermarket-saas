import { describe, expect, it } from "vitest";
import { refundCustomerNotificationChannel, refundCustomerNotificationKey } from "./refund-customer-notification-contract.js";

describe("refund customer notification contract",()=>{
 const id="9f2e0d9a-9c2a-4d80-9e37-41b8e89c48c1";
 it("creates stable, status-specific idempotency keys",()=>{
  expect(refundCustomerNotificationKey(id,"confirmed")).toBe(`pos-refund-status:${id}:confirmed`);
  expect(refundCustomerNotificationKey(id,"failed")).toBe(`pos-refund-status:${id}:failed`);
  expect(refundCustomerNotificationKey(id,"confirmed")).toBe(refundCustomerNotificationKey(id,"confirmed"));
 });
 it("rejects malformed refund identifiers",()=>{
  expect(()=>refundCustomerNotificationKey("not-a-uuid","confirmed")).toThrow("INVALID_REFUND_INTENT_ID");
 });
 it("prefers email and falls back to SMS",()=>{
  expect(refundCustomerNotificationChannel("a@example.test","+919876543210")).toBe("email");
  expect(refundCustomerNotificationChannel(null,"+919876543210")).toBe("sms");
  expect(refundCustomerNotificationChannel(null,null)).toBeNull();
 });
});
