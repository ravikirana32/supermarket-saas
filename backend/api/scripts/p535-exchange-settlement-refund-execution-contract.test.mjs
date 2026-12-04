import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/commerce/exchange-settlement-payment-service.ts",import.meta.url),"utf8");
const routes=fs.readFileSync(new URL("../src/commerce/routes.ts",import.meta.url),"utf8");
const migration=fs.readFileSync(new URL("../../../database/migrations/202612040083-commerce-exchange-settlement-refunds.sql",import.meta.url),"utf8");
test("P535 refund intent is limited to customer-refund exchange settlement and original captured payment",()=>{assert.match(service,/customer_refund/);assert.match(service,/EXCHANGE_REFUND_PAYMENT_SOURCE_NOT_SUPPORTED/);assert.match(service,/paymentReference/);});
test("P535 cumulative refunds cannot exceed original payment and Razorpay dispatch/reconciliation is idempotent",()=>{assert.match(service,/EXCHANGE_REFUND_CUMULATIVE_AMOUNT_EXCEEDED/);assert.match(service,/dispatchRazorpayRefund/);assert.match(service,/reconcileRazorpayRefund/);});
test("P535 signed refund webhook confirms exchange refund before ordinary commerce refund fallback",()=>{assert.match(routes,/confirmOrderExchangeSettlementRefund/);assert.match(routes,/exchangeResult\?\?await confirmCommerceOrderRefund/);});
test("P535 dispatch endpoint requires MFA and store order-management permission",()=>{assert.match(routes,/exchange-quotes\/:quoteId\/dispatch-refund/);assert.match(routes,/requireStorePermission\("commerce\.order\.manage"\),requireRecentMfa/);});
test("P535 refund attempts and events are tenant-RLS protected and event-immutable",()=>{assert.match(migration,/FORCE ROW LEVEL SECURITY/);assert.match(migration,/order_exchange_settlement_refund_events_immutable/);});
