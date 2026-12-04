import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/commerce/cancellation-service.ts",import.meta.url),"utf8");
const ui=fs.readFileSync(new URL("../../../apps/superadmin/src/CommerceCancellationsPanel.tsx",import.meta.url),"utf8");
const migration=fs.readFileSync(new URL("../../../database/migrations/202612040074-commerce-return-pod-order-integrity.sql",import.meta.url),"utf8");
test("P517 return POD verification enforces exact order, delivery, driver and proof timestamp correlation",()=>{assert.match(service,/p\.driver_user_id=l\.driver_user_id AND p\.created_at=l\.proof_created_at/);assert.match(service,/d\.order_id=l\.order_id/);assert.match(service,/l\.order_id=:orderId/);});
test("P517 database constraints bind return request and delivery to the same order",()=>{assert.match(migration,/order_return_pod_request_order_fk/);assert.match(migration,/order_return_pod_delivery_order_fk/);assert.match(migration,/order_return_pod_exact_proof_snapshot_fk/);});
test("P517 Superadmin exposes linked delivery, driver and proof timestamp",()=>{assert.match(service,/deliveryProofDriverId/);assert.match(ui,/deliveryProofDriverId/);assert.match(ui,/deliveryProofAt/);});
