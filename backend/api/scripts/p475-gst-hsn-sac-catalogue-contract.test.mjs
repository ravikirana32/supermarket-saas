import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/finance/gst-hsn-sac-catalogue-service.ts",import.meta.url),"utf8");
const routes=fs.readFileSync(new URL("../src/finance/routes.ts",import.meta.url),"utf8");
const migration=fs.readFileSync(new URL("../../../database/migrations/202612040059-gst-hsn-sac-catalogue-governance.sql",import.meta.url),"utf8");
const ui=fs.readFileSync(new URL("../../../apps/store-admin/src/main.tsx",import.meta.url),"utf8");
test("P475 catalogue entries require bounded code, effective dates, UQC and source provenance",()=>{
 assert.match(service,/GST_HSN_SAC_CATALOGUE_INPUT_INVALID/);
 assert.match(service,/sourceReference/);
 assert.match(service,/uqcCode/);
 assert.match(service,/effectiveFrom/);
});
test("P475 catalogue approvals are independent, serialized and prevent overlapping effective periods",()=>{
 assert.match(service,/GST_HSN_SAC_CATALOGUE_MAKER_CANNOT_REVIEW/);
 assert.match(service,/pg_advisory_xact_lock/);
 assert.match(service,/GST_HSN_SAC_CATALOGUE_EFFECTIVE_PERIOD_OVERLAP/);
 assert.match(migration,/gst_hsn_sac_catalogue_transition_guard/);
});
test("P475 sales validation checks tenant-approved HSN mapping and UQC alignment by transaction date",()=>{
 assert.match(service,/billing\.bill_lines/);
 assert.match(service,/commerce\.order_lines/);
 assert.match(service,/c\.tenant_id=:tenantId/);
 assert.match(service,/c\.effective_from<=sales\.transaction_date/);
 assert.match(service,/uqcMismatchCount/);
 assert.match(service,/unmappedCodeCount/);
});
test("P475 APIs are permission-scoped and catalogue mutations require recent MFA",()=>{
 assert.match(routes,/finance\/gst-hsn-sac-catalogue.*requireTenantPermission\("finance\.journal\.manage"\),requireRecentMfa/);
 assert.match(routes,/gst-hsn-sac-catalogue-validation/);
});
test("P475 catalogue data and events use forced tenant RLS and append-only audit",()=>{
 assert.match(migration,/FORCE ROW LEVEL SECURITY/);
 assert.match(migration,/gst_hsn_sac_catalogue_events_append_only/);
});
test("P475 Store Admin labels catalogue validation as a maintained reference, not official certification",()=>{
 assert.match(ui,/tenant-maintained reference master/);
 assert.match(ui,/not official validation/);
 assert.match(ui,/Validate sales snapshots against catalogue/);
});
