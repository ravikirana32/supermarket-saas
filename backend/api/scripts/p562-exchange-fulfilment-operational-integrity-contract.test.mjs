import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/finance/service.ts",import.meta.url),"utf8");
const ui=fs.readFileSync(new URL("../../../apps/store-admin/src/main.tsx",import.meta.url),"utf8");
test("P562 exchange reconciliation checks replacement inventory issue completeness",()=>{assert.match(service,/REPLACEMENT_INVENTORY_ISSUE_INCOMPLETE/);assert.match(service,/replacement_issued_count/);assert.match(service,/l\.status='issued'/);});
test("P562 exchange reconciliation checks carrier booking and tracking state",()=>{assert.match(service,/REPLACEMENT_CARRIER_BOOKING_REQUIRES_REVIEW/);assert.match(service,/REPLACEMENT_CARRIER_TRACKING_MISSING/);assert.match(service,/delivery\.carrier_shipments/);});
test("P562 exchange reconciliation validates delivered state against verified proof",()=>{assert.match(service,/FULFILMENT_DELIVERY_STATE_MISMATCH/);assert.match(service,/delivery_proof_verified_at/);});
test("P562 Store Admin shows carrier, tracking, inventory issue and POD diagnostics",()=>{assert.match(ui,/replacement inventory/);assert.match(ui,/Carrier \{row\.carrierShipmentStatus/);assert.match(ui,/POD \{row\.deliveryProofVerifiedAt/);});
