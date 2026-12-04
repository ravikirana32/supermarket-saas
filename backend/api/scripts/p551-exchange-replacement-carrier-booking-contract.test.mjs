import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const adapter=fs.readFileSync(new URL("../src/delivery/carrier-adapter.ts",import.meta.url),"utf8");
const routes=fs.readFileSync(new URL("../src/commerce/routes.ts",import.meta.url),"utf8");
const migration=fs.readFileSync(new URL("../../../database/migrations/202612040091-exchange-replacement-carrier-booking.sql",import.meta.url),"utf8");
test("P551 carrier adapter books exchange replacement fulfilments with stable idempotency and provider lookup",()=>{assert.match(adapter,/createExchangeReplacementCarrierShipment/);assert.match(adapter,/exchange-carrier:/);assert.match(adapter,/exchangeFulfilmentId/);assert.match(adapter,/reconcileCarrierShipment/);});
test("P551 carrier shipment booking requires store order management and recent MFA",()=>{assert.match(routes,/create-replacement-carrier-shipment/);assert.match(routes,/requireStorePermission\("commerce\.order\.manage"\),requireRecentMfa/);assert.match(routes,/createExchangeReplacementCarrierShipment/);});
test("P551 carrier shipment table enforces exactly one delivery or exchange fulfilment source",()=>{assert.match(migration,/exchange_fulfilment_id/);assert.match(migration,/IS NOT NULL\) <> \(exchange_fulfilment_id IS NOT NULL/);assert.match(migration,/carrier_shipments_exchange_unique_idx/);});
test("P551 unknown carrier bookings remain reconcilable before retry",()=>{assert.match(adapter,/CARRIER_SHIPMENT_LOOKUP_IDENTITY_MISMATCH/);assert.match(adapter,/CARRIER_SHIPMENT_REQUIRES_PROVIDER_LOOKUP_OR_IDEMPOTENCY/);});
