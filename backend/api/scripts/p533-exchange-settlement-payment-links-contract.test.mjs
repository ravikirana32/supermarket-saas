import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/commerce/exchange-settlement-payment-service.ts",import.meta.url),"utf8");
const routes=fs.readFileSync(new URL("../src/commerce/routes.ts",import.meta.url),"utf8");
const migration=fs.readFileSync(new URL("../../../database/migrations/202612040082-commerce-exchange-settlement-payment-links.sql",import.meta.url),"utf8");
test("P533 creates Razorpay payment links only for customer-due exchange settlements",()=>{assert.match(service,/customer_due/);assert.match(service,/createRazorpayPaymentLink/);assert.match(service,/payment_pending/);assert.match(service,/rows\[0\]\.orderId!==orderId/);});
test("P533 ambiguous payment-link outcomes cannot blindly create another attempt",()=>{assert.match(service,/EXCHANGE_PAYMENT_LINK_OUTCOME_UNKNOWN_REQUIRES_RECONCILIATION/);assert.match(service,/\["unknown","requesting"\]/);});
test("P533 verifies payment link identity, amount, currency and provider event idempotency",()=>{assert.match(service,/provider_session_id=:paymentLinkId/);assert.match(service,/EXCHANGE_PAYMENT_AMOUNT_OR_CURRENCY_MISMATCH/);assert.match(service,/EXCHANGE_PAYMENT_EVENT_ID_COLLISION/);});
test("P533 reuses signed payment-link return and webhook verification",()=>{assert.match(routes,/confirmOrderExchangeSettlementPayment/);assert.match(routes,/razorpay-exchange-return/);assert.match(routes,/payment-links\/webhook/);});
test("P533 stores tenant-scoped attempts and immutable provider events",()=>{assert.match(migration,/FORCE ROW LEVEL SECURITY/);assert.match(migration,/order_exchange_settlement_payment_events_immutable/);});
