import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const read=p=>readFile(new URL(p,import.meta.url),"utf8");
const [adapter]=await Promise.all([read("../src/delivery/carrier-adapter.ts")]);
test("P776 cancellation waybill regex matches digits and not a literal backslash",()=>{assert.ok(adapter.includes(String.raw`!/^\d{8,20}$/.test`));assert.ok(!adapter.includes(String.raw`!/^\\d{8,20}$/.test`));});
test("P776 cancellation provider status matching uses single word-boundary escapes",()=>{assert.ok(adapter.includes(String.raw`if(/\b(cancelled|canceled)\b/.test(status))`));assert.ok(!adapter.includes(String.raw`if(/\\b(cancelled|canceled)\\b/.test(status))`));});
test("P776 persists the NDR UPL before local completion can fail",()=>{const i=adapter.indexOf("export async function performDelhiveryCarrierNdrAction");const j=adapter.indexOf("export async function getDelhiveryCarrierNdrActionStatus",i);const body=adapter.slice(i,j);assert.ok(body.indexOf("SET provider_action_id=:providerActionId")<body.indexOf('finishCarrierAction(tenantId,actionId,"accepted",result)'));});
test("P776 status polling can settle an NDR action whose local state is outcome unknown",()=>{assert.ok(adapter.includes("provider_status IN ('ndr_action_submitted','ndr_action_outcome_unknown')"));});
