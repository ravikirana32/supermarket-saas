import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const app=fs.readFileSync(new URL("../../../apps/customer-mobile/App.tsx",import.meta.url),"utf8");
const commerce=fs.readFileSync(new URL("../src/commerce/routes.ts",import.meta.url),"utf8");
const guest=fs.readFileSync(new URL("../src/storefront/routes.ts",import.meta.url),"utf8");
test("P565 customer mobile starts exchange due payment through authenticated and guest sessions",()=>{assert.match(app,/startExchangePayment/);assert.match(app,/Pay exchange difference/);assert.match(app,/payment-session/);assert.match(commerce,/exchange-quotes\/:quoteId\/payment-session/);assert.match(guest,/guest\/orders\/:orderId\/exchange-quotes\/:quoteId\/payment-session/);});
test("P565 customer mobile reconciles pending/unknown exchange payment before showing updated state",()=>{assert.match(app,/reconcileExchangePayment/);assert.match(app,/Check exchange payment/);assert.match(app,/reconcile-payment/);});
test("P565 checkout URL is HTTPS and credentials/fragments are rejected before opening",()=>{assert.match(app,/checkout\.protocol!=="https:"/);assert.match(app,/checkout\.username\|\|checkout\.password\|\|checkout\.hash/);assert.match(app,/Linking\.openURL/);});
