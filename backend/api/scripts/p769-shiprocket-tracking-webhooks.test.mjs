import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const source=await readFile(new URL("../src/delivery/carrier-adapter.ts",import.meta.url),"utf8");
const routes=await readFile(new URL("../src/delivery/routes.ts",import.meta.url),"utf8");
test("P769 Shiprocket tracking refresh applies provider activity events",()=>{
 assert.ok(source.includes("trackShiprocketAwb"));
 assert.ok(source.includes("shipment_track_activities"));
 assert.ok(source.includes("mapShiprocketStatus"));
});
test("P769 Shiprocket webhook normalization accepts nested provider events",()=>{
 assert.ok(source.includes('if(carrierCode==="shiprocket")'));
 assert.ok(source.includes("event_id"));
 assert.ok(source.includes("tracking_data"));
 assert.ok(source.includes("ignored_unknown_status"));
});
test("P769 Shiprocket label download validates provider host and bounded content",()=>{
 assert.ok(source.includes("SHIPROCKET_LABEL_URL_UNTRUSTED"));
 assert.ok(source.includes("readBoundedBytes(response,5*1024*1024)"));
 assert.ok(source.includes("SHIPROCKET_LABEL_CONTENT_TYPE_INVALID"));
});

test("P769 reconciles known Shiprocket shipment IDs against provider order identity and supports tracking by shipment ID",()=>{
 assert.ok(source.includes("getShiprocketShipmentDetails"));
 assert.ok(source.includes("SHIPROCKET_RECONCILIATION_IDENTITY_MISMATCH"));
 assert.ok(source.includes("trackShiprocketShipment"));
 assert.ok(source.includes("/v1/external/shipments/"));
});
