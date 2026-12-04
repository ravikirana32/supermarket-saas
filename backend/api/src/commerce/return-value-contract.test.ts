import {describe,it,expect} from "vitest";
import {calculateCumulativeReturnValueMinor} from "./return-value-contract.js";
describe("cumulative return line value allocation",()=>{
 it("allocates rounding remainder across partial returns so the full quantity equals the original line total",()=>{
  const first=calculateCumulativeReturnValueMinor({lineTotalMinor:"1001",orderedQuantity:"3",previousReturnedQuantity:"0",requestedQuantity:"1"});
  const second=calculateCumulativeReturnValueMinor({lineTotalMinor:"1001",orderedQuantity:"3",previousReturnedQuantity:"1",requestedQuantity:"1"});
  const third=calculateCumulativeReturnValueMinor({lineTotalMinor:"1001",orderedQuantity:"3",previousReturnedQuantity:"2",requestedQuantity:"1"});
  expect([first,second,third]).toEqual(["334","333","334"]);
  expect([first,second,third].reduce((sum,value)=>sum+BigInt(value),0n)).toBe(1001n);
 });
 it("supports milli-quantity allocation without floating point arithmetic",()=>{
  expect(calculateCumulativeReturnValueMinor({lineTotalMinor:"10000",orderedQuantity:"3.500",previousReturnedQuantity:"1.250",requestedQuantity:"1.250"})).toBe("3572");
 });
 it("rejects a return quantity beyond the remaining original line quantity",()=>{
  expect(()=>calculateCumulativeReturnValueMinor({lineTotalMinor:"10000",orderedQuantity:"3",previousReturnedQuantity:"2",requestedQuantity:"2"})).toThrow("RETURN_QUANTITY_EXCEEDS_REMAINING");
 });
});
