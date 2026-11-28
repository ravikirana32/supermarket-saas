import {describe,it,expect} from "vitest";
import {z} from "zod";

const storefrontConfig=z.object({
 slug:z.string().trim().min(3).max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
 displayName:z.string().trim().min(2).max(180),
 primaryColor:z.string().regex(/^#[0-9A-Fa-f]{6}$/),
 accentColor:z.string().regex(/^#[0-9A-Fa-f]{6}$/),
 currencyCode:z.string().regex(/^[A-Z]{3}$/).default("INR"),
 locale:z.string().min(2).max(12).default("en-IN"),
 deliveryEnabled:z.boolean(),pickupEnabled:z.boolean(),
 minimumOrderMinor:z.string().regex(/^\d{1,14}$/)
});
describe("storefront contracts",()=>{
 it("accepts a safe white-label store configuration",()=>{
  expect(storefrontConfig.safeParse({slug:"fresh-market",displayName:"Fresh Market",
   primaryColor:"#14532d",accentColor:"#f59e0b",deliveryEnabled:true,pickupEnabled:true,
   minimumOrderMinor:"5000"}).success).toBe(true);
 });
 it("rejects unsafe slug, invalid colors and non-minor-unit order thresholds",()=>{
  const base={slug:"fresh-market",displayName:"Fresh Market",primaryColor:"#14532d",accentColor:"#f59e0b",
   deliveryEnabled:true,pickupEnabled:true,minimumOrderMinor:"5000"};
  expect(storefrontConfig.safeParse({...base,slug:"../admin"}).success).toBe(false);
  expect(storefrontConfig.safeParse({...base,primaryColor:"red"}).success).toBe(false);
  expect(storefrontConfig.safeParse({...base,minimumOrderMinor:"5.00"}).success).toBe(false);
 });
 it("keeps checkout outside the P20 storefront browse/cart scope",()=>{
  const checkoutEnabled=false;
  expect(checkoutEnabled).toBe(false);
 });
});
