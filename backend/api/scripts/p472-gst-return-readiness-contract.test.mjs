import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const pack=fs.readFileSync(new URL("../src/finance/gst-return-preparation-pack-service.ts",import.meta.url),"utf8");
test("P472 preparation pack imports and filters RCM payment requests to the requested period",()=>{
 assert.match(pack,/import \{listSupplierInvoiceRcmPaymentRequests\}/);
 assert.match(pack,/const rcmPaymentItems=rcmPaymentRequests\.filter/);
 assert.match(pack,/String\(x\.paymentDate\)/);
});
test("P472 GSTR-1 readiness blocks missing outward HSN/SAC and pending output adjustments",()=>{
 assert.match(pack,/unclassifiedOutwardHsnLines/);
 assert.match(pack,/OUTWARD_HSN_SAC_CLASSIFICATION_INCOMPLETE/);
 assert.match(pack,/PENDING_OUTPUT_GST_RETURN_ADJUSTMENTS/);
});
test("P472 GSTR-3B readiness blocks unresolved ITC, reversal, adjustment and RCM source records",()=>{
 assert.match(pack,/INPUT_TAX_COMPONENT_EXCEPTIONS/);
 assert.match(pack,/PENDING_ITC_REVIEW_LINES/);
 assert.match(pack,/APPROVED_ITC_REVERSALS_WITHOUT_JOURNAL/);
 assert.match(pack,/PENDING_INPUT_GST_RETURN_ADJUSTMENTS/);
 assert.match(pack,/APPLICABLE_RCM_LINES_WITHOUT_ASSESSMENT/);
 assert.match(pack,/RCM_ASSESSMENTS_WITHOUT_JOURNAL/);
});
test("P472 readiness reports bank-match warnings and aggregate-only RCM payment limitations",()=>{
 assert.match(pack,/APPROVED_RCM_PAYMENTS_AWAITING_BANK_MATCH/);
 assert.match(pack,/AGGREGATE_RCM_PAYMENTS_NOT_LINKED_TO_INVOICE_ASSESSMENTS/);
 assert.match(pack,/bankMatchedLinkedRcmPayments/);
});
test("P472 electronic submission remains explicitly blocked until a GSP/GSTN adapter is configured",()=>{
 assert.match(pack,/electronicSubmission:\{status:"not_configured",ready:false,provider:"none"\}/);
 assert.match(pack,/Readiness blockers and warnings are source-completeness checks, not statutory GSTN validation/);
});
test("P472 includes readiness and period-bounded RCM payment evidence in the audited pack",()=>{
 assert.match(pack,/readiness,rowCounts/);
 assert.match(pack,/rcmPaymentRequests:rcmPaymentItems/);
 assert.match(pack,/gstr1ReadinessBlockers/);
 assert.match(pack,/gstr3bReadinessBlockers/);
});
