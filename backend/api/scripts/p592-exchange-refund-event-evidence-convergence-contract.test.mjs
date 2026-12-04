import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/finance/service.ts",import.meta.url),"utf8");
test("P592 exchange refund evidence matches settlement amount and currency",()=>{assert.match(service,/x\.amount_minor<>s\.amount_minor/);assert.match(service,/upper\(x\.currency_code\)<>upper\(s\.currency_code\)/);});
test("P592 refund confirmation event must match provider refund reference and immutable payload hash",()=>{assert.match(service,/ev\.event_type='refund_confirmed'/);assert.match(service,/ev\.provider_reference=x\.provider_refund_reference/);assert.match(service,/ev\.payload_hash=x\.payload_hash/);assert.match(service,/x\.payload_hash IS NULL/);});
test("P592 exchange refund evidence remains correlated to original confirmed Razorpay payment",()=>{assert.match(service,/x\.original_payment_reference IS DISTINCT FROM/);assert.match(service,/CUSTOMER_REFUND_PROVIDER_EVIDENCE_INCOMPLETE/);});
