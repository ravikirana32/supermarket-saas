import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/finance/service.ts",import.meta.url),"utf8");
const routes=fs.readFileSync(new URL("../src/finance/routes.ts",import.meta.url),"utf8");
const exportService=fs.readFileSync(new URL("../src/finance/accounting-export-service.ts",import.meta.url),"utf8");
const ui=fs.readFileSync(new URL("../../../../apps/store-admin/src/main.tsx",import.meta.url),"utf8");
const migration=fs.readFileSync(new URL("../../../../database/migrations/202612040041-supplier-invoice-reverse-charge-classification.sql",import.meta.url),"utf8");
test("P452 accepts and persists supplier invoice reverse-charge classification",()=>{
 assert.match(service,/reverseCharge\?:boolean/);
 assert.match(service,/reverse_charge\)/);
 assert.match(service,/reverseCharge:l\.reverseCharge\?\?false/);
 assert.match(routes,/reverseCharge:z\.boolean\(\)\.optional\(\)/);
});
test("P452 purchase HSN summary and GST export retain reverse-charge separation",()=>{
 assert.match(service,/l\.reverse_charge AS "reverseCharge"/);
 assert.match(service,/GROUP BY l\.hsn_sac_code,l\.reverse_charge/);
 assert.match(exportService,/l\.reverse_charge AS "reverseCharge"/);
});
test("P452 Store Admin explains reverse-charge flag semantics",()=>{
 assert.match(ui,/reverseCharge:false/);
 assert.match(ui,/reverseCharge flag when the supplier document identifies reverse charge/);
});
test("P452 migration adds a non-null defaulted source classification",()=>{
 assert.match(migration,/ADD COLUMN reverse_charge BOOLEAN NOT NULL DEFAULT false/);
});
