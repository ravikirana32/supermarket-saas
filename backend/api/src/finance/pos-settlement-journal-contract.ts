export type PosSettlementJournalInput={
 currencyCode:string;functionalCurrencyCode:string;totalMinor:string;taxableMinor:string;taxMinor:string;
 confirmedTenderMinor:string[];exchangeCreditMinor:string;taxComponentsMinor:string[];
};
const amount=(value:string)=>/^(0|[1-9][0-9]{0,17})$/.test(value);
/** Pure financial guard: every rupee of a posted POS bill must have a matching
 * confirmed tender/exchange credit, and tax components must equal bill tax. */
export function evaluatePosSettlementJournal(input:PosSettlementJournalInput):{allowed:true}|{allowed:false;reason:string}{
 if(input.currencyCode.trim()!==input.functionalCurrencyCode.trim())return {allowed:false,reason:"JOURNAL_CURRENCY_MUST_MATCH_FUNCTIONAL_CURRENCY"};
 const values=[input.totalMinor,input.taxableMinor,input.taxMinor,input.exchangeCreditMinor,...input.confirmedTenderMinor,...input.taxComponentsMinor];
 if(values.some(value=>!amount(value)))return {allowed:false,reason:"INVALID_POS_SETTLEMENT_MINOR_AMOUNT"};
 const total=BigInt(input.totalMinor),taxable=BigInt(input.taxableMinor),tax=BigInt(input.taxMinor);
 if(total<=0n||taxable+tax!==total)return {allowed:false,reason:"POS_BILL_TOTAL_COMPONENT_MISMATCH"};
 const debit=input.confirmedTenderMinor.reduce((sum,value)=>sum+BigInt(value),BigInt(input.exchangeCreditMinor));
 if(debit!==total)return {allowed:false,reason:"POS_TENDER_TOTAL_MISMATCH"};
 const taxTotal=input.taxComponentsMinor.reduce((sum,value)=>sum+BigInt(value),0n);
 if(taxTotal!==tax)return {allowed:false,reason:"SOURCE_GST_COMPONENTS_DO_NOT_MATCH_TOTAL"};
 return {allowed:true};
}
