import assert from 'node:assert/strict';
import {evaluatePosSettlementJournal} from '../src/finance/pos-settlement-journal-contract.ts';
const base={currencyCode:'INR',functionalCurrencyCode:'INR',totalMinor:'11800',taxableMinor:'10000',taxMinor:'1800',
 confirmedTenderMinor:['5000','5800'],exchangeCreditMinor:'1000',taxComponentsMinor:['900','900','0','0']};
const checks=[];const check=(name,fn)=>{fn();checks.push(name);};
check('balanced mixed tender plus exchange credit',()=>assert.deepEqual(evaluatePosSettlementJournal(base),{allowed:true}));
check('underfunded bill rejected',()=>assert.equal(evaluatePosSettlementJournal({...base,confirmedTenderMinor:['5000']}).reason,'POS_TENDER_TOTAL_MISMATCH'));
check('overfunded bill rejected',()=>assert.equal(evaluatePosSettlementJournal({...base,confirmedTenderMinor:['12000']}).reason,'POS_TENDER_TOTAL_MISMATCH'));
check('GST component mismatch rejected',()=>assert.equal(evaluatePosSettlementJournal({...base,taxComponentsMinor:['899','900','0','0']}).reason,'SOURCE_GST_COMPONENTS_DO_NOT_MATCH_TOTAL'));
check('currency mismatch rejected',()=>assert.equal(evaluatePosSettlementJournal({...base,functionalCurrencyCode:'USD'}).reason,'JOURNAL_CURRENCY_MUST_MATCH_FUNCTIONAL_CURRENCY'));
check('negative minor amount rejected',()=>assert.equal(evaluatePosSettlementJournal({...base,exchangeCreditMinor:'-1'}).reason,'INVALID_POS_SETTLEMENT_MINOR_AMOUNT'));
check('taxable plus tax mismatch rejected',()=>assert.equal(evaluatePosSettlementJournal({...base,taxableMinor:'9999'}).reason,'POS_BILL_TOTAL_COMPONENT_MISMATCH'));
check('zero amount rejected',()=>assert.equal(evaluatePosSettlementJournal({...base,totalMinor:'0',taxableMinor:'0',taxMinor:'0',confirmedTenderMinor:['0'],exchangeCreditMinor:'0'}).reason,'POS_BILL_TOTAL_COMPONENT_MISMATCH'));
console.log(`P94 POS settlement journal contract: ${checks.length}/${checks.length} PASS`);
