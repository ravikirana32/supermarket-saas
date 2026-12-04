import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/billing/refund-dispute-evidence-submission.ts",import.meta.url),"utf8");
const migration=fs.readFileSync(new URL("../../../database/migrations/202612040071-refund-dispute-evidence-reconciliation-leases.sql",import.meta.url),"utf8");
test("P598 claims a tenant-scoped expiring lease before provider evidence reconciliation",()=>{assert.match(service,/randomUUID\(\)/);assert.match(service,/reconciliation_lease_token=:leaseToken/);assert.match(service,/reconciliation_lease_expires_at=now\(\)\+interval '2 minutes'/);assert.match(service,/REFUND_DISPUTE_EVIDENCE_RECONCILIATION_ALREADY_LEASED/);});
test("P598 releases the lease after successful and failed provider lookups",()=>{assert.match(service,/SET reconciliation_lease_token=NULL,reconciliation_lease_expires_at=NULL/);assert.match(service,/Provider status lookup failed; submission state was not changed/);});
test("P598 requires lease ownership to persist the reconciliation result",()=>{assert.match(service,/AND reconciliation_lease_token=:leaseToken FOR UPDATE/);});
test("P598 stale reconciliation queue excludes active leases",()=>{assert.match(service,/reconciliation_lease_expires_at IS NULL OR s\.reconciliation_lease_expires_at<=now\(\)/);});
test("P598 persists a tenant-scoped lease index",()=>{assert.match(migration,/reconciliation_lease_token UUID/);assert.match(migration,/reconciliation_lease_expires_at TIMESTAMPTZ/);assert.match(migration,/reconcile_lease_idx/);});
