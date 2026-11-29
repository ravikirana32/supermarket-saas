import { describe, expect, it } from "vitest";
import { calculatePlanChangeProration } from "./subscription-plan-change-service.js";

describe("P276 subscription plan proration contracts",()=>{
 it("calculates a half-period monthly upgrade without floating-point drift",()=>{
  const result=calculatePlanChangeProration({oldPriceMinor:"10000",newPriceMinor:"20000",
   remainingMs:15*86400000,oldPeriodMs:30*86400000,newPeriodMs:30*86400000});
  expect(result).toEqual({oldRemainingMinor:"5000",newRemainingMinor:"10000",deltaMinor:"5000"});
 });
 it("calculates a downgrade as a negative base adjustment",()=>{
  const result=calculatePlanChangeProration({oldPriceMinor:"24000",newPriceMinor:"12000",
   remainingMs:10*86400000,oldPeriodMs:30*86400000,newPeriodMs:30*86400000});
  expect(result.deltaMinor).toBe("-4000");
 });
 it("rounds half minor units deterministically",()=>{
  const result=calculatePlanChangeProration({oldPriceMinor:"1",newPriceMinor:"2",
   remainingMs:1,oldPeriodMs:2,newPeriodMs:2});
  expect(result.oldRemainingMinor).toBe("1");
  expect(result.newRemainingMinor).toBe("1");
  expect(result.deltaMinor).toBe("0");
 });
 it("does not create a proration adjustment when no period remains",()=>{
  const result=calculatePlanChangeProration({oldPriceMinor:"10000",newPriceMinor:"20000",
   remainingMs:0,oldPeriodMs:30*86400000,newPeriodMs:30*86400000});
  expect(result.deltaMinor).toBe("0");
 });
});
