import {describe,expect,it} from "vitest";
import {evaluatePartialRecoveryClosure,evaluateProviderCaptureResolution} from "./payment-reconciliation-resolution-contract.js";
const base={caseStatus:"open",tenderStatus:"failed",billStatus:"cancelled",caseProviderCode:"acme",tenderProviderCode:"acme",
 caseProviderReference:"pay_1",caseProviderEventId:"evt_1",caseAmountMinor:"1250",caseCurrencyCode:"INR",tenderAmountMinor:"1250",tenderCurrencyCode:"INR",
 snapshotStatus:"failed",snapshotProviderCode:"acme",snapshotProviderReference:"pay_1",snapshotProviderEventId:"evt_1"};
describe("provider capture operator resolution guardrails",()=>{
 it("allows only terminal, identity-matched failure evidence",()=>expect(evaluateProviderCaptureResolution(base)).toEqual({allowed:true}));
 it.each([
  [{snapshotStatus:"processing"},"PROVIDER_OUTCOME_NOT_TERMINAL_FAILURE"],
  [{snapshotStatus:"confirmed"},"PROVIDER_OUTCOME_NOT_TERMINAL_FAILURE"],
  [{snapshotStatus:"unknown"},"PROVIDER_OUTCOME_NOT_TERMINAL_FAILURE"],
  [{snapshotProviderReference:"other"},"PROVIDER_REFERENCE_CONFLICT"],
  [{snapshotProviderEventId:"other"},"PROVIDER_EVENT_CONFLICT"],
  [{caseAmountMinor:"1200"},"TENDER_AMOUNT_OR_CURRENCY_MISMATCH"],
  [{tenderStatus:"confirmed"},"TENDER_ALREADY_FINANCIALLY_CONFIRMED"],
  [{snapshotStatus:null},"PROVIDER_STATUS_EVIDENCE_MISSING"]
 ] as const)("blocks unsafe evidence %j",(patch,reason)=>expect(evaluateProviderCaptureResolution({...base,...patch})).toEqual({allowed:false,reason}));
});
describe("partial payment recovery closure guardrails",()=>{
 it("allows closure only after bill leaves pending state and holds/tenders are terminal",()=>expect(evaluatePartialRecoveryClosure({caseStatus:"open",billStatus:"cancelled",pendingTenderCount:0,activeReservationCount:0})).toEqual({allowed:true}));
 it.each([
  [{billStatus:"pending_payment"},"BILL_STILL_AWAITING_PAYMENT_OR_RESUME"],
  [{pendingTenderCount:1},"PENDING_TENDERS_REMAIN"],
  [{activeReservationCount:1},"ACTIVE_STOCK_RESERVATIONS_REMAIN"],
  [{caseStatus:"resolved"},"CASE_NOT_OPEN"]
 ] as const)("blocks unresolved recovery %j",(patch,reason)=>expect(evaluatePartialRecoveryClosure({caseStatus:"open",billStatus:"cancelled",pendingTenderCount:0,activeReservationCount:0,...patch})).toEqual({allowed:false,reason}));
});
