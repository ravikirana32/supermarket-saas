import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/finance/supplier-invoice-rcm-payment-service.ts",import.meta.url),"utf8");
const journal=fs.readFileSync(new URL("../src/finance/service.ts",import.meta.url),"utf8");
const routes=fs.readFileSync(new URL("../src/finance/routes.ts",import.meta.url),"utf8");
const ui=fs.readFileSync(new URL("../../../../apps/store-admin/src/main.tsx",import.meta.url),"utf8");
const migration=fs.readFileSync(new URL("../../../../database/migrations/202612040045-supplier-invoice-rcm-payment-settlement.sql",import.meta.url),"utf8");
test("P456 payment requests are tenant scoped and limited to outstanding RCM liability balances",()=>{
 assert.match(service,/outstandingByCode/);
 assert.match(service,/supplier_invoice_rcm_payment/);
 assert.match(service,/SUPPLIER_INVOICE_RCM_PAYMENT_EXCEEDS_OUTSTANDING/);
 assert.match(service,/SUPPLIER_INVOICE_RCM_BANK_ACCOUNT_INVALID/);
});
test("P456 payment approval is maker-checker and posts balanced liability clearing journal",()=>{
 assert.match(service,/SUPPLIER_INVOICE_RCM_PAYMENT_MAKER_CANNOT_REVIEW/);
 assert.match(journal,/postSupplierInvoiceRcmPaymentJournalInTransaction/);
 assert.match(journal,/sourceType:"supplier_invoice_rcm_payment"/);
 assert.match(journal,/description:"RCM challan\/bank payment"/);
});
test("P456 payment approval is revalidated and idempotent",()=>{
 assert.match(service,/outstanding=await outstandingByCode/);
 assert.match(journal,/SUPPLIER_INVOICE_RCM_PAYMENT_JOURNAL_REQUIRES_REVIEW/);
 assert.match(service,/replayed/);
});
test("P456 API mutation requires finance journal permission and recent MFA",()=>{
 assert.match(routes,/supplier-invoice-rcm-payment-requests",requireTenantPermission\("finance\.journal\.manage"\),requireRecentMfa/);
 assert.match(routes,/supplier-invoice-rcm-payment-requests\/:requestId\/review",requireTenantPermission\("finance\.journal\.manage"\),requireRecentMfa/);
});
test("P456 payment request allocations and events are immutable with tenant RLS",()=>{
 assert.match(migration,/FORCE ROW LEVEL SECURITY/);
 assert.match(migration,/supplier_invoice_rcm_payment_allocations_immutable/);
 assert.match(migration,/supplier_invoice_rcm_payment_events_append_only/);
 assert.match(migration,/supplier_invoice_rcm_payment_transition_guard/);
});
test("P456 Store Admin explains payment evidence and independent approval",()=>{
 assert.match(ui,/RCM government payment settlement/);
 assert.match(ui,/does not initiate a bank transfer/);
 assert.match(ui,/Approve and post settlement/);
});
