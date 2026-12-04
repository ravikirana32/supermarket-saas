import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const app=fs.readFileSync(new URL("../../../apps/customer-mobile/App.tsx",import.meta.url),"utf8");
test("P582 successful selected return submission refreshes the order detail and request history",()=>{assert.match(app,/setReturnRequestLines\(\[\]\);await loadOrders\(\);if\(selectedReturnLines\)await openOrder\(orderId\)/);});
test("P582 in-progress cancellation path remains on the order list while selected returns refresh detail",()=>{assert.match(app,/if\(selectedReturnLines\)await openOrder\(orderId\)/);assert.match(app,/Request cancellation/);});
