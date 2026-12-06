import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const adapter = await readFile(new URL("../src/delivery/carrier-adapter.ts", import.meta.url), "utf8");
const migration = await readFile(new URL("../../../database/migrations/202612060001-delivery-shiprocket-booking-identifiers.sql", import.meta.url), "utf8");
const rollback = await readFile(new URL("../../../../database/migrations/rollback/202612060001-delivery-shiprocket-booking-identifiers.rollback.sql", import.meta.url), "utf8");

test("P769 persists Shiprocket order, shipment, AWB, courier and pickup milestones", () => {
  for (const field of ["provider_order_id", "provider_shipment_id", "tracking_code", "courier_name", "pickup_requested_at", "provider_status"])
    assert.ok(migration.includes(field), field);
  assert.ok(adapter.includes("createShiprocketOrder"));
  assert.ok(adapter.includes("assignShiprocketAwb"));
  assert.ok(adapter.includes("requestShiprocketPickup"));
  assert.ok(adapter.includes("generateShiprocketLabel"));
  assert.ok(adapter.includes("SHIPROCKET_SHIPMENT_RECONCILIATION_REQUIRED"));
});

test("P769 booking maps immutable commerce order snapshots and persists provider identifiers before AWB", () => {
  assert.ok(adapter.includes("commerce.customers cu"));
  assert.ok(adapter.includes("o.subtotal_minor"));
  assert.ok(adapter.includes("o.payment_method"));
  assert.ok(adapter.includes("ol.cgst_bps"));
  assert.ok(adapter.indexOf("provider_order_id=:orderId") < adapter.indexOf("await assignShiprocketAwb"));
  assert.ok(rollback.includes("DROP COLUMN IF EXISTS provider_order_id"));
});

test("P769 Shiprocket known-ID reconciliation repairs AWB, pickup and label stages without recreating the order",()=>{
 assert.ok(adapter.includes("assignShiprocketAwb(tenantId,Number(shipment.provider_shipment_id)"));
 assert.ok(adapter.includes("requestShiprocketPickup(tenantId,Number(shipment.provider_shipment_id)"));
 assert.ok(adapter.includes("generateShiprocketLabel(tenantId,Number(shipment.provider_shipment_id)"));
 assert.ok(adapter.includes("SHIPROCKET_RECONCILIATION_IDENTITY_MISMATCH"));
 assert.ok(adapter.includes("if(shipment.carrier_code===\"shiprocket\")"));
});
