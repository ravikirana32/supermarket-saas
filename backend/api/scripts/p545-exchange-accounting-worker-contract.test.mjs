import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const worker=fs.readFileSync(new URL("../scripts/exchange-accounting-orchestration-worker.ts",import.meta.url),"utf8");
const pkg=JSON.parse(fs.readFileSync(new URL("../package.json",import.meta.url),"utf8"));
const service=fs.readFileSync(new URL("../src/finance/service.ts",import.meta.url),"utf8");
test("P545 worker requires a configured tenant service user and active tenant membership",()=>{assert.match(worker,/EXCHANGE_ACCOUNTING_WORKER_USER_ID/);assert.match(worker,/tenant\.tenant_memberships/);assert.match(worker,/m\.status='active'/);});
test("P545 worker runs bounded exchange accounting backlog with once and graceful shutdown modes",()=>{assert.match(worker,/processExchangeAccountingBacklog/);assert.match(worker,/EXCHANGE_ACCOUNTING_BATCH_SIZE/);assert.match(worker,/--once/);assert.match(worker,/SIGTERM/);});
test("P545 API package exposes the exchange accounting worker command",()=>{assert.equal(pkg.scripts["commerce:exchange-accounting-worker"],"tsx scripts/exchange-accounting-orchestration-worker.ts");});
test("P545 worker uses the tenant-scoped recoverable accounting backlog",()=>{assert.match(service,/processExchangeAccountingBacklog/);assert.match(service,/postExchangeAccountingBundle\(tenantId,userId,candidate\.id\)/);});
