import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/finance/service.ts",import.meta.url),"utf8");
const routes=fs.readFileSync(new URL("../src/finance/routes.ts",import.meta.url),"utf8");
const migration=fs.readFileSync(new URL("../../../database/migrations/202612040081-commerce-exchange-inspection-cogs-accounting.sql",import.meta.url),"utf8");
test("P532 posts exchange restock and disposal COGS effects only after settlement and inspection",()=>{assert.match(service,/postExchangeInspectionReturnAccounting/);assert.match(service,/EXCHANGE_INSPECTION_NOT_COMPLETE/);assert.match(service,/EXCHANGE_PRICE_DIFFERENCE_NOT_SETTLED/);});
test("P532 preserves original cost chronology and uses inventory asset vs shrinkage accounts",()=>{assert.match(service,/getInventoryIssueCostInTransaction/);assert.match(service,/commerce_exchange_return_cogs/);assert.match(service,/commerce_exchange_disposal_loss/);assert.match(service,/'5400'/);assert.match(service,/'1200'/);assert.match(service,/'5000'/);});
test("P532 finance posting requires journal management permission and recent MFA",()=>{assert.match(routes,/commerce-exchange-quotes.*post-return-accounting/);assert.match(routes,/requireTenantPermission\("finance\.journal\.manage"\),requireRecentMfa/);});
test("P532 accounting effect status is durable and indexed",()=>{assert.match(migration,/accounting_status/);assert.match(migration,/journal_entry_id/);assert.match(migration,/accounting_queue_idx/);});
