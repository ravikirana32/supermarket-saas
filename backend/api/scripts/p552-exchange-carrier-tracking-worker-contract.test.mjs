import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const worker=fs.readFileSync(new URL("../scripts/exchange-carrier-tracking-reconciliation-worker.ts",import.meta.url),"utf8");
const pkg=JSON.parse(fs.readFileSync(new URL("../package.json",import.meta.url),"utf8"));
const migration=fs.readFileSync(new URL("../../../database/migrations/202612040092-exchange-carrier-tracking-poller.sql",import.meta.url),"utf8");
test("P552 worker polls only exchange replacement carrier shipments with tracking enabled",()=>{assert.match(worker,/exchange_fulfilment_id IS NOT NULL/);assert.match(worker,/tracking_poll_disabled_at IS NULL/);assert.match(worker,/refreshCarrierTracking/);});
test("P552 tracking polling uses bounded schedule and disables after twelve consecutive failures",()=>{assert.match(worker,/next_tracking_poll_at<=now\(\)/);assert.match(worker,/tracking_poll_failures\+1>=12/);assert.match(worker,/LEAST\(21600,300\*power/);});
test("P552 migration persists tracking schedule and due index",()=>{assert.match(migration,/next_tracking_poll_at/);assert.match(migration,/tracking_poll_failures/);assert.match(migration,/carrier_exchange_tracking_due_idx/);});
test("P552 package exposes exchange carrier tracking worker",()=>{assert.equal(pkg.scripts["commerce:exchange-carrier-tracking-worker"],"tsx scripts/exchange-carrier-tracking-reconciliation-worker.ts");});
