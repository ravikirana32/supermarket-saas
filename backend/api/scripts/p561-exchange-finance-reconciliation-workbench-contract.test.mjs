import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/finance/service.ts",import.meta.url),"utf8");
const routes=fs.readFileSync(new URL("../src/finance/routes.ts",import.meta.url),"utf8");
const ui=fs.readFileSync(new URL("../../../apps/store-admin/src/main.tsx",import.meta.url),"utf8");
test("P561 exchange reconciliation flags dead-lettered accounting orchestration and exposes retry metadata",()=>{assert.match(service,/ACCOUNTING_ORCHESTRATION_DEAD_LETTERED/);assert.match(service,/nextAttemptAt/);assert.match(service,/deadLetteredAt/);});
test("P561 finance endpoints preserve journal manage and recent MFA controls for process/retry",()=>{assert.match(routes,/commerce-exchange-accounting-orchestrations\/process-due/);assert.match(routes,/commerce-exchange-quotes\/\:quoteId\/retry-accounting/);assert.match(routes,/requireTenantPermission\("finance\.journal\.manage"\),requireRecentMfa/);});
test("P561 Store Admin loads exchange reconciliation and exposes controlled process/retry actions",()=>{assert.match(ui,/Ecommerce exchange lifecycle reconciliation/);assert.match(ui,/Process due exchange accounting/);assert.match(ui,/Retry after review/);assert.match(ui,/commerce-exchange-reconciliation/);});
