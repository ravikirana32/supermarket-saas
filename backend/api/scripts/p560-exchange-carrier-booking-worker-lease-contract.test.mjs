import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const worker=fs.readFileSync(new URL("../scripts/exchange-carrier-booking-recovery-worker.ts",import.meta.url),"utf8");
const migration=fs.readFileSync(new URL("../../../database/migrations/202612040095-exchange-carrier-booking-worker-leases.sql",import.meta.url),"utf8");
test("P560 booking recovery worker claims due exchange shipments atomically with SKIP LOCKED",()=>{assert.match(worker,/FOR UPDATE OF s SKIP LOCKED/);assert.match(worker,/recovery_lease_owner/);assert.match(worker,/recovery_lease_until<=now\(\)/);});
test("P560 worker fences completion and failure updates by lease owner",()=>{assert.match(worker,/recovery_lease_owner=:leaseOwner/);assert.match(worker,/recovery_lease_owner=NULL,recovery_lease_until=NULL/);});
test("P560 migration enforces owner/expiry pairing and adds claim index",()=>{assert.match(migration,/recovery_lease_pair_ck/);assert.match(migration,/carrier_exchange_booking_recovery_claim_idx/);});
