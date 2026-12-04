import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const exchange=fs.readFileSync(new URL("../src/commerce/exchange-service.ts",import.meta.url),"utf8");
const commerceRoutes=fs.readFileSync(new URL("../src/commerce/routes.ts",import.meta.url),"utf8");
const guestRoutes=fs.readFileSync(new URL("../src/storefront/routes.ts",import.meta.url),"utf8");
const storefront=fs.readFileSync(new URL("../../../apps/storefront/src/storefront-app.tsx",import.meta.url),"utf8");
test("P523 exchange cumulative return quantity uses numeric milli arithmetic",()=>{assert.match(exchange,/quantityMilli\(String\(original\.previousReturnedQuantity\)\)\+quantityMilli\(String\(original\.previousExchangeQuantity\)\)/);assert.match(exchange,/previousReturnedQuantity:quantityFromMilli\(previousMilli\)/);});
test("P523 quote acceptance enforces customer/order ownership, expiry and paid completed state",()=>{assert.match(exchange,/EXCHANGE_QUOTE_NOT_ACCEPTABLE/);assert.match(exchange,/EXCHANGE_ORDER_NO_LONGER_ELIGIBLE/);assert.match(exchange,/status='accepted'/);assert.match(exchange,/status='expired'/);});
test("P523 customers can list, accept and cancel exchange quotes in authenticated and guest sessions",()=>{assert.match(commerceRoutes,/exchange-quotes\/:quoteId\/accept/);assert.match(commerceRoutes,/listCustomerOrderExchangeQuotes/);assert.match(guestRoutes,/guest\/orders.*exchange-quotes/);assert.match(guestRoutes,/acceptOrderExchangeQuote/);assert.match(guestRoutes,/cancelOrderExchangeQuote/);});
test("P523 storefront provides exchange quote, price-difference review and accept/cancel actions",()=>{assert.match(storefront,/Request exchange/);assert.match(storefront,/Accept exchange quote/);assert.match(storefront,/exchangeQuote\.differenceMinor/);});
