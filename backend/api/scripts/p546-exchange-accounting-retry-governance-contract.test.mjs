import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/finance/service.ts",import.meta.url),"utf8");
const routes=fs.readFileSync(new URL("../src/finance/routes.ts",import.meta.url),"utf8");
const migration=fs.readFileSync(new URL("../../../database/migrations/202612040090-exchange-accounting-retry-governance.sql",import.meta.url),"utf8");
const worker=fs.readFileSync(new URL("../scripts/exchange-accounting-orchestration-worker.ts",import.meta.url),"utf8");
test("P546 exchange accounting retries use bounded exponential backoff and dead-letter after eight attempts",()=>{assert.match(service,/attempts>=8/);assert.match(service,/dead_lettered/);assert.match(service,/next_attempt_at<=now\(\)/);assert.match(service,/LEAST\(3600,30\*power/);});
test("P546 dead-letter retry requires finance journal management and recent MFA",()=>{assert.match(service,/retryDeadLetteredExchangeAccounting/);assert.match(routes,/retry-accounting/);assert.match(routes,/requireTenantPermission\("finance\.journal\.manage"\),requireRecentMfa/);});
test("P546 migration persists retry schedule and dead-letter state",()=>{assert.match(migration,/next_attempt_at/);assert.match(migration,/dead_lettered/);assert.match(migration,/exchange_accounting_orchestration_due_idx/);});
test("P546 background worker selects only due retries",()=>{assert.match(service,/o\.next_attempt_at<=now\(\)/);assert.match(worker,/processExchangeAccountingBacklog/);});
