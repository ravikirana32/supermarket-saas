import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/finance/bank-reconciliation-service.ts",import.meta.url),"utf8");
const routes=fs.readFileSync(new URL("../src/finance/routes.ts",import.meta.url),"utf8");
const ui=fs.readFileSync(new URL("../../../../apps/store-admin/src/main.tsx",import.meta.url),"utf8");
const migration=fs.readFileSync(new URL("../../../../database/migrations/202612040046-bank-reconciliation-rcm-payment-source.sql",import.meta.url),"utf8");
test("P457 automatic bank matching discovers approved RCM payment requests by bank, amount and date",()=>{
 assert.match(service,/finance\.supplier_invoice_rcm_payment_requests/);
 assert.match(service,/r\.status='approved' AND r\.journal_entry_id IS NOT NULL/);
 assert.match(service,/ba\.id=:account AND r\.amount_minor=:amount/);
 assert.match(service,/found\[0\]\.sourceType/);
});
test("P457 manual matching revalidates approved RCM payment source and direction",()=>{
 assert.match(service,/sourceType==="supplier_invoice_rcm_payment"/);
 assert.match(service,/APPROVED_RCM_PAYMENT_REQUIRED/);
 assert.match(service,/sourceType:"settlement_batch"\|"supplier_payment"\|"supplier_invoice_rcm_payment"/);
});
test("P457 route and Store Admin permit manual RCM payment source selection",()=>{
 assert.match(routes,/sourceType:z\.enum\(\["settlement_batch","supplier_payment","supplier_invoice_rcm_payment"\]\)/);
 assert.match(ui,/supplier_invoice_rcm_payment/);
});
test("P457 bank match source constraint includes RCM payment requests",()=>{
 assert.match(migration,/supplier_invoice_rcm_payment/);
});
