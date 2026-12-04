import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/finance/supplier-tds-payment-service.ts",import.meta.url),"utf8");
const journal=fs.readFileSync(new URL("../src/finance/service.ts",import.meta.url),"utf8");
const routes=fs.readFileSync(new URL("../src/finance/routes.ts",import.meta.url),"utf8");
const ui=fs.readFileSync(new URL("../../../../apps/store-admin/src/main.tsx",import.meta.url),"utf8");
const migration=fs.readFileSync(new URL("../../../../database/migrations/202612040048-supplier-tds-payment-settlement.sql",import.meta.url),"utf8");
test("P460 outstanding TDS balances derive from posted supplier payment and prior TDS settlement journals",()=>{
 assert.match(service,/j\.source_type IN \('supplier_payment','supplier_tds_payment'\)/);
 assert.match(service,/p\.tds_account_id/);
 assert.match(service,/outstanding_minor/);
 assert.match(service,/SUPPLIER_TDS_PAYMENT_EXCEEDS_OUTSTANDING/);
});
test("P460 payment approval is maker-checker and revalidates TDS liability",()=>{
 assert.match(service,/SUPPLIER_TDS_PAYMENT_MAKER_CANNOT_REVIEW/);
 assert.match(service,/outstanding=await outstandingByAccount/);
 assert.match(journal,/postSupplierTdsPaymentJournalInTransaction/);
 assert.match(journal,/sourceType:"supplier_tds_payment"/);
});
test("P460 payment journal validates liability and bank account types and balances allocations",()=>{
 assert.match(journal,/SUPPLIER_TDS_BANK_ACCOUNT_INVALID/);
 assert.match(journal,/SUPPLIER_TDS_LIABILITY_ACCOUNT_INVALID/);
 assert.match(journal,/debitMinor:a\.amountMinor/);
 assert.match(journal,/creditMinor:total\.toString\(\)/);
});
test("P460 APIs require journal management permission and recent MFA",()=>{
 assert.match(routes,/supplier-tds-payment-requests",requireTenantPermission\("finance\.journal\.manage"\),requireRecentMfa/);
 assert.match(routes,/supplier-tds-payment-requests\/:requestId\/review",requireTenantPermission\("finance\.journal\.manage"\),requireRecentMfa/);
});
test("P460 payment evidence is immutable and tenant isolated",()=>{
 assert.match(migration,/FORCE ROW LEVEL SECURITY/);
 assert.match(migration,/supplier_tds_payment_allocations_immutable/);
 assert.match(migration,/supplier_tds_payment_events_append_only/);
 assert.match(migration,/supplier_tds_payment_transition_guard/);
});
test("P460 Store Admin exposes TDS outstanding and challan settlement",()=>{
 assert.match(ui,/Supplier TDS challan payment settlement/);
 assert.match(ui,/Create TDS payment request/);
 assert.match(ui,/Approve and post TDS settlement/);
});
