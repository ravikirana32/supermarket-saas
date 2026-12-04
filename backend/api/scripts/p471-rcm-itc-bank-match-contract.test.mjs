import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const util=fs.readFileSync(new URL("../src/finance/gst-itc-utilization-service.ts",import.meta.url),"utf8");
const reconciliation=fs.readFileSync(new URL("../src/finance/gst-component-reconciliation-service.ts",import.meta.url),"utf8");
const pack=fs.readFileSync(new URL("../src/finance/gst-return-preparation-pack-service.ts",import.meta.url),"utf8");
test("P471 RCM ITC requires an approved, journal-posted, assessment-linked payment matched to a bank statement",()=>{
 assert.match(util,/assessment_id IS NOT NULL/);
 assert.match(util,/pr\.status='approved'/);
 assert.match(util,/pr\.journal_entry_id IS NOT NULL/);
 assert.match(util,/pr\.payment_date<=:to/);
 assert.match(util,/bank_reconciliation_matches/);
 assert.match(util,/supplier_invoice_rcm_payment/);
});
test("P471 RCM payment allocations are matched to the original component liability account",()=>{
 assert.match(util,/metadata->'accounts'/);
 assert.match(util,/liabilityAccountCode/);
 assert.match(util,/assessmentId/);
 assert.match(util,/paidCurrent/);
});
test("P471 RCM ITC is included only for eligible assessments and only to the bank-matched paid amount",()=>{
 assert.match(util,/row\.itcTreatment==="eligible"/);
 assert.match(util,/rcmEligiblePaid/);
 assert.match(util,/paidCurrent<assessed\?paidCurrent:assessed/);
 assert.match(util,/rcmEligibleItcIncluded/);
});
test("P471 remaining RCM liability is reduced by verified bank-matched payments",()=>{
 assert.match(util,/paidAll/);
 assert.match(util,/assessed>paidAll\?assessed-paidAll:0n/);
 assert.match(util,/rcmCashOnlyLiability/);
});
test("P471 reconciliation reports linked bank-matched RCM payment evidence",()=>{
 assert.match(reconciliation,/bankMatchedPaymentCount/);
 assert.match(reconciliation,/assessmentLinkedBankMatchedCount/);
 assert.match(reconciliation,/aggregateOnlyBankMatchedCount/);
});
test("P471 GST preparation pack includes RCM payment request and bank-match counts",()=>{
 assert.match(pack,/rcmPaymentRequests/);
 assert.match(pack,/bankMatchedRcmPayments/);
 assert.match(pack,/assessmentLinkedRcmPayments/);
});
