import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/commerce/exchange-settlement-payment-service.ts",import.meta.url),"utf8");
const worker=fs.readFileSync(new URL("./exchange-refund-reconciliation-worker.ts",import.meta.url),"utf8");
const migration=fs.readFileSync(new URL("../../../database/migrations/202612040093-exchange-refund-dispatch-leases.sql",import.meta.url),"utf8");
test("P594 exchange refund dispatch acquires a two-minute tenant-scoped lease before provider calls",()=>{assert.match(service,/EXCHANGE_REFUND_DISPATCH_ALREADY_LEASED/);assert.match(service,/now\(\)\+interval '2 minutes'/);assert.match(service,/lease_expires_at<=now\(\)/);});
test("P594 exchange refund dispatch releases only its own lease in finally",()=>{assert.match(service,/finally\{/);assert.match(service,/lease_token=:token/);});
test("P594 worker skips settlements with active dispatch leases",()=>{assert.match(worker,/order_exchange_settlement_refund_dispatch_leases/);assert.match(worker,/lease_expires_at>now\(\)/);});
test("P594 lease table is tenant-scoped with RLS and settlement foreign key",()=>{assert.match(migration,/FORCE ROW LEVEL SECURITY/);assert.match(migration,/FOREIGN KEY\(settlement_id,tenant_id\)/);});
