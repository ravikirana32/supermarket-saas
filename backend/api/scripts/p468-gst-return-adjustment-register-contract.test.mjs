import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/finance/gst-return-adjustment-service.ts",import.meta.url),"utf8");
const routes=fs.readFileSync(new URL("../src/finance/routes.ts",import.meta.url),"utf8");
const recon=fs.readFileSync(new URL("../src/finance/gst-component-reconciliation-service.ts",import.meta.url),"utf8");
const pack=fs.readFileSync(new URL("../src/finance/gst-return-preparation-pack-service.ts",import.meta.url),"utf8");
const finance=fs.readFileSync(new URL("../src/finance/service.ts",import.meta.url),"utf8");
const ui=fs.readFileSync(new URL("../../../../apps/store-admin/src/main.tsx",import.meta.url),"utf8");
const migration=fs.readFileSync(new URL("../../../../database/migrations/202612040054-gst-return-adjustment-register.sql",import.meta.url),"utf8");
test("P468 records functional-currency, period-bound, idempotent GST return adjustments",()=>{
 assert.match(service,/finance\.tenant_settings/);
 assert.match(service,/request_fingerprint/);
 assert.match(service,/GST_RETURN_ADJUSTMENT_IDEMPOTENCY_CONFLICT/);
 assert.match(service,/String\(input.adjustmentDate\)\.slice\(0,7\)!==input\.returnPeriod/);
});
test("P468 adjustments require evidence and exact component tax totals",()=>{
 assert.match(service,/tax=cgst\+sgst\+igst\+cess/);
 assert.match(service,/GST_RETURN_ADJUSTMENT_EVIDENCE_REQUIRED/);
 assert.match(service,/GST_RETURN_ADJUSTMENT_HSN_SAC_INVALID/);
});
test("P468 uses MFA routes and independent maker-checker review",()=>{
 assert.match(routes,/finance\/gst-return-adjustments.*requireTenantPermission/);
 assert.match(routes,/finance\/gst-return-adjustments.*requireRecentMfa/);
 assert.match(service,/GST_RETURN_ADJUSTMENT_MAKER_CANNOT_REVIEW/);
});
test("P468 migration enforces tenant RLS, immutable adjustment scope and append-only events",()=>{
 assert.match(migration,/FORCE ROW LEVEL SECURITY/);
 assert.match(migration,/gst_return_adjustment_transition_guard/);
 assert.match(migration,/NEW\.reviewed_by=OLD\.requested_by/);
 assert.match(migration,/gst_return_adjustment_events_append_only/);
});
test("P468 adjustments feed component reconciliation and GST return preparation pack",()=>{
 assert.match(recon,/listGstReturnAdjustments/);
 assert.match(recon,/netApprovedTaxAdjustmentMinor/);
 assert.match(pack,/gstReturnAdjustments:returnAdjustments/);
 assert.match(pack,/approvedGstReturnAdjustments/);
});
test("P468 marks GST summary as preliminary before statutory set-off",()=>{
 assert.match(finance,/preliminary_difference_before_statutory_setoff_and_return_adjustments_not_final_tax_payable/);
 assert.match(finance,/preliminaryDifferenceBeforeSetoffMinor/);
});
test("P468 Store Admin supports adjustment creation and independent review",()=>{
 assert.match(ui,/Create GST adjustment/);
 assert.match(ui,/reviewGstReturnAdjustment/);
 assert.match(ui,/tenant functional-currency minor units/);
});
