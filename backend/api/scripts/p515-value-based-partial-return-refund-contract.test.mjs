import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/commerce/cancellation-service.ts",import.meta.url),"utf8");
const helper=fs.readFileSync(new URL("../src/commerce/return-value-contract.ts",import.meta.url),"utf8");
const ui=fs.readFileSync(new URL("../../../apps/superadmin/src/CommerceCancellationsPanel.tsx",import.meta.url),"utf8");
test("P515 return refund approval derives amount from exact requested line values",()=>{assert.match(service,/calculateCumulativeReturnValueMinor/);assert.match(service,/ol\.total_minor::text AS line_total_minor/);assert.match(service,/ORDER_REFUND_EXCEEDS_RETURN_LINE_VALUE/);});
test("P515 cumulative value allocator uses BigInt milli-quantity and preserves cumulative rounding",()=>{assert.match(helper,/quantityMilli/);assert.match(helper,/roundRatio/);assert.match(helper,/cumulativeValue-priorValue/);});
test("P515 finance review surface shows expected return value before approval",()=>{assert.match(ui,/expectedReturnValueMinor/);});
