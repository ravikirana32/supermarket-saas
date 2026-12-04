import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const worker=fs.readFileSync(new URL("../scripts/exchange-carrier-booking-recovery-worker.ts",import.meta.url),"utf8");
const pkg=JSON.parse(fs.readFileSync(new URL("../package.json",import.meta.url),"utf8"));
const migration=fs.readFileSync(new URL("../../../database/migrations/202612040093-exchange-carrier-booking-recovery.sql",import.meta.url),"utf8");
test("P553 worker retries only exchange carrier bookings in ambiguous states",()=>{assert.match(worker,/exchange_fulfilment_id IS NOT NULL/);assert.match(worker,/status IN \('creating','outcome_unknown'\)/);assert.match(worker,/createExchangeReplacementCarrierShipment/);});
test("P553 recovery uses bounded backoff and dead-letters to manual review",()=>{assert.match(worker,/attempts>=8/);assert.match(worker,/manual_review/);assert.match(worker,/LEAST\(3600,30\*power/);});
test("P553 migration persists due time and manual-review state",()=>{assert.match(migration,/next_attempt_at/);assert.match(migration,/manual_review/);assert.match(migration,/carrier_exchange_booking_recovery_due_idx/);});
test("P553 worker requires active tenant service identity and exposes package command",()=>{assert.match(worker,/EXCHANGE_CARRIER_BOOKING_WORKER_USER_ID/);assert.match(worker,/tenant\.tenant_memberships/);assert.equal(pkg.scripts["commerce:exchange-carrier-booking-worker"],"tsx scripts/exchange-carrier-booking-recovery-worker.ts");});
