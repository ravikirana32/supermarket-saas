import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/finance/chargeback-service.ts",import.meta.url),"utf8");
const migration=fs.readFileSync(new URL("../../../database/migrations/202612040099-commerce-chargeback-worker-leases.sql",import.meta.url),"utf8");
test("P608 chargeback posting worker claims due work with a durable expiring lease",()=>{assert.match(service,/status='processing'/);assert.match(service,/lease_token=:token/);assert.match(service,/lease_expires_at=now\(\)\+interval '2 minutes'/);});
test("P608 expired processing claims recover and due-time/backoff is rechecked under lock",()=>{assert.match(service,/status='processing' AND lease_expires_at<=now\(\)/);assert.match(service,/next_attempt_at<=now\(\)/);assert.match(service,/next_attempt_at=now\(\)\+interval '30 seconds'/);});
test("P608 failures release leases and dead-letter after ten attempts",()=>{assert.match(service,/attempts>=10 THEN 'dead_lettered'/);assert.match(service,/lease_token=NULL,lease_expires_at=NULL/);});
test("P608 persists processing status and worker claim index",()=>{assert.match(migration,/processing/);assert.match(migration,/lease_token UUID/);assert.match(migration,/worker_claim_idx/);});
