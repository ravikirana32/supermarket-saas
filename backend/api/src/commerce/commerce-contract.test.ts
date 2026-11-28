import {describe,it,expect} from "vitest";
import {z} from "zod";

const checkout=z.object({
 cartId:z.string().uuid(),idempotencyKey:z.string().min(12).max(120),
 paymentMethod:z.enum(["online","cash_on_delivery"]),providerCode:z.string().min(2).max(60).nullable().optional(),
 fulfilmentMethod:z.enum(["pickup","delivery"]),
 address:z.object({recipientName:z.string().min(2),phone:z.string().min(7),line1:z.string().min(3),
  city:z.string().min(2),stateCode:z.string().length(2),postalCode:z.string().min(4),countryCode:z.string().length(2).default("IN")}).nullable().optional()
}).superRefine((v,ctx)=>{
 if(v.paymentMethod==="online"&&!v.providerCode)ctx.addIssue({code:z.ZodIssueCode.custom,path:["providerCode"],message:"required"});
 if(v.fulfilmentMethod==="delivery"&&!v.address)ctx.addIssue({code:z.ZodIssueCode.custom,path:["address"],message:"required"});
});
const base={cartId:"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",idempotencyKey:"checkout-123456",
 paymentMethod:"online",providerCode:"provider-x",fulfilmentMethod:"delivery",
 address:{recipientName:"Test Customer",phone:"9876543210",line1:"12 Main Road",city:"Bengaluru",
  stateCode:"KA",postalCode:"560001",countryCode:"IN"}};
describe("commerce checkout contracts",()=>{
 it("accepts a valid online delivery checkout",()=>expect(checkout.safeParse(base).success).toBe(true));
 it("requires a provider for online payment",()=>expect(checkout.safeParse({...base,providerCode:null}).success).toBe(false));
 it("requires an address for delivery",()=>expect(checkout.safeParse({...base,address:null}).success).toBe(false));
 it("keeps cash on delivery distinct from online payment",()=>{
  expect(checkout.safeParse({...base,paymentMethod:"cash_on_delivery",providerCode:null}).success).toBe(true);
 });
 it("rejects invalid idempotency keys",()=>expect(checkout.safeParse({...base,idempotencyKey:"short"}).success).toBe(false));
});
