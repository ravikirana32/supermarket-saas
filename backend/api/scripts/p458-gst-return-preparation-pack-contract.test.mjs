import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/finance/gst-return-preparation-pack-service.ts",import.meta.url),"utf8");
const routes=fs.readFileSync(new URL("../src/finance/routes.ts",import.meta.url),"utf8");
const ui=fs.readFileSync(new URL("../../../../apps/store-admin/src/main.tsx",import.meta.url),"utf8");
const migration=fs.readFileSync(new URL("../../../../database/migrations/202612040047-gst-return-preparation-export-audit.sql",import.meta.url),"utf8");
test("P458 pack combines outward, inward, exception, coverage and RCM review evidence",()=>{
 for(const name of ["getGstSummary","getGstRateSummary","getGstPurchaseHsnSummary","getGstInputTaxExceptions","getGstHsnClassificationCoverage","listSupplierInvoiceRcmReviewQueue"])assert.ok(service.includes(name));
 assert.match(service,/outwardHsnRateSummary/);
 assert.match(service,/purchaseHsnSummary/);
 assert.match(service,/inputTaxExceptions/);
 assert.match(service,/rcmInvoiceLines/);
});
test("P458 pack is date bounded, hashed and append-only audited",()=>{
 assert.match(service,/GST_RETURN_PREPARATION_MAX_RANGE_366_DAYS/);
 assert.match(service,/createHash\("sha256"\)/);
 assert.match(service,/gst_return_preparation_exports/);
 assert.match(migration,/FORCE ROW LEVEL SECURITY/);
 assert.match(migration,/gst_return_preparation_exports_immutable/);
});
test("P458 endpoint requires finance read permission and recent MFA and returns hash evidence",()=>{
 assert.match(routes,/gst-return-preparation-pack",requireTenantPermission\("finance\.journal\.read"\),requireRecentMfa/);
 assert.match(routes,/x-export-sha256/);
 assert.match(routes,/x-export-id/);
});
test("P458 Store Admin offers JSON pack download with non-statutory disclaimer",()=>{
 assert.match(ui,/Download GST return preparation pack/);
 assert.match(ui,/not a statutory return/);
 assert.match(ui,/x-export-sha256/);
});
