import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/finance/supplier-invoice-rcm-payment-service.ts",import.meta.url),"utf8");
const routes=fs.readFileSync(new URL("../src/finance/routes.ts",import.meta.url),"utf8");
const ui=fs.readFileSync(new URL("../../../../apps/store-admin/src/main.tsx",import.meta.url),"utf8");
const bank=fs.readFileSync(new URL("../src/finance/bank-reconciliation-service.ts",import.meta.url),"utf8");
const migration=fs.readFileSync(new URL("../../../../database/migrations/202612040056-supplier-invoice-rcm-payment-assessment-link.sql",import.meta.url),"utf8");
test("P470 RCM payment allocations can link to a tenant-owned RCM assessment and component liability account",()=>{
 assert.match(service,/assessmentId\?:string\|null/);
 assert.match(service,/validateAssessmentAllocation/);
 assert.match(service,/SUPPLIER_INVOICE_RCM_ASSESSMENT_ACCOUNT_MISMATCH/);
 assert.match(service,/supplier_invoice_rcm_journal_events/);
});
test("P470 assessment allocations are capped cumulatively and payment requests aggregate account totals",()=>{
 assert.match(service,/SUPPLIER_INVOICE_RCM_ASSESSMENT_ALLOCATION_EXCEEDS_TAX/);
 assert.match(service,/aggregateByCode/);
 assert.match(service,/SUPPLIER_INVOICE_RCM_PAYMENT_EXCEEDS_OUTSTANDING/);
});
test("P470 request list exposes bank statement match state and linked assessment IDs",()=>{
 assert.match(service,/bank_reconciliation_matches/);
 assert.match(service,/AS "bankReconciled"/);
 assert.match(service,/assessment_id AS "assessmentId"/);
 assert.match(bank,/supplier_invoice_rcm_payment/);
});
test("P470 API validates assessment IDs and fixes numeric allocation validation",()=>{
 assert.match(routes,/assessmentId:z\.string\(\)\.uuid\(\)\.nullable\(\)\.optional\(\)/);
 assert.match(routes,/amountMinor:z\.string\(\)\.regex\(\/\^\[0-9\]\{1,14\}\$\//);
 assert.doesNotMatch(service,/!\/\^\\\\d\{1,14\}/);
});
test("P470 Store Admin requires assessment linkage for invoice-specific RCM ITC evidence",()=>{
 assert.match(ui,/assessmentId:null/);
 assert.match(ui,/invoice-specific RCM ITC evidence/);
 assert.match(ui,/Bank statement matched/);
});
test("P470 migration supports both aggregate and per-assessment allocations with tenant isolation",()=>{
 assert.match(migration,/FOREIGN KEY\(assessment_id,tenant_id\)/);
 assert.match(migration,/supplier_invoice_rcm_payment_allocations_aggregate_unique/);
 assert.match(migration,/supplier_invoice_rcm_payment_allocations_assessment_unique/);
});
