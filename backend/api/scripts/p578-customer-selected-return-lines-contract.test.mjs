import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const app=fs.readFileSync(new URL("../../../apps/customer-mobile/App.tsx",import.meta.url),"utf8");
const routes=fs.readFileSync(new URL("../src/commerce/routes.ts",import.meta.url),"utf8");
const guest=fs.readFileSync(new URL("../src/storefront/routes.ts",import.meta.url),"utf8");
test("P578 customer mobile return form submits selected line IDs and quantities",()=>{assert.match(app,/Request a return/);assert.match(app,/Submit return request/);assert.match(app,/returnLines:selectedReturnLines\.map/);});
test("P578 return selections are bounded by server-computed remaining quantities",()=>{assert.match(app,/Number\(x\.quantity\)>Number\(x\.remainingQuantity\)/);assert.match(app,/detail\.returnableLines\?\?\[\]/);assert.match(app,/Number\(l\.remainingQuantity\)>0/);});
test("P578 authenticated and guest routes accept selected return lines",()=>{assert.match(routes,/returnLines:z\.array\(z\.object\(\{orderLineId:z\.string\(\)\.uuid\(\),quantity:z\.string\(\)/);assert.match(guest,/returnLines:z\.array\(z\.object\(\{orderLineId:z\.string\(\)\.uuid\(\),quantity:z\.string\(\)/);});
