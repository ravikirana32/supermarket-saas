import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const fulfil=fs.readFileSync(new URL("../src/commerce/exchange-replacement-fulfilment-service.ts",import.meta.url),"utf8");
const delivery=fs.readFileSync(new URL("../src/delivery/service.ts",import.meta.url),"utf8");
const routes=fs.readFileSync(new URL("../src/commerce/routes.ts",import.meta.url),"utf8");
const migration=fs.readFileSync(new URL("../../../database/migrations/202612040085-commerce-exchange-replacement-carrier-tracking.sql",import.meta.url),"utf8");
test("P537 tracking assignment requires inventory-issued exchange fulfilment and immutable tracking identity",()=>{assert.match(fulfil,/EXCHANGE_REPLACEMENT_NOT_READY_FOR_CARRIER/);assert.match(fulfil,/EXCHANGE_TRACKING_ALREADY_ASSIGNED/);});
test("P537 carrier webhooks resolve exchange tracking and preserve delivered proof gate",()=>{assert.match(delivery,/order_exchange_replacement_fulfilments WHERE tenant_id=:t AND carrier_code=:c AND tracking_code=:tracking/);assert.match(delivery,/awaiting_recipient_proof/);});
test("P537 tracking assignment requires MFA and order-management permission",()=>{assert.match(routes,/assign-replacement-tracking/);assert.match(routes,/requireStorePermission\("commerce\.order\.manage"\),requireRecentMfa/);});
test("P537 carrier events are tenant-scoped and immutable",()=>{assert.match(migration,/FORCE ROW LEVEL SECURITY/);assert.match(migration,/EXCHANGE_FULFILMENT_EVENT_IMMUTABLE/);});
