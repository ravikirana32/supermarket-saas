import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const read=p=>readFile(new URL(p,import.meta.url),"utf8");
const [adapter,routes,ui,main,mobile]=await Promise.all([
 read("../src/delivery/carrier-adapter.ts"),read("../src/delivery/routes.ts"),
 read("../../../apps/store-admin/src/CarrierShipmentOperationsPanel.tsx"),
 read("../../../apps/store-admin/src/main.tsx"),read("../../../apps/customer-mobile/App.tsx")
]);
test("P767 exposes tenant/store-scoped bounded carrier shipment history",()=>{
 assert.match(adapter,/export async function listCarrierShipments/);
 assert.match(adapter,/WHERE s\.tenant_id=:tenantId AND s\.store_id=:storeId/);
 assert.match(adapter,/ORDER BY s\.updated_at DESC,s\.id DESC LIMIT 100/);
 assert.match(routes,/listCarrierShipments\(req\.tenant!.tenantId,req\.store!.id\)/);
});
test("P767 Store Admin supports carrier booking, reconciliation, tracking and label download",()=>{
 for(const value of ["Book carrier shipment","Reconcile","Refresh tracking","Download label","outcome_unknown","hasLabel"])assert.ok(ui.includes(value),value);
 assert.match(main,/CarrierShipmentOperationsPanel/);
});
test("P767 uses existing tenant/store permissions and server-side provider safeguards",()=>{
 assert.match(routes,/requireStorePermission\("delivery\.manage"\)/);
 assert.match(routes,/getCarrierLabel\(/);
 assert.match(adapter,/CARRIER_SHIPMENT_CREATE_OUTCOME_UNKNOWN/);
 assert.match(adapter,/CARRIER_SHIPMENT_LOOKUP_IDENTITY_MISMATCH/);
});
test("P767 retains the existing customer-facing parent delivery tracking surface",()=>{
 assert.match(mobile,/delivery-consolidation|deliveryConsolidation|parentDelivery/i);
});
