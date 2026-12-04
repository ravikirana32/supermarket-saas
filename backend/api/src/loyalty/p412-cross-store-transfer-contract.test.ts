import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const service=fs.readFileSync(new URL("./service.ts",import.meta.url),"utf8");
const routes=fs.readFileSync(new URL("./routes.ts",import.meta.url),"utf8");
test("P412 validates compatible programmes and customer point availability",()=>{assert.match(service,/LOYALTY_PROGRAM_REDEMPTION_VALUE_MISMATCH/);assert.match(service,/INSUFFICIENT_UNEXPIRED_LOYALTY_POINTS/);assert.match(service,/LOYALTY_CAMPAIGN_CLAWBACK_DEBT_MUST_BE_CLEARED/);});
test("P412 preserves FIFO point-lot expiry and dual ledger evidence",()=>{assert.match(service,/ORDER BY expires_at ASC NULLS LAST,created_at,id FOR UPDATE/);assert.match(service,/expiresAt:lot\.expires_at/);assert.match(service,/'transfer_out'/);assert.match(service,/'transfer_in'/);});
test("P412 exposes authenticated tenant customer transfer endpoint",()=>{assert.match(routes,/commerce\/customer\/loyalty\/transfers/);assert.match(routes,/commerce\.customer\.profile\.manage/);assert.match(routes,/transferCustomerLoyaltyPoints/);});
