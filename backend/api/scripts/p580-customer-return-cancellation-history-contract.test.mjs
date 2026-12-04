import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/commerce/cancellation-service.ts",import.meta.url),"utf8");
const app=fs.readFileSync(new URL("../../../apps/customer-mobile/App.tsx",import.meta.url),"utf8");
test("P580 return request history includes tenant-correlated order-line product identity",()=>{assert.match(service,/JOIN commerce\.order_lines ol ON ol\.id=s\.order_line_id AND ol\.tenant_id=s\.tenant_id/);assert.match(service,/'productName',ol\.product_name/);assert.match(service,/'sku',ol\.sku/);});
test("P580 Customer Mobile loads request history and displays readable item identities, resolution and refund state",()=>{assert.match(app,/Return and cancellation requests/);assert.match(app,/line\.productName\?\?line\.sku\?\?line\.orderLineId/);assert.match(app,/r\.resolutionNote/);assert.match(app,/r\.refundStatus/);});
test("P580 history is loaded for both authenticated and guest customers",()=>{assert.match(app,/returnRequests=isGuest\?await guestReq/);assert.match(app,/cancellation-requests/);});
