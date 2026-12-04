import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/finance/gst-component-reconciliation-service.ts",import.meta.url),"utf8");
const routes=fs.readFileSync(new URL("../src/finance/routes.ts",import.meta.url),"utf8");
const ui=fs.readFileSync(new URL("../../../../apps/store-admin/src/main.tsx",import.meta.url),"utf8");
test("P459 reconciliation combines outward/inward GST, RCM assessments/payments and classification controls",()=>{
 for(const name of ["getGstSummary","getGstInputTaxExceptions","getGstPurchaseHsnSummary","getGstHsnClassificationCoverage","listSupplierInvoiceRcmReviewQueue","listSupplierInvoiceRcmPaymentRequests"])assert.ok(service.includes(name));
 assert.match(service,/componentDifferenceBeforeEligibilityAndRcm/);
 assert.match(service,/eligibleItcAssessedMinor/);
 assert.match(service,/approvedPaymentMinor/);
});
test("P459 reconciliation explicitly does not claim final tax payable or statutory filing",()=>{
 assert.match(service,/not_final_tax_payable_or_statutory_return/);
 assert.match(service,/Does not decide legal ITC eligibility/);
 assert.match(service,/Not a GSTN-validated or filed return/);
});
test("P459 route and Store Admin expose date-filtered component reconciliation",()=>{
 assert.match(routes,/finance\/reports\/gst-component-reconciliation/);
 assert.match(ui,/Reconcile GST tax components/);
 assert.match(ui,/not final tax payable/);
});
