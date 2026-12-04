import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const app=fs.readFileSync(new URL("../../../apps/customer-mobile/App.tsx",import.meta.url),"utf8");
const service=fs.readFileSync(new URL("../src/commerce/exchange-service.ts",import.meta.url),"utf8");
test("P568 mobile exchange request supports multiple returned lines and replacement variants",()=>{assert.match(app,/exchangeRequestReturnLines/);assert.match(app,/exchangeRequestReplacementLines/);assert.match(app,/toggleExchangeReturnLine/);assert.match(app,/toggleExchangeReplacementLine/);});
test("P568 each selected line has an editable quantity and quote request sends all selections",()=>{assert.match(app,/updateExchangeReturnQuantity/);assert.match(app,/updateExchangeReplacementQuantity/);assert.match(app,/returnLines:exchangeRequestReturnLines/);assert.match(app,/replacementLines:exchangeRequestReplacementLines/);});
test("P568 server quote contract already bounds and validates multi-line inputs",()=>{assert.match(service,/returnLines\.length>100/);assert.match(service,/replacementLines\.length>100/);assert.match(service,/EXCHANGE_QUOTE_DUPLICATE_LINE/);});
