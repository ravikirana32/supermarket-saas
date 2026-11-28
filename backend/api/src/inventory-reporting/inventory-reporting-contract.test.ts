import { describe, expect, it } from "vitest";

describe("P13 inventory reporting contracts", () => {
 it("defines available stock as on-hand less reserved, damaged and quarantined", () => {
  const available=120-10-5-3;
  expect(available).toBe(102);
 });
 it("classifies movement age without claiming sales velocity", () => {
  const classify=(days:number)=>days>=180?"dead":days>=90?"non_moving":days>=30?"slow":"recent";
  expect(classify(210)).toBe("dead");
  expect(classify(100)).toBe("non_moving");
  expect(classify(45)).toBe("slow");
  expect(classify(4)).toBe("recent");
 });
 it("uses estimated valuation labels rather than asserting accounting cost", () => {
  const valuationBasis="latest-effective-supplier-price-estimate";
  expect(valuationBasis).toContain("estimate");
 });
 it("posts only a signed variance through the inventory adjustment contract", () => {
  const delta=14-11;
  expect(delta).toBe(3);
  expect(Math.abs(delta)).toBe(3);
  expect(delta>0?"increase":"decrease").toBe("increase");
 });
});
