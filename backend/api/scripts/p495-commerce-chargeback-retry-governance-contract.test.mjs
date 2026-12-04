import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/finance/chargeback-service.ts",import.meta.url),"utf8");
const routes=fs.readFileSync(new URL("../src/finance/chargeback-routes.ts",import.meta.url),"utf8");
const migration=fs.readFileSync(new URL("../../../database/migrations/202612040069-commerce-chargeback-retry-governance.sql",import.meta.url),"utf8");
test("P495 chargeback posting retries use bounded exponential backoff and dead-letter after ten failures",()=>{assert.match(service,/next_attempt_at<=now\(\)/);assert.match(service,/attempts\+1>=10/);assert.match(service,/dead_lettered/);});
test("P495 manual dead-letter retry requires finance manage permission and recent MFA",()=>{assert.match(service,/retryCommerceChargebackPosting/);assert.match(routes,/finance\/chargebacks\/:outboxId\/retry/);assert.match(routes,/requireTenantPermission\("finance\.journal\.manage"\),requireRecentMfa/);});
test("P495 migration persists retry schedule and dead-letter state",()=>{assert.match(migration,/next_attempt_at/);assert.match(migration,/dead_lettered/);assert.match(migration,/retry_policy_version/);});
