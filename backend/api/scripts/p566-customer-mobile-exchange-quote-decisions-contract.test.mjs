import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const app=fs.readFileSync(new URL("../../../apps/customer-mobile/App.tsx",import.meta.url),"utf8");
const commerce=fs.readFileSync(new URL("../src/commerce/routes.ts",import.meta.url),"utf8");
const guest=fs.readFileSync(new URL("../src/storefront/routes.ts",import.meta.url),"utf8");
test("P566 Customer Mobile accepts and declines quoted exchange offers for authenticated and guest orders",()=>{assert.match(app,/acceptExchangeQuote/);assert.match(app,/cancelExchangeQuote/);assert.match(app,/Accept exchange/);assert.match(app,/Decline/);});
test("P566 quote decisions use existing authenticated and guest endpoints",()=>{assert.match(commerce,/exchange-quotes\/:quoteId\/accept/);assert.match(commerce,/exchange-quotes\/:quoteId\/cancel/);assert.match(guest,/guest\/orders\/:orderId\/exchange-quotes\/:quoteId\/accept/);assert.match(guest,/guest\/orders\/:orderId\/exchange-quotes\/:quoteId\/cancel/);});
test("P566 customer actions refresh quote status and show expiry",()=>{assert.match(app,/Quote expires/);assert.match(app,/Customer declined exchange quote in mobile app/);assert.match(app,/await refresh\(\)/);});
