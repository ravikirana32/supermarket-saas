import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const service=await readFile(new URL("../src/commerce/dispute-service.ts",import.meta.url),"utf8");
const ui=await readFile(new URL("../../../../apps/superadmin/src/CommerceDisputesPanel.tsx",import.meta.url),"utf8").catch(()=> "");
test("P715 dispute detail exposes reconciliation lease and forensic digest metadata",()=>{
 assert.match(service,/request_snapshot_sha256 AS "requestSnapshotSha256"/);
 assert.match(service,/reconcile_attempts AS "reconcileAttempts"/);
 assert.match(service,/last_reconcile_error AS "lastReconcileError"/);
 assert.match(service,/reconciliation_lease_expires_at AS "reconciliationLeaseExpiresAt"/);
});
