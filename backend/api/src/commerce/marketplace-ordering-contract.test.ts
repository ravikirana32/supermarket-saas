import {describe,it,expect} from "vitest";
import {z} from "zod";

const existingInvite=z.object({
 token:z.string().min(32).max(128),termsAccepted:z.literal(true),
 privacyAccepted:z.literal(true),policyVersion:z.string().min(1).max(40).default("2026-11")
});
const checkout=z.object({
 cartId:z.string().uuid(),idempotencyKey:z.string().min(12).max(120),
 paymentMethod:z.enum(["online","cash_on_delivery"]),
 fulfilmentMethod:z.enum(["pickup","delivery"])
});
describe("P26 marketplace ordering contracts",()=>{
 it("requires a high-entropy invitation token and explicit consents to link an existing identity",()=>{
  const valid={token:"x".repeat(43),termsAccepted:true,privacyAccepted:true,policyVersion:"2026-11"};
  expect(existingInvite.safeParse(valid).success).toBe(true);
  expect(existingInvite.safeParse({...valid,termsAccepted:false}).success).toBe(false);
  expect(existingInvite.safeParse({...valid,privacyAccepted:false}).success).toBe(false);
  expect(existingInvite.safeParse({...valid,token:"short"}).success).toBe(false);
 });
 it("requires a stable client idempotency key and supported payment/fulfilment modes",()=>{
  const valid={cartId:"00000000-0000-4000-8000-000000000001",idempotencyKey:"marketplace-2026-unique-01",paymentMethod:"cash_on_delivery",fulfilmentMethod:"delivery"};
  expect(checkout.safeParse(valid).success).toBe(true);
  expect(checkout.safeParse({...valid,idempotencyKey:"short"}).success).toBe(false);
  expect(checkout.safeParse({...valid,paymentMethod:"client_paid"}).success).toBe(false);
 });
});
