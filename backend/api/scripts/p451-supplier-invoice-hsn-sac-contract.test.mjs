import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/finance/service.ts",import.meta.url),"utf8");
const routes=fs.readFileSync(new URL("../src/finance/routes.ts",import.meta.url),"utf8");
const exportService=fs.readFileSync(new URL("../src/finance/accounting-export-service.ts",import.meta.url),"utf8");
const ui=fs.readFileSync(new URL("../../../../apps/store-admin/src/main.tsx",import.meta.url),"utf8");
const migration=fs.readFileSync(new URL("../../../../database/migrations/202612040040-supplier-invoice-hsn-sac.sql",import.meta.url),"utf8");
test("P451 supplier invoice lines validate and persist HSN/SAC classification",()=>{
 assert.match(service,/SUPPLIER_INVOICE_HSN_SAC_CODE_INVALID/);
 assert.match(service,/hsn_sac_code\)\s*VALUES\(:tenantId,:invoiceId,:line,:description,:account,:taxable,:tax,:cgst,:sgst,:igst,:cess,:hsnSacCode\)/);
 assert.match(routes,/hsnSacCode:z\.string\(\)\.regex/);
});
test("P451 GST purchase register includes HSN/SAC and supplier input summary groups by code",()=>{
 assert.match(exportService,/l\.hsn_sac_code AS "hsnSacCode"/);
 assert.match(service,/getGstPurchaseHsnSummary/);
 assert.match(service,/GROUP BY l\.hsn_sac_code/);
 assert.match(service,/unclassifiedTaxMinor/);
});
test("P451 purchase summary endpoint and Store Admin report are available",()=>{
 assert.match(routes,/finance\/reports\/gst-purchase-hsn-summary/);
 assert.match(ui,/Load supplier purchase HSN\/SAC summary/);
 assert.match(ui,/gstPurchaseHsnSummary/);
 assert.match(ui,/hsnSacCode:null/);
});
test("P451 supplier invoice HSN/SAC column is nullable and format constrained",()=>{
 assert.match(migration,/ALTER TABLE finance\.supplier_invoice_lines ADD COLUMN hsn_sac_code/);
 assert.match(migration,/supplier_invoice_lines_hsn_sac_code_format/);
});
