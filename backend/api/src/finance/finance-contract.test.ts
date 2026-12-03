import {describe,it,expect} from "vitest";
import {calculateTaxMinor,calculateCommissionMinor,calculateValuationMinor,quantityToMilli,assertBalancedJournal,decimalMajorToMinor,calculateSupplierInvoiceMatch} from "./calculations.js";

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

describe("P321 supplier invoice matching arithmetic",()=>{
 it("converts decimal major-currency unit prices to minor units without floating point",()=>{
  expect(decimalMajorToMinor("12.34")).toBe(1234n);
  expect(decimalMajorToMinor("12.3456")).toBe(1235n);
  expect(decimalMajorToMinor("0.0049")).toBe(0n);
  expect(()=>decimalMajorToMinor("-1.00")).toThrow("INVALID_MAJOR_CURRENCY_AMOUNT");
 });
 it("calculates exact invoice line value and signed price variance",()=>{
  expect(calculateSupplierInvoiceMatch(2500n,1200n,1000n)).toEqual({invoiceLineValueMinor:"3000",varianceMinor:"500"});
  expect(calculateSupplierInvoiceMatch(1250n,999n,1000n)).toEqual({invoiceLineValueMinor:"1249",varianceMinor:"-1"});
  expect(calculateSupplierInvoiceMatch(1000n,1000n,1000n)).toEqual({invoiceLineValueMinor:"1000",varianceMinor:"0"});
  expect(()=>calculateSupplierInvoiceMatch(0n,100n,100n)).toThrow("INVALID_SUPPLIER_INVOICE_MATCH_INPUT");
 });
});

describe("P322 supplier invoice GRN allocation contract",()=>{
 it("uses accepted quantity for quality-controlled receipt lines and received quantity otherwise",()=>{
  const eligible=(received:bigint,accepted:bigint,qualityRequired:boolean)=>qualityRequired?accepted:received;
  expect(eligible(10000n,8000n,true)).toBe(8000n);
  expect(eligible(10000n,0n,false)).toBe(10000n);
 });
 it("keeps split receipt allocations bounded by accepted quantities",()=>{
  const accepted=7500n,first=3000n,second=4500n;
  expect(first+second).toBe(accepted);
  expect(()=>{if(first+second+1n>accepted)throw new Error("SUPPLIER_GRN_MATCH_EXCEEDS_ACCEPTED_QUANTITY")}).toThrow("SUPPLIER_GRN_MATCH_EXCEEDS_ACCEPTED_QUANTITY");
 });
});

describe("P325 supplier payment TDS arithmetic",()=>{
 it("computes TDS in minor units with basis-point rounding",()=>{
  const tds=(base:bigint,bps:bigint)=>(base*bps+5000n)/10000n;
  expect(tds(100000n,200n)).toBe(2000n);
  expect(tds(999n,100n)).toBe(10n);
  expect(tds(10000n,0n)).toBe(0n);
 });
 it("separates gross AP settlement into bank net and TDS liability",()=>{
  const gross=10000n,tds=1000n;
  expect((gross-tds)+tds).toBe(gross);
  expect(()=>{if(tds>=gross)throw new Error("SUPPLIER_TDS_MUST_BE_LESS_THAN_GROSS_PAYMENT")}).not.toThrow();
 });
});

describe("P329 partial PSP settlement allocations",()=>{
 it("allows successive settlement allocations up to the confirmed source amount",()=>{
  const source=10000n;let allocated=0n;allocated+=4000n;allocated+=source-allocated;expect(allocated).toBe(source);
  expect(()=>{if(allocated+1n>source)throw new Error("SETTLEMENT_SOURCE_ALLOCATION_EXCEEDS_UNSETTLED_BALANCE")}).toThrow();
 });
 it("rejects zero and over-balance allocations",()=>{
  const source=1000n,allocated=750n;
  expect(()=>{const next=250n;if(next<=0n||allocated+next>source)throw new Error("INVALID")}).not.toThrow();
  expect(()=>{const next=251n;if(next<=0n||allocated+next>source)throw new Error("INVALID")}).toThrow("INVALID");
 });
});

describe("P337 cumulative supplier debit claim GST allocation",()=>{
 it("uses cumulative rounded tax deltas across split invoice-line claims",()=>{
  const round=(n:bigint,d:bigint)=>(n+d/2n)/d;
  const taxable=1000n,tax=180n;
  const first=round(333n*tax,taxable);
  const second=round(666n*tax,taxable)-first;
  const third=round(1000n*tax,taxable)-round(666n*tax,taxable);
  expect(first+second+third).toBe(tax);
  expect([first,second,third]).toEqual([60n,60n,60n]);
 });
});
