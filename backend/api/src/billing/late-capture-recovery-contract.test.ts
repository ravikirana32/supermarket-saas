import { describe, expect, it } from "vitest";
import { shouldCreateLateCaptureRecovery } from "./late-capture-recovery-contract.js";
const base={authenticatedCallback:true,tenderStatus:"pending",billStatus:"pending_payment",providerStatusConflict:false,
 amountMinor:"1250",tenderAmountMinor:"1250",currencyCode:"INR",tenderCurrencyCode:"INR",reservationValidCount:0};
describe("late capture recovery liability",()=>{
 it("creates a liability only for a verified pending tender without a valid reservation",()=>expect(shouldCreateLateCaptureRecovery(base)).toBe(true));
 it("does not create a liability for provider snapshot conflicts",()=>expect(shouldCreateLateCaptureRecovery({...base,providerStatusConflict:true})).toBe(false));
 it("does not create a liability for an already confirmed tender",()=>expect(shouldCreateLateCaptureRecovery({...base,tenderStatus:"confirmed"})).toBe(false));
 it("records a late capture against a previously failed tender",()=>expect(shouldCreateLateCaptureRecovery({...base,tenderStatus:"failed"})).toBe(true));
 it("does not create a liability when reservation remains valid",()=>expect(shouldCreateLateCaptureRecovery({...base,reservationValidCount:1})).toBe(false));
 it("rejects amount and currency mismatches",()=>{
  expect(shouldCreateLateCaptureRecovery({...base,amountMinor:"1251"})).toBe(false);
  expect(shouldCreateLateCaptureRecovery({...base,currencyCode:"USD"})).toBe(false);
 });
 it("requires an authenticated callback",()=>expect(shouldCreateLateCaptureRecovery({...base,authenticatedCallback:false})).toBe(false));
});
