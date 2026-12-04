import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const app=fs.readFileSync(new URL("../../../apps/customer-mobile/App.tsx",import.meta.url),"utf8");
test("P583 distinguishes unavailable return history from a confirmed empty history",()=>{assert.match(app,/returnRequests:any\[\]\|null=null/);assert.match(app,/Array\.isArray\(detail\.returnRequests\)/);assert.match(app,/Return request history is temporarily unavailable/);assert.match(app,/No return or cancellation requests for this order/);});
test("P583 authenticated and guest return history failures do not become empty results",()=>{assert.match(app,/try\{returnRequests=isGuest\?await guestReq/);assert.match(app,/cancellation-requests/);});
