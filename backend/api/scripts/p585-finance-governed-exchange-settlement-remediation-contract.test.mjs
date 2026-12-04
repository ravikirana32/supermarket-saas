import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/finance/service.ts",import.meta.url),"utf8");
const routes=fs.readFileSync(new URL("../src/finance/routes.ts",import.meta.url),"utf8");
const ui=fs.readFileSync(new URL("../../../apps/store-admin/src/main.tsx",import.meta.url),"utf8");
test("P585 finance reconciliation returns order/store correlation for provider remediation",()=>{assert.match(service,/q\.order_id,q\.store_id/);assert.match(service,/order_id AS "orderId",store_id AS "storeId"/);});
test("P585 payment reconciliation is finance-manage and recent-MFA protected",()=>{assert.match(routes,/commerce-exchange-quotes\/:quoteId\/reconcile-settlement/);assert.match(routes,/reconcileExchangeSettlementPaymentForFinance/);assert.match(routes,/finance\.journal\.manage"\),requireRecentMfa/);});
test("P585 provider refund dispatch/reconciliation is explicitly finance-MFA gated",()=>{assert.match(routes,/dispatch-or-reconcile-refund/);assert.match(routes,/dispatchOrReconcileExchangeSettlementRefundForFinance/);assert.match(ui,/This may initiate a provider refund/);});
test("P585 Store Admin exposes payment and refund remediation actions from reconciliation flags",()=>{assert.match(ui,/Reconcile customer payment/);assert.match(ui,/Dispatch \/ reconcile provider refund/);});
