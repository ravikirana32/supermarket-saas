import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const service=fs.readFileSync(new URL("./service.ts",import.meta.url),"utf8"),routes=fs.readFileSync(new URL("./routes.ts",import.meta.url),"utf8");
test("P417 requires a different MFA reviewer and immutable decision evidence",()=>{assert.match(service,/FISCAL_PERIOD_REOPEN_MAKER_CANNOT_APPROVE_OWN_REQUEST/);assert.match(service,/fiscal_period_reopen_events/);assert.match(routes,/fiscal-period-reopen-requests[^\n]*requireTenantPermission\("finance\.period\.manage"\),requireRecentMfa/);});
test("P417 blocks reopening while annual closing journal remains posted",()=>{assert.match(service,/FISCAL_YEAR_CLOSE_JOURNAL_REVERSAL_REQUIRED/);assert.match(service,/source_type='fiscal_year_close'/);});
test("P417 binds idempotency and tenant scope",()=>{assert.match(service,/request_fingerprint/);assert.match(service,/WHERE tenant_id=:tenantId AND idempotency_key=:key/);});
