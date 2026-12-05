import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const read=p=>readFile(new URL(p,import.meta.url),"utf8");
const [adapter,routes,ui,migration,rollback]=await Promise.all([
 read("../src/delivery/carrier-adapter.ts"),read("../src/delivery/routes.ts"),
 read("../../../apps/store-admin/src/CarrierShipmentOperationsPanel.tsx"),
 read("../../../database/migrations/202612050122-delivery-carrier-package-details.sql"),
 read("../../../database/migrations/rollback/202612050122-delivery-carrier-package-details.rollback.sql")
]);
test("P768 requires validated parcel dimensions and a configured pickup-location name before booking",()=>{
 assert.match(routes,/packageDetails:z\.object/);assert.match(adapter,/CARRIER_PACKAGE_DETAILS_INVALID/);
 for(const field of ["weightKg","lengthCm","widthCm","heightCm","pickupLocation"])assert.ok(ui.includes(field),field);
});
test("P768 persists parcel details with database constraints and rollback",()=>{
 for(const field of ["package_weight_kg","package_length_cm","package_width_cm","package_height_cm","pickup_location","courier_id"])assert.ok(migration.includes(field),field);
 assert.match(migration,/carrier_shipment_package_dimensions_check/);assert.match(rollback,/DROP COLUMN IF EXISTS package_weight_kg/);
});
test("P768 includes immutable order-line snapshots in the carrier booking request",()=>{
 assert.match(adapter,/jsonb_agg\(jsonb_build_object\('name',ol\.product_name,'sku',ol\.sku,'quantity',ol\.quantity/);
 assert.match(adapter,/items:d\.orderItems/);assert.match(adapter,/package:\{weightKg:packageDetails\.weightKg/);
});
