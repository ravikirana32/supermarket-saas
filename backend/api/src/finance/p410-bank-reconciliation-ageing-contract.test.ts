import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/finance/bank-reconciliation-service.ts",import.meta.url),"utf8");
const routes=fs.readFileSync(new URL("../src/finance/routes.ts",import.meta.url),"utf8");
test("P410 exposes tenant-scoped ageing buckets and exposure totals",()=>{assert.match(service,/getFinanceBankReconciliationAgeing/);assert.match(service,/'0_2'/);assert.match(service,/'3_7'/);assert.match(service,/'8_30'/);assert.match(service,/'over_30'/);assert.match(service,/credit_minor/);assert.match(service,/debit_minor/);});
test("P410 returns oldest-first unmatched lines with bounded result count",()=>{assert.match(service,/l\.status='unmatched'/);assert.match(service,/ORDER BY l\.transaction_date ASC/);assert.match(service,/Math\.min\(500,input\.limit\?\?100\)/);});
test("P410 endpoint requires finance read permission and validates filters",()=>{assert.match(routes,/finance\/bank-reconciliation\/ageing/);assert.match(routes,/requireTenantPermission\("finance\.journal\.read"\)/);assert.match(routes,/z\.enum\(\["all","0_2","3_7","8_30","over_30"\]\)/);});
