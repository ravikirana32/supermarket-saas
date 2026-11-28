import {describe,it,expect} from "vitest";
import {calculateTaxMinor,calculateCommissionMinor,calculateValuationMinor,quantityToMilli,assertBalancedJournal} from "./calculations.js";

describe("P29 finance arithmetic contracts",()=>{
 it("rounds GST in minor currency units without floating point",()=>{
  expect(calculateTaxMinor("10001",1800)).toBe("1800");
  expect(calculateTaxMinor("10000",500)).toBe("500");
 });
 it("calculates marketplace commission with basis-point precision",()=>{
  expect(calculateCommissionMinor("100000",250)).toBe("2500");
  expect(calculateCommissionMinor("999",100)).toBe("10");
 });
 it("calculates inventory valuation from quantity to three decimal places",()=>{
  expect(calculateValuationMinor("1.250","1000")).toBe("1250");
  expect(calculateValuationMinor("0.001","999")).toBe("1");
  expect(quantityToMilli("12.345")).toBe(12345n);
 });
 it("accepts balanced journals and rejects imbalance or two-sided lines",()=>{
  expect(assertBalancedJournal([{debitMinor:"1250",creditMinor:"0"},{debitMinor:"0",creditMinor:"1250"}])).toBe("1250");
  expect(()=>assertBalancedJournal([{debitMinor:"100",creditMinor:"0"},{debitMinor:"0",creditMinor:"99"}])).toThrow("JOURNAL_NOT_BALANCED");
  expect(()=>assertBalancedJournal([{debitMinor:"100",creditMinor:"100"},{debitMinor:"0",creditMinor:"0"}])).toThrow();
 });
});
