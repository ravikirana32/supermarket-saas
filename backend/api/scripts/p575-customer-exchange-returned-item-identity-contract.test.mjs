import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/commerce/exchange-service.ts",import.meta.url),"utf8");
const app=fs.readFileSync(new URL("../../../apps/customer-mobile/App.tsx",import.meta.url),"utf8");
test("P575 exchange quote API enriches returned lines with tenant-correlated product identity",()=>{assert.match(service,/JOIN commerce\.order_lines ol ON ol\.id=l\.order_line_id AND ol\.tenant_id=l\.tenant_id/);assert.match(service,/'productName',ol\.product_name/);assert.match(service,/'sku',ol\.sku/);assert.match(service,/'lineNumber',ol\.line_number/);});
test("P575 Customer Mobile displays returned product name or SKU rather than exposing only an internal line UUID",()=>{assert.match(app,/line\.productName\?\?line\.sku\?\?line\.orderLineId/);});
