import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const worker=fs.readFileSync(new URL("../scripts/exchange-payment-reconciliation-worker.ts",import.meta.url),"utf8");
const pkg=JSON.parse(fs.readFileSync(new URL("../package.json",import.meta.url),"utf8"));
test("P550 payment reconciliation worker requires tenant service-user membership",()=>{assert.match(worker,/EXCHANGE_PAYMENT_RECONCILIATION_WORKER_USER_ID/);assert.match(worker,/tenant\.tenant_memberships/);assert.match(worker,/m\.status='active'/);});
test("P550 worker selects due customer-payment settlements with latest uncertain attempts",()=>{assert.match(worker,/settlement_type='customer_due'/);assert.match(worker,/status IN \('payment_pending','payment_due'\)/);assert.match(worker,/a\.status IN \('unknown','requesting','ready'\)/);assert.match(worker,/reconcileOrderExchangeSettlementPayment/);});
test("P550 worker has bounded polling, cooldown, one-shot and graceful shutdown",()=>{assert.match(worker,/now\(\)-interval '60 seconds'/);assert.match(worker,/--once/);assert.match(worker,/SIGTERM/);});
test("P550 package exposes exchange payment reconciliation worker command",()=>{assert.equal(pkg.scripts["commerce:exchange-payment-reconciliation-worker"],"tsx scripts/exchange-payment-reconciliation-worker.ts");});
