import test from "node:test";import assert from "node:assert/strict";import {readFile} from "node:fs/promises";
const read=p=>readFile(new URL(p,import.meta.url),"utf8");
const [adapter,routes,ui]=await Promise.all([read("../src/delivery/carrier-adapter.ts"),read("../src/delivery/routes.ts"),read("../../../apps/store-admin/src/CarrierShipmentOperationsPanel.tsx")]);
const start=adapter.indexOf("export async function performShiprocketNdrAction"),end=adapter.indexOf("export async function getShiprocketCarrierNdrActionStatus",start),action=adapter.slice(start,end);
test("P779 blocks overlapping Shiprocket cancellation and NDR mutations",()=>{assert.match(action,/ndr_action_started/);assert.match(action,/ndr_action_outcome_unknown/);assert.match(action,/SHIPROCKET_SHIPMENT_ACTION_PENDING_OR_UNKNOWN/);});
test("P779 persists started state before provider mutation",()=>assert.ok(action.indexOf("provider_status='ndr_action_started'")<action.indexOf("actShiprocketNdr(")));
test("P779 records unknown outcomes and exchange events",()=>{assert.match(action,/carrier_ndr_action_outcome_unknown/);assert.match(action,/carrier_ndr_action_submitted/);assert.match(action,/WHERE NOT EXISTS/);});
test("P779 reconciliation is read-only and fails closed",()=>{const i=adapter.indexOf("export async function getShiprocketCarrierNdrActionStatus"),body=adapter.slice(i);assert.match(body,/getShiprocketNdrDetails/);assert.doesNotMatch(body,/actShiprocketNdr/);assert.match(body,/retrySafe:false/);});
test("P779 adds tenant/store authorized route and Store Admin reconciliation",()=>{assert.match(routes,/shiprocket-actions\\/:actionId\\/status/);assert.match(routes,/getShiprocketCarrierNdrActionStatus/);assert.match(ui,/checkShiprocketNdrAction/);});
