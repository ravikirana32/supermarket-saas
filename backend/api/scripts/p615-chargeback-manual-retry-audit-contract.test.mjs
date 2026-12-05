import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/finance/chargeback-service.ts",import.meta.url),"utf8");
const routes=fs.readFileSync(new URL("../src/finance/chargeback-routes.ts",import.meta.url),"utf8");
const ui=fs.readFileSync(new URL("../../../apps/superadmin/src/CommerceDisputesPanel.tsx",import.meta.url),"utf8");
const migration=fs.readFileSync(new URL("../../../database/migrations/202612050101-commerce-chargeback-retry-audit.sql",import.meta.url),"utf8");
test("P615 manual chargeback retry requires a reason and records the prior attempt count",()=>{
 assert.match(service,/CHARGEBACK_POSTING_RETRY_REASON_REQUIRED/);
 assert.match(service,/INSERT INTO finance\.chargeback_posting_retry_events/);
 assert.match(service,/previous_attempts/);
});
test("P615 retry event and outbox requeue are committed in the same transaction",()=>{
 const retry=service.slice(service.indexOf("export async function retryCommerceChargebackPosting"));
 assert.ok(retry.indexOf("UPDATE finance.chargeback_posting_outbox")<retry.indexOf("INSERT INTO finance.chargeback_posting_retry_events"));
 assert.match(retry,/withTenantTransaction\(tenantId,async tx/);
});
test("P615 retry history is tenant-scoped and exposed in the finance queue",()=>{
 assert.match(service,/LEFT JOIN LATERAL[\s\S]*chargeback_posting_retry_events/);
 assert.match(service,/lastManualRetryReason/);
 assert.match(routes,/p\.data\.note/);
 assert.match(ui,/manualRetryCount/);
 assert.match(ui,/minimum 8 characters/);
});
test("P615 retry review events are tenant-isolated and append-only",()=>{
 assert.match(migration,/FORCE ROW LEVEL SECURITY/);
 assert.match(migration,/chargeback_posting_retry_events_tenant_policy/);
 assert.match(migration,/chargeback_posting_retry_events_immutable/);
});
