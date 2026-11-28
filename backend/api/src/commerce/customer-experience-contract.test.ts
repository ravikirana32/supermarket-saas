import {describe,it,expect} from "vitest";
import {z} from "zod";

const invitation=z.object({
 token:z.string().min(32).max(128),password:z.string().min(10).max(128),
 displayName:z.string().trim().min(2).max(180),email:z.string().email().nullable().optional(),
 phone:z.string().trim().min(7).max(32).nullable().optional(),termsAccepted:z.literal(true),
 privacyAccepted:z.literal(true),policyVersion:z.string().min(1).max(40)
}).refine(v=>!!(v.email||v.phone));
const address=z.object({
 label:z.string().min(1).max(60),recipientName:z.string().min(2),phone:z.string().min(7),
 line1:z.string().min(3),city:z.string().min(2),stateCode:z.string().length(2),
 postalCode:z.string().min(4),countryCode:z.string().length(2),isDefault:z.boolean()
});
describe("P24 customer experience contracts",()=>{
 const good={token:"a".repeat(43),password:"LongPassword#2026",displayName:"Customer One",email:"one@example.com",termsAccepted:true,privacyAccepted:true,policyVersion:"2026-11"};
 it("accepts a valid invitation registration with explicit consents",()=>expect(invitation.safeParse(good).success).toBe(true));
 it("rejects weak passwords and missing consents",()=>{
  expect(invitation.safeParse({...good,password:"short"}).success).toBe(false);
  expect(invitation.safeParse({...good,privacyAccepted:false}).success).toBe(false);
 });
 it("requires a long invitation capability token",()=>expect(invitation.safeParse({...good,token:"short"}).success).toBe(false));
 it("requires at least one contact method",()=>expect(invitation.safeParse({...good,email:null}).success).toBe(false));
 it("accepts a valid Indian address record",()=>expect(address.safeParse({label:"Home",recipientName:"Customer",phone:"9876543210",line1:"12 Main Road",city:"Bengaluru",stateCode:"KA",postalCode:"560001",countryCode:"IN",isDefault:true}).success).toBe(true));
 it("rejects malformed state codes and postal codes",()=>{
  const v={label:"Home",recipientName:"Customer",phone:"9876543210",line1:"12 Main Road",city:"Bengaluru",stateCode:"KAR",postalCode:"560001",countryCode:"IN",isDefault:true};
  expect(address.safeParse(v).success).toBe(false);expect(address.safeParse({...v,stateCode:"KA",postalCode:"1"}).success).toBe(false);
 });
});
