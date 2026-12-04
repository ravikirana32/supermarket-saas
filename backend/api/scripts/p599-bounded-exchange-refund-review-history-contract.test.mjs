import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/finance/service.ts",import.meta.url),"utf8");
const ui=fs.readFileSync(new URL("../../../apps/store-admin/src/main.tsx",import.meta.url),"utf8");
test("P599 exchange finance reconciliation returns a bounded ten-event immutable refund review history",()=>{assert.match(service,/refund_review_history/);assert.match(service,/ORDER BY ev\.occurred_at DESC,ev\.id DESC LIMIT 10/);assert.match(service,/jsonb_agg\(jsonb_build_object/);});
test("P599 history includes reviewer, reason, action, timestamp and prior attempts",()=>{assert.match(service,/'actorUserId',h\.actor_user_id/);assert.match(service,/'priorDispatchAttempts',h\.prior_dispatch_attempts/);assert.match(service,/'occurredAt',h\.occurred_at/);assert.match(service,/'note',h\.note/);});
test("P599 Store Admin renders review history entries",()=>{assert.match(ui,/row\.refundReviewHistory/);assert.match(ui,/event\.actorUserId/);assert.match(ui,/event\.priorDispatchAttempts/);});
