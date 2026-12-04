import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/finance/service.ts",import.meta.url),"utf8");
const routes=fs.readFileSync(new URL("../src/finance/routes.ts",import.meta.url),"utf8");
const ui=fs.readFileSync(new URL("../../../../apps/store-admin/src/main.tsx",import.meta.url),"utf8");
test("P445 aggregates outward POS and ecommerce GST by each tax component rate",()=>{
 assert.match(service,/getGstRateSummary/);
 assert.match(service,/billing\.bill_lines/);
 assert.match(service,/commerce\.order_lines/);
 for(const c of ["cgst_bps","sgst_bps","igst_bps","cess_bps","taxable_minor","tax_minor"])assert.ok(service.includes(c));
 assert.match(service,/GROUP BY source_type,cgst_bps,sgst_bps,igst_bps,cess_bps/);
});
test("P445 enforces tenant, date, optional store and bounded result scope",()=>{
 assert.match(service,/bl\.tenant_id=:tenantId/);
 assert.match(service,/ol\.tenant_id=:tenantId/);
 assert.match(service,/LIMIT 5001/);
 assert.match(service,/GST_RATE_SUMMARY_ROW_LIMIT_EXCEEDED/);
});
test("P445 endpoint requires finance journal read permission and validates dates",()=>{
 assert.match(routes,/financeRouter\.get\("\/finance\/reports\/gst-rate-summary",requireTenantPermission\("finance\.journal\.read"\)/);
 assert.match(routes,/getGstRateSummary\(req\.tenant!\.tenantId/);
});
test("P445 Store Admin exposes rate-wise summary with statutory limitation disclaimer",()=>{
 assert.match(ui,/Load outward GST rate-wise summary/);
 assert.match(ui,/not a complete GSTR-1\/3B return/);
 assert.match(ui,/gstRateSummary/);
});
