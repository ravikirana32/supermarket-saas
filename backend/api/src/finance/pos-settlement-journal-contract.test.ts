import {describe,expect,it} from "vitest";
import {evaluatePosSettlementJournal} from "./pos-settlement-journal-contract.js";
const valid={currencyCode:"INR",functionalCurrencyCode:"INR",totalMinor:"11800",taxableMinor:"10000",taxMinor:"1800",
 confirmedTenderMinor:["5000","5800"],exchangeCreditMinor:"1000",taxComponentsMinor:["900","900","0","0"]};
describe("POS settlement journal contract",()=>{
 it("accepts exact tender, exchange-credit and tax-component reconciliation",()=>expect(evaluatePosSettlementJournal(valid)).toEqual({allowed:true}));
 it("rejects a tender total that does not cover the posted bill",()=>expect(evaluatePosSettlementJournal({...valid,confirmedTenderMinor:["5000"]})).toMatchObject({allowed:false,reason:"POS_TENDER_TOTAL_MISMATCH"}));
 it("rejects tax components that differ from the bill tax",()=>expect(evaluatePosSettlementJournal({...valid,taxComponentsMinor:["899","900","0","0"]})).toMatchObject({allowed:false,reason:"SOURCE_GST_COMPONENTS_DO_NOT_MATCH_TOTAL"}));
 it("rejects functional-currency mismatch",()=>expect(evaluatePosSettlementJournal({...valid,functionalCurrencyCode:"USD"})).toMatchObject({allowed:false,reason:"JOURNAL_CURRENCY_MUST_MATCH_FUNCTIONAL_CURRENCY"}));
 it("rejects malformed or negative minor-unit values",()=>expect(evaluatePosSettlementJournal({...valid,exchangeCreditMinor:"-1"})).toMatchObject({allowed:false,reason:"INVALID_POS_SETTLEMENT_MINOR_AMOUNT"}));
});
