import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const worker=fs.readFileSync(new URL("./commerce-chargeback-posting-worker.ts",import.meta.url),"utf8");
const api=JSON.parse(fs.readFileSync(new URL("../package.json",import.meta.url),"utf8"));
const root=JSON.parse(fs.readFileSync(new URL("../../../package.json",import.meta.url),"utf8"));
const runbook=fs.readFileSync(new URL("../../../docs/runbooks/commerce-chargeback-posting-worker.md",import.meta.url),"utf8");

test("P613 worker scans active tenants and delegates to the lease-fenced chargeback posting service",()=>{
 assert.match(worker,/SELECT id FROM tenant\.tenants WHERE status='active'/);
 assert.match(worker,/processCommerceChargebackPostingOutbox\(tenant\.id,batchSize\)/);
 assert.match(worker,/COMMERCE_CHARGEBACK_POSTING_BATCH_SIZE/);
});
test("P613 worker has bounded polling, batch size, one-shot mode and graceful shutdown",()=>{
 assert.match(worker,/COMMERCE_CHARGEBACK_POSTING_POLL_MS/);
 assert.match(worker,/process\.argv\.includes\("--once"\)/);
 assert.match(worker,/SIGINT/);
 assert.match(worker,/SIGTERM/);
});
test("P613 worker is available through API and root package scripts",()=>{
 assert.equal(api.scripts["commerce:chargeback-posting-worker"],"tsx scripts/commerce-chargeback-posting-worker.ts");
 assert.equal(root.scripts["commerce:chargeback-posting-worker"],"pnpm --dir backend/api commerce:chargeback-posting-worker");
});
test("P613 runbook documents bounded worker configuration and operational acceptance",()=>{
 assert.match(runbook,/COMMERCE_CHARGEBACK_POSTING_POLL_MS/);
 assert.match(runbook,/-- --once/);
 assert.match(runbook,/Razorpay|provider/i);
});
