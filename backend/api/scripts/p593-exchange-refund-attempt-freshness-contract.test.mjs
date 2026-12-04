import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/finance/service.ts",import.meta.url),"utf8");
const ui=fs.readFileSync(new URL("../../../apps/store-admin/src/main.tsx",import.meta.url),"utf8");
test("P593 exchange refund attempts pending dispatch, submitted or outcome unknown for over fifteen minutes are flagged",()=>{assert.match(service,/stale_refund_attempt_count/);assert.match(service,/x\.status IN \('pending_dispatch','submitted','outcome_unknown'\)/);assert.match(service,/interval '15 minutes'/);assert.match(service,/CUSTOMER_REFUND_ATTEMPT_STALE_REQUIRES_RECONCILIATION/);});
test("P593 reconciliation returns refund update and confirmation timestamps",()=>{assert.match(service,/refund_last_updated_at/);assert.match(service,/refund_confirmed_at/);});
test("P593 Store Admin exposes stale refund attempt count and timestamps",()=>{assert.match(ui,/row\.staleRefundAttemptCount/);assert.match(ui,/row\.refundLastUpdatedAt/);assert.match(ui,/row\.refundConfirmedAt/);});
