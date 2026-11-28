import {describe,it,expect} from "vitest";
import {z} from "zod";
const filters=z.object({
 search:z.string().trim().max(120).optional(),city:z.string().trim().min(2).max(100).optional(),
 stateCode:z.string().trim().length(2).optional(),postalCode:z.string().trim().min(4).max(12).optional(),
 storeType:z.enum(["supermarket","convenience","dark_store"]).optional(),
 category:z.string().trim().max(40).optional(),fulfilment:z.enum(["delivery","pickup"]).optional(),
 latitude:z.coerce.number().min(-90).max(90).optional(),longitude:z.coerce.number().min(-180).max(180).optional(),
 radiusKm:z.coerce.number().min(.1).max(250).optional(),openNow:z.enum(["true","false"]).transform(v=>v==="true").default(false),
 featured:z.enum(["true","false"]).transform(v=>v==="true").default(false),limit:z.coerce.number().int().min(1).max(50).default(20),
 offset:z.coerce.number().int().min(0).max(10000).default(0)
}).refine(v=>(v.latitude===undefined)===(v.longitude===undefined)).refine(v=>v.radiusKm===undefined||v.latitude!==undefined);
const profile=z.object({
 showInMarketplace:z.boolean().default(true),acceptingOrders:z.boolean().default(true),featured:z.boolean().default(false),
 categoryCodes:z.array(z.string().min(1).max(40)).max(20).default([]),
 serviceCities:z.array(z.string().min(2).max(100)).max(100).default([]),
 servicePostalCodes:z.array(z.string().min(4).max(12)).max(500).default([]),
 deliveryRadiusKm:z.number().min(0).max(250).nullable().optional(),
 pickupInstructions:z.string().max(1000).nullable().optional(),
 deliveryInstructions:z.string().max(1000).nullable().optional()
});
describe("P25 marketplace discovery contracts",()=>{
 it("accepts a city and fulfilment search",()=>expect(filters.safeParse({city:"Bengaluru",fulfilment:"delivery"}).success).toBe(true));
 it("requires latitude and longitude together",()=>expect(filters.safeParse({latitude:12.9}).success).toBe(false));
 it("rejects out-of-range coordinates and radius",()=>{
  expect(filters.safeParse({latitude:120,longitude:77}).success).toBe(false);
  expect(filters.safeParse({latitude:12,longitude:77,radiusKm:500}).success).toBe(false);
 });
 it("parses false query flags as false",()=>expect(filters.parse({openNow:"false",featured:"false"}).openNow).toBe(false));
 it("caps page size and rejects invalid fulfilment",()=>{
  expect(filters.safeParse({limit:100}).success).toBe(false);
  expect(filters.safeParse({fulfilment:"shipping"}).success).toBe(false);
 });
 it("accepts a store delivery service profile",()=>expect(profile.safeParse({serviceCities:["Bengaluru"],servicePostalCodes:["560001"],deliveryRadiusKm:12}).success).toBe(true));
 it("rejects invalid service radius and excessive postal list",()=>{
  expect(profile.safeParse({deliveryRadiusKm:300}).success).toBe(false);
  expect(profile.safeParse({servicePostalCodes:Array(501).fill("560001")}).success).toBe(false);
 });
});
