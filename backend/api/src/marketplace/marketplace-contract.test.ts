import {describe,it,expect} from "vitest";
import {z} from "zod";

const request=z.object({
 idempotencyKey:z.string().min(12).max(120),
 paymentMethod:z.literal("cash_on_delivery"),
 fulfilmentMethod:z.literal("delivery"),
 carts:z.array(z.object({tenantSlug:z.string().min(1).max(80),cartId:z.string().uuid()})).min(2).max(10),
 address:z.object({recipientName:z.string().min(2),phone:z.string().min(7),line1:z.string().min(3),
  city:z.string().min(2),stateCode:z.string().length(2),postalCode:z.string().min(4),countryCode:z.string().length(2)}),
 profile:z.object({displayName:z.string().min(2),email:z.string().email().nullable().optional(),phone:z.string().min(7).nullable().optional()})
});
describe("P27 marketplace parent-order contracts",()=>{
 const valid={idempotencyKey:"marketplace-parent-2026-0001",paymentMethod:"cash_on_delivery",fulfilmentMethod:"delivery",
  carts:[{tenantSlug:"store-one",cartId:"00000000-0000-4000-8000-000000000001"},{tenantSlug:"store-two",cartId:"00000000-0000-4000-8000-000000000002"}],
  address:{recipientName:"Customer",phone:"9876543210",line1:"10 Main Road",city:"Bengaluru",stateCode:"KA",postalCode:"560001",countryCode:"IN"},
  profile:{displayName:"Customer One",email:"customer@example.com"}};
 it("accepts a two-store COD delivery order",()=>expect(request.safeParse(valid).success).toBe(true));
 it("rejects a single-store request and more than ten stores",()=>{
  expect(request.safeParse({...valid,carts:[valid.carts[0]]}).success).toBe(false);
  expect(request.safeParse({...valid,carts:Array.from({length:11},(_,i)=>({tenantSlug:`store-${i}`,cartId:"00000000-0000-4000-8000-000000000001"}))}).success).toBe(false);
 });
 it("does not permit online or pickup until split settlement and pickup coordination exist",()=>{
  expect(request.safeParse({...valid,paymentMethod:"online"}).success).toBe(false);
  expect(request.safeParse({...valid,fulfilmentMethod:"pickup"}).success).toBe(false);
 });
 it("requires a stable parent idempotency key and valid cart identifiers",()=>{
  expect(request.safeParse({...valid,idempotencyKey:"short"}).success).toBe(false);
  expect(request.safeParse({...valid,carts:[{...valid.carts[0],cartId:"bad"},valid.carts[1]]}).success).toBe(false);
 });
});
