import { describe,it,expect } from "vitest";
import { classifySettlementMatch,calculateProviderSettlementTotals } from "./provider-settlement-service.js";
const credit={lineNumber:1,providerReference:"PAY-1",direction:"credit" as const,amountMinor:"12500",currencyCode:"INR"};
describe("GR7-10 provider settlement statement matching",()=>{
 it("matches a confirmed payment with exact reference, direction, amount and currency",()=>{
  expect(classifySettlementMatch(credit,[{ownerType:"payment",ownerId:"p1",amountMinor:"12500",currencyCode:"INR"}]).status).toBe("matched");
 });
 it("classifies amount and currency mismatches without changing the payment",()=>{
  expect(classifySettlementMatch(credit,[{ownerType:"payment",ownerId:"p1",amountMinor:"12499",currencyCode:"INR"}]).status).toBe("amount_mismatch");
  expect(classifySettlementMatch(credit,[{ownerType:"payment",ownerId:"p1",amountMinor:"12500",currencyCode:"USD"}]).status).toBe("currency_mismatch");
 });
 it("does not match a debit statement line to a payment",()=>{
  expect(classifySettlementMatch({...credit,direction:"debit"},[{ownerType:"payment",ownerId:"p1",amountMinor:"12500",currencyCode:"INR"}]).status).toBe("ambiguous");
 });
 it("classifies missing and multiple candidate records explicitly",()=>{
  expect(classifySettlementMatch(credit,[]).status).toBe("unmatched");
  expect(classifySettlementMatch(credit,[{ownerType:"payment",ownerId:"p1",amountMinor:"12500",currencyCode:"INR"},{ownerType:"payment",ownerId:"p2",amountMinor:"12500",currencyCode:"INR"}]).status).toBe("ambiguous");
 });
 it("matches a debit statement line to a confirmed refund",()=>{
  expect(classifySettlementMatch({...credit,direction:"debit"},[{ownerType:"refund",ownerId:"r1",amountMinor:"12500",currencyCode:"INR"}]).status).toBe("matched");
 });
});

describe("GR7-10 provider payout-to-finance bridge calculations",()=>{
 it("nets confirmed refunds, fees and fee tax before bank payout",()=>{
  const result=calculateProviderSettlementTotals([
   {...credit,direction:"credit" as const,amountMinor:"10000"},
   {...credit,lineNumber:2,providerReference:"REF-1",direction:"debit" as const,amountMinor:"1500"}
  ],"250","45");
  expect(result).toEqual({currencyCode:"INR",grossMinor:"10000",refundMinor:"1500",feeMinor:"250",feeTaxMinor:"45",netMinor:"8205"});
 });
 it("rejects mixed currency and deductions that consume the whole payout",()=>{
  expect(()=>calculateProviderSettlementTotals([
   credit,{...credit,lineNumber:2,currencyCode:"USD"}
  ],"0","0")).toThrow("SETTLEMENT_CURRENCY_MISMATCH");
  expect(()=>calculateProviderSettlementTotals([{...credit,amountMinor:"100"}],"100","0"))
   .toThrow("SETTLEMENT_NET_MUST_BE_POSITIVE");
 });
});
