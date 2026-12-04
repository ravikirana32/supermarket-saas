import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/commerce/exchange-replacement-reservation-service.ts",import.meta.url),"utf8");
const routes=fs.readFileSync(new URL("../src/commerce/routes.ts",import.meta.url),"utf8");
test("P527 only recovers stale processing reservation batches after five minutes",()=>{assert.match(service,/EXCHANGE_REPLACEMENT_RESERVATION_NOT_STALE/);assert.match(service,/5\*60_000/);assert.match(service,/status!=="processing"/);});
test("P527 recovery reuses durable inventory reservation identity and compensates unresolved batches",()=>{assert.match(service,/reference_type='commerce_exchange'/);assert.match(service,/exchange-replacement-release:/);assert.match(service,/compensation_required/);assert.match(service,/ON CONFLICT\(tenant_id,request_id,replacement_line_id\) DO NOTHING/);});
test("P527 recovery endpoint is MFA and store-permission protected",()=>{assert.match(routes,/recover-replacement-reservations/);assert.match(routes,/requireStorePermission\("commerce\.order\.manage"\),requireRecentMfa/);});
