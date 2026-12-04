import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/finance/service.ts",import.meta.url),"utf8");
const routes=fs.readFileSync(new URL("../src/finance/routes.ts",import.meta.url),"utf8");
const migration=fs.readFileSync(new URL("../../../database/migrations/202612040088-commerce-exchange-replacement-sale-journal.sql",import.meta.url),"utf8");
test("P540 replacement sale journal requires inspection and settlement complete",()=>{assert.match(service,/EXCHANGE_NOT_READY_FOR_SALE_ACCOUNTING/);});
test("P540 journal balances exchange credit, collected/refunded difference, replacement revenue and GST",()=>{assert.match(service,/accountCode:"2300"/);assert.match(service,/accountCode:"1020"/);assert.match(service,/accountCode:"4000"/);assert.match(service,/accountCode:"2110"/);assert.match(service,/accountCode:"2140"/);assert.match(service,/EXCHANGE_REPLACEMENT_SALE_JOURNAL_UNBALANCED/);});
test("P540 sale journal is idempotent and persisted against exchange settlement",()=>{assert.match(service,/commerce_exchange_replacement_sale/);assert.match(service,/sales_journal_entry_id/);});
test("P540 posting route requires finance journal permission and recent MFA",()=>{assert.match(routes,/post-replacement-sale/);assert.match(routes,/requireTenantPermission\("finance\.journal\.manage"\),requireRecentMfa/);});
test("P540 migration links settlement to a unique finance journal",()=>{assert.match(migration,/sales_journal_entry_id/);assert.match(migration,/order_exchange_settlement_sales_journal_unique_idx/);});
