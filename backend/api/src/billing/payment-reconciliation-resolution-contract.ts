export type ProviderResolutionEvidence={
 caseStatus:string;tenderStatus:string;billStatus:string;caseProviderCode:string;tenderProviderCode:string|null;
 caseProviderReference:string;caseProviderEventId:string;caseAmountMinor:string;caseCurrencyCode:string;
 tenderAmountMinor:string;tenderCurrencyCode:string;snapshotStatus:string|null;snapshotProviderCode:string|null;
 snapshotProviderReference:string|null;snapshotProviderEventId:string|null;
};
export function evaluateProviderCaptureResolution(e:ProviderResolutionEvidence):{allowed:true}|{allowed:false;reason:string}{
 if(e.caseStatus!=="open")return {allowed:false,reason:"CASE_NOT_OPEN"};
 if(e.tenderStatus==="confirmed"||e.tenderStatus==="refunded")return {allowed:false,reason:"TENDER_ALREADY_FINANCIALLY_CONFIRMED"};
 if(e.tenderProviderCode!==e.caseProviderCode)return {allowed:false,reason:"TENDER_PROVIDER_MISMATCH"};
 if(e.caseAmountMinor!==e.tenderAmountMinor||e.caseCurrencyCode.trim()!==e.tenderCurrencyCode.trim())return {allowed:false,reason:"TENDER_AMOUNT_OR_CURRENCY_MISMATCH"};
 if(e.snapshotStatus===null||e.snapshotProviderCode===null)return {allowed:false,reason:"PROVIDER_STATUS_EVIDENCE_MISSING"};
 if(e.snapshotProviderCode!==e.caseProviderCode)return {allowed:false,reason:"SNAPSHOT_PROVIDER_MISMATCH"};
 if(e.snapshotStatus!=="failed"&&e.snapshotStatus!=="not_found")return {allowed:false,reason:"PROVIDER_OUTCOME_NOT_TERMINAL_FAILURE"};
 if(e.snapshotProviderReference!==null&&e.snapshotProviderReference!==e.caseProviderReference)return {allowed:false,reason:"PROVIDER_REFERENCE_CONFLICT"};
 if(e.snapshotProviderEventId!==null&&e.snapshotProviderEventId!==e.caseProviderEventId)return {allowed:false,reason:"PROVIDER_EVENT_CONFLICT"};
 return {allowed:true};
}
export function evaluatePartialRecoveryClosure(e:{caseStatus:string;billStatus:string;pendingTenderCount:number;activeReservationCount:number}):{allowed:true}|{allowed:false;reason:string}{
 if(e.caseStatus!=="open")return {allowed:false,reason:"CASE_NOT_OPEN"};
 if(e.billStatus==="pending_payment")return {allowed:false,reason:"BILL_STILL_AWAITING_PAYMENT_OR_RESUME"};
 if(e.pendingTenderCount>0)return {allowed:false,reason:"PENDING_TENDERS_REMAIN"};
 if(e.activeReservationCount>0)return {allowed:false,reason:"ACTIVE_STOCK_RESERVATIONS_REMAIN"};
 return {allowed:true};
}
