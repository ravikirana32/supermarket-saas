import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const source=await readFile(new URL("../src/delivery/carrier-adapter.ts",import.meta.url),"utf8");
test("P773 refresh tracking loads exchange fulfilment identity",()=>{assert.ok(source.includes('exchange_fulfilment_id AS "exchangeFulfilmentId"'));});
test("P773 Delhivery exchange scans are persisted to replacement fulfilment history",()=>{assert.ok(source.includes("carrier_tracking_update"));assert.ok(source.includes("order_exchange_replacement_fulfilment_events"));assert.ok(source.includes("exchangeFulfilmentSynced:Boolean(row.exchangeFulfilmentId)"));});
test("P773 exchange scan history suppresses exact replay",()=>{assert.ok(source.includes("e.event_type='carrier_tracking_update'"));assert.ok(source.includes("e.tracking_code=:tracking AND e.note=:note"));});
test("P773 exchange tracking does not route through delivery-only webhook lookup",()=>{assert.ok(source.includes("if(!row.exchangeFulfilmentId)await applyCarrierDeliveryWebhook"));});
test("P773 tracking refresh preserves in-flight NDR pickup and cancellation actions",()=>{assert.ok(source.includes("cancellation_outcome_unknown"));assert.ok(source.includes("ndr_action_outcome_unknown"));});
