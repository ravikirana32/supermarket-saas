import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/finance/service.ts",import.meta.url),"utf8");
const routes=fs.readFileSync(new URL("../src/finance/routes.ts",import.meta.url),"utf8");
const ui=fs.readFileSync(new URL("../../../../apps/store-admin/src/main.tsx",import.meta.url),"utf8");
test("P446 detects supplier invoice tax not reconciled to tax components",()=>{
 assert.match(service,/getGstInputTaxExceptions/);
 assert.match(service,/finance\.supplier_invoice_lines/);
 assert.match(service,/l\.tax_minor<>\(l\.cgst_minor\+l\.sgst_minor\+l\.igst_minor\+l\.cess_minor\)/);
 assert.match(service,/unclassifiedTaxMinor/);
});
test("P446 input tax exception query is tenant and date scoped and bounded",()=>{
 assert.match(service,/l\.tenant_id=:tenantId/);
 assert.match(service,/i\.invoice_date BETWEEN CAST\(:fromDate AS date\) AND CAST\(:toDate AS date\)/);
 assert.match(service,/LIMIT 5001/);
 assert.match(service,/GST_INPUT_TAX_EXCEPTION_LIMIT_EXCEEDED/);
});
test("P446 endpoint requires finance journal read permission",()=>{
 assert.match(routes,/financeRouter\.get\("\/finance\/reports\/gst-input-tax-exceptions",requireTenantPermission\("finance\.journal\.read"\)/);
 assert.match(routes,/getGstInputTaxExceptions\(req\.tenant!\.tenantId/);
});
test("P446 Store Admin labels source discrepancy review and avoids ITC eligibility claims",()=>{
 assert.match(ui,/Review input GST component exceptions/);
 assert.match(ui,/does not determine input tax credit eligibility/);
 assert.match(ui,/gstInputTaxExceptions/);
});
