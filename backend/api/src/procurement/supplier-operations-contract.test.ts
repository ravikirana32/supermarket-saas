import {describe,expect,it} from "vitest";
import {calculateThreeWayPriceVariance,calculateSupplierRebateMinor} from "./supplier-operations-contract.js";

describe("P287 supplier procurement contracts",()=>{
 it("calculates three-way price variance for fractional quantities",()=>{
  expect(calculateThreeWayPriceVariance("1000","1002","2.500")).toBe("5");
  expect(calculateThreeWayPriceVariance("1002","1000","2.500")).toBe("-5");
 });
 it("calculates capped percent and per-unit rebates in minor units",()=>{
  expect(calculateSupplierRebateMinor("percent","2.5","10000","10")).toBe("250");
  expect(calculateSupplierRebateMinor("per_unit","0.50","5000","3.500")).toBe("175");
  expect(calculateSupplierRebateMinor("percent","10","10000","1","500")).toBe("500");
 });
 it("rejects invalid quantities and rebate values",()=>{
  expect(()=>calculateThreeWayPriceVariance("1000","1002","0")).toThrow("INVALID_QUANTITY");
  expect(()=>calculateSupplierRebateMinor("percent","0","10000","1")).toThrow("INVALID_REBATE_VALUE");
 });
});
