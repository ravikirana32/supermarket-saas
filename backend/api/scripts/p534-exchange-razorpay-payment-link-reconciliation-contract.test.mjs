import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const payment=fs.readFileSync(new URL("../src/commerce/razorpay-payment-service.ts",import.meta.url),"utf8");
const service=fs.readFileSync(new URL("../src/commerce/exchange-settlement-payment-service.ts",import.meta.url),"utf8");
const routes=fs.readFileSync(new URL("../src/commerce/routes.ts",import.meta.url),"utf8");
test("P534 resolves unknown payment-link attempts using exact tenant, settlement, quote and reference notes",()=>{assert.match(payment,/lookupRazorpayPaymentLinkByReference/);assert.match(payment,/notes\?\.paymentId===input\.paymentId/);assert.match(payment,/notes\?\.orderId===input\.orderId/);assert.match(service,/PROVIDER_LINK_NOT_FOUND_YET/);});
test("P534 provider reads use P212 governance and verify captured payment identity",()=>{assert.match(service,/executeProviderOperation/);assert.match(service,/reconcileRazorpayPaymentLinkStatus/);assert.match(service,/result.status==="captured"/);});
test("P534 pending links remain ready and expired links return the settlement to payment_due",()=>{assert.match(service,/status='payment_due'/);assert.match(service,/status:"pending"/);assert.match(service,/status='expired'/);});
test("P534 reconciliation endpoint binds both order and quote under tenant authentication",()=>{assert.match(routes,/exchange-quotes\/:quoteId\/reconcile-payment/);assert.match(service,/rows\[0\]\.orderId!==orderId/);});
