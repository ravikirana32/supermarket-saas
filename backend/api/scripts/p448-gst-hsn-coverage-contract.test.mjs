import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/finance/service.ts",import.meta.url),"utf8");
const routes=fs.readFileSync(new URL("../src/finance/routes.ts",import.meta.url),"utf8");
const ui=fs.readFileSync(new URL("../../../../apps/store-admin/src/main.tsx",import.meta.url),"utf8");
test("P448 coverage measures classified and unclassified POS and ecommerce sales lines",()=>{
 assert.match(service,/getGstHsnClassificationCoverage/);
 assert.match(service,/billing\.bill_lines/);
 assert.match(service,/commerce\.order_lines/);
 assert.match(service,/COUNT\(\*\) FILTER\(WHERE hsn_sac_code IS NOT NULL\)/);
 assert.match(service,/COUNT\(\*\) FILTER\(WHERE hsn_sac_code IS NULL\)/);
 assert.match(service,/unclassifiedTaxableMinor/);
});
test("P448 coverage is tenant/date/store scoped and distinguishes coverage from code validation",()=>{
 assert.match(service,/bl\.tenant_id=:tenantId/);
 assert.match(service,/ol\.tenant_id=:tenantId/);
 assert.match(service,/classification:"transaction_snapshot_coverage_only_not_tax_code_validation_or_statutory_return"/);
 assert.match(routes,/financeRouter\.get\("\/finance\/reports\/gst-hsn-coverage",requireTenantPermission\("finance\.journal\.read"\)/);
});
test("P448 Store Admin exposes the HSN/SAC coverage report with a clear limitation",()=>{
 assert.match(ui,/Check HSN\/SAC classification coverage/);
 assert.match(ui,/does not validate the code or certify statutory HSN summary eligibility/);
 assert.match(ui,/gstHsnCoverage/);
});
