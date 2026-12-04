import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const worker=fs.readFileSync(new URL("../scripts/exchange-carrier-tracking-reconciliation-worker.ts",import.meta.url),"utf8");
const migration=fs.readFileSync(new URL("../../../database/migrations/202612040094-exchange-carrier-tracking-worker-leases.sql",import.meta.url),"utf8");
test("P554 worker claims due exchange tracking rows atomically with skip-locked leases",()=>{assert.match(worker,/FOR UPDATE SKIP LOCKED/);assert.match(worker,/tracking_poll_lease_owner/);assert.match(worker,/tracking_poll_lease_until<=now\(\)/);assert.match(worker,/randomUUID\(\)/);});
test("P554 worker only completes or fails a poll while it still owns the lease",()=>{assert.match(worker,/tracking_poll_lease_owner=:leaseOwner/);assert.match(worker,/tracking_poll_lease_owner=NULL,tracking_poll_lease_until=NULL/);});
test("P554 lease migration enforces paired owner/expiry and indexes claim schedule",()=>{assert.match(migration,/tracking_poll_lease_pair_ck/);assert.match(migration,/carrier_exchange_tracking_claim_idx/);assert.match(migration,/tracking_poll_lease_until/);});
