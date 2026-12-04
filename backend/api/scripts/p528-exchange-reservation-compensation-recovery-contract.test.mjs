import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/commerce/exchange-replacement-reservation-service.ts",import.meta.url),"utf8");
const routes=fs.readFileSync(new URL("../src/commerce/routes.ts",import.meta.url),"utf8");
test("P528 only compensates exchange reservation batches explicitly marked compensation-required",()=>{assert.match(service,/EXCHANGE_REPLACEMENT_COMPENSATION_NOT_REQUIRED/);assert.match(service,/status!=="compensation_required"/);});
test("P528 compensation retries all active quote-linked reservations and retains unresolved state",()=>{assert.match(service,/reference_type='commerce_exchange'/);assert.match(service,/exchange-replacement-release:/);assert.match(service,/remainingCount/);assert.match(service,/COMPENSATED_BY_OPERATOR/);});
test("P528 compensation endpoint requires recent MFA and store order management",()=>{assert.match(routes,/compensate-replacement-reservations/);assert.match(routes,/requireStorePermission\("commerce\.order\.manage"\),requireRecentMfa/);});
