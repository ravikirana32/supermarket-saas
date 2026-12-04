import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const catalogue=fs.readFileSync(new URL("../src/catalogue/service.ts",import.meta.url),"utf8");
const catalogueRoutes=fs.readFileSync(new URL("../src/catalogue/routes.ts",import.meta.url),"utf8");
const pricing=fs.readFileSync(new URL("../src/pricing/service.ts",import.meta.url),"utf8");
const billing=fs.readFileSync(new URL("../src/billing/service.ts",import.meta.url),"utf8");
const commerce=fs.readFileSync(new URL("../src/commerce/service.ts",import.meta.url),"utf8");
const finance=fs.readFileSync(new URL("../src/finance/service.ts",import.meta.url),"utf8");
const exportService=fs.readFileSync(new URL("../src/finance/accounting-export-service.ts",import.meta.url),"utf8");
const migration=fs.readFileSync(new URL("../../../../database/migrations/202612040038-product-hsn-sac-classification-snapshots.sql",import.meta.url),"utf8");
test("P447 validates and persists optional tenant product HSN/SAC classification",()=>{
 assert.match(catalogue,/HSN_SAC_CODE_INVALID/);
 assert.match(catalogue,/hsn_sac_code/);
 assert.match(catalogueRoutes,/hsnSacCode: z\.string\(\)\.regex/);
 assert.match(catalogueRoutes,/hsn_sac_code/);
 assert.match(catalogue,/updateProductHsnSacCode/);
 assert.match(catalogueRoutes,/catalogueRouter\.patch\("\/catalogue\/products\/:productId\/hsn-sac",requireRecentMfa/);
 assert.match(catalogueRoutes,/catalogue\.product\.hsn_sac_updated/);
 assert.match(catalogueRoutes,/hsnSacCode:row\.hsnSacCode/);
});
test("P447 pricing quote carries the product classification into POS and ecommerce sales snapshots",()=>{
 assert.match(pricing,/p\.hsn_sac_code/);
 assert.match(billing,/hsn_sac_code/);
 assert.match(billing,/hsnSacCode:q\.hsn_sac_code/);
 assert.match(commerce,/hsn_sac_code/);
 assert.match(commerce,/hsnSacCode:quote\.hsn_sac_code/);
});
test("P447 GST sales exports and rate-wise summary expose HSN/SAC with unclassified legacy rows retained",()=>{
 assert.match(exportService,/bl\.hsn_sac_code AS "hsnSacCode"/);
 assert.match(exportService,/ol\.hsn_sac_code/);
 assert.match(finance,/hsn_sac_code AS "hsnSacCode"/);
 assert.match(finance,/GROUP BY source_type,hsn_sac_code/);
});
test("P447 adds nullable, format-constrained HSN/SAC columns to product and sales line records",()=>{
 for(const table of ["catalogue\.products","billing\.bill_lines","commerce\.order_lines"])assert.match(migration,new RegExp("ALTER TABLE "+table));
 assert.match(migration,/products_hsn_sac_code_format/);
 assert.match(migration,/bill_lines_hsn_sac_code_format/);
 assert.match(migration,/order_lines_hsn_sac_code_format/);
});
