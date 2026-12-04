import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/finance/bank-reconciliation-service.ts",import.meta.url),"utf8");
const routes=fs.readFileSync(new URL("../src/finance/routes.ts",import.meta.url),"utf8");
const ui=fs.readFileSync(new URL("../../../../apps/store-admin/src/main.tsx",import.meta.url),"utf8");
const migration=fs.readFileSync(new URL("../../../../database/migrations/202612040049-bank-reconciliation-tds-payment-source.sql",import.meta.url),"utf8");
test("P461 automatic bank matching discovers approved TDS challan payments by account, amount and date",()=>{
 assert.match(service,/finance\.supplier_tds_payment_requests/);
 assert.match(service,/r\.status='approved' AND r\.journal_entry_id IS NOT NULL/);
 assert.match(service,/ba\.id=:account AND r\.amount_minor=:amount/);
 assert.match(service,/r.challan_reference,'supplier_tds_payment'/);
});
test("P461 manual matching revalidates approved TDS payment and posted journal",()=>{
 assert.match(service,/sourceType==="supplier_invoice_rcm_payment"/);
 assert.match(service,/APPROVED_TDS_PAYMENT_REQUIRED/);
 assert.match(service,/supplier_tds_payment"/);
});
test("P461 manual route and Store Admin support TDS payment source selection",()=>{
 assert.match(routes,/sourceType:z\.enum\(\["settlement_batch","supplier_payment","supplier_invoice_rcm_payment","supplier_tds_payment"\]\)/);
 assert.match(ui,/supplier_tds_payment/);
});
test("P461 bank match source check includes supplier TDS payment",()=>{
 assert.match(migration,/supplier_tds_payment/);
});
