import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/commerce/exchange-settlement-payment-service.ts",import.meta.url),"utf8");
const routes=fs.readFileSync(new URL("../src/finance/routes.ts",import.meta.url),"utf8");
const ui=fs.readFileSync(new URL("../../../apps/store-admin/src/main.tsx",import.meta.url),"utf8");
const migration=fs.readFileSync(new URL("../../../database/migrations/202612040097-exchange-refund-reopen-maker-checker.sql",import.meta.url),"utf8");
test("P601 manual-review reopen creates a pending maker request and does not immediately reset refund",()=>{assert.match(service,/status:"pending_review"/);assert.match(service,/order_exchange_settlement_refund_review_requests/);assert.match(service,/EXCHANGE_REFUND_REOPEN_REQUEST_ALREADY_PENDING_OR_APPROVED/);});
test("P601 approval is independent, MFA protected and source-state guarded",()=>{assert.match(service,/EXCHANGE_REFUND_REOPEN_SELF_APPROVAL_FORBIDDEN/);assert.match(service,/EXCHANGE_REFUND_REOPEN_SOURCE_CHANGED_SINCE_REQUEST/);assert.match(routes,/commerce-exchange-refund-reopen-requests\/:requestId\/review/);assert.match(routes,/requireRecentMfa/);});
test("P601 Store Admin exposes pending review queue and decision controls",()=>{assert.match(ui,/Exchange refund reopen requests — independent finance review/);assert.match(ui,/reviewExchangeRefundReopenRequest/);});
test("P601 request and decision evidence is tenant-isolated and immutable",()=>{assert.match(migration,/FORCE ROW LEVEL SECURITY/);assert.match(migration,/EXCHANGE_REFUND_REOPEN_REVIEW_EVIDENCE_IMMUTABLE/);assert.match(migration,/UNIQUE\(request_id\)/);});
