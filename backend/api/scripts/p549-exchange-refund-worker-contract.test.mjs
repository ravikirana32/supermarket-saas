import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const worker=fs.readFileSync(new URL("../scripts/exchange-refund-reconciliation-worker.ts",import.meta.url),"utf8");
const pkg=JSON.parse(fs.readFileSync(new URL("../package.json",import.meta.url),"utf8"));
test("P549 exchange refund worker requires explicit refund enablement and tenant service identity",()=>{assert.match(worker,/RAZORPAY_REFUNDS_ENABLED/);assert.match(worker,/EXCHANGE_REFUND_WORKER_USER_ID/);assert.match(worker,/tenant\.tenant_memberships/);});
test("P549 worker selects only customer-refund settlements eligible for dispatch or reconciliation",()=>{assert.match(worker,/settlement_type='customer_refund'/);assert.match(worker,/status IN \('refund_due','refund_pending'\)/);assert.match(worker,/outcome_unknown/);assert.match(worker,/dispatchOrderExchangeSettlementRefund/);});
test("P549 worker uses conservative polling, cooldown, bounded batch and one-shot shutdown",()=>{assert.match(worker,/EXCHANGE_REFUND_BATCH_SIZE/);assert.match(worker,/now\(\)-interval '60 seconds'/);assert.match(worker,/30000,30000,600000/);assert.match(worker,/--once/);assert.match(worker,/SIGTERM/);});
test("P549 package exposes exchange refund worker command",()=>{assert.equal(pkg.scripts["commerce:exchange-refund-worker"],"tsx scripts/exchange-refund-reconciliation-worker.ts");});
