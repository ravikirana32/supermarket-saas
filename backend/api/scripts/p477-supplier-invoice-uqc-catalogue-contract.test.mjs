import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/finance/service.ts",import.meta.url),"utf8");
const catalogue=fs.readFileSync(new URL("../src/finance/gst-hsn-sac-catalogue-service.ts",import.meta.url),"utf8");
const routes=fs.readFileSync(new URL("../src/finance/routes.ts",import.meta.url),"utf8");
const pack=fs.readFileSync(new URL("../src/finance/gst-return-preparation-pack-service.ts",import.meta.url),"utf8");
const migration=fs.readFileSync(new URL("../../../database/migrations/202612040060-supplier-invoice-uqc-classification.sql",import.meta.url),"utf8");
const ui=fs.readFileSync(new URL("../../../apps/store-admin/src/main.tsx",import.meta.url),"utf8");
test("P477 supplier invoice API and service persist a validated optional UQC snapshot",()=>{
 assert.match(routes,/uqcCode:z\.string\(\)\.trim\(\)\.regex/);
 assert.match(service,/SUPPLIER_INVOICE_UQC_CODE_INVALID/);
 assert.match(service,/uqc_code,reverse_charge/);
 assert.match(service,/uqcCode:l\.uqcCode/);
 assert.match(migration,/ADD COLUMN uqc_code/);
});
test("P477 supplier purchase HSN/SAC/UQC catalogue validation is tenant- and invoice-date-scoped",()=>{
 assert.match(catalogue,/finance\.supplier_invoice_lines/);
 assert.match(catalogue,/i\.invoice_date BETWEEN/);
 assert.match(catalogue,/c\.tenant_id=:tenantId/);
 assert.match(catalogue,/c\.effective_from<=i\.invoice_date/);
 assert.match(catalogue,/uqcMismatchCount/);
});
test("P477 purchase summary and audited GST pack include supplier UQC classification",()=>{
 assert.match(service,/l\.uqc_code AS "uqcCode"/);
 assert.match(pack,/getGstPurchaseHsnSacCatalogueValidation/);
 assert.match(pack,/purchaseHsnSacCatalogueValidation/);
 assert.match(pack,/SUPPLIER_PURCHASE_HSN_SAC_UQC_CATALOGUE_REVIEW_REQUIRED/);
});
test("P477 Store Admin exposes supplier UQC entry and catalogue validation",()=>{
 assert.match(ui,/uqcCode:null/);
 assert.match(ui,/Validate supplier purchase HSN\/SAC and UQC/);
 assert.match(ui,/gstPurchaseHsnSacValidation/);
});
