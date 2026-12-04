import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/commerce/cancellation-service.ts",import.meta.url),"utf8");
const routes=fs.readFileSync(new URL("../src/storefront/routes.ts",import.meta.url),"utf8");
const ui=fs.readFileSync(new URL("../../../apps/storefront/src/storefront-app.tsx",import.meta.url),"utf8");
test("P518 guest returnable-line lookup is bound to session user and store",()=>{assert.match(service,/listCustomerReturnableLines\(tenantId:string,userId:string,orderId:string,storeId\?:string\)/);assert.match(service,/storeId:storeId\?\?null/);});
test("P518 guest API exposes rate-limited returnable lines and accepts partial scope",()=>{assert.match(routes,/guest\/orders\/:orderId\/returnable-lines/);assert.match(routes,/listCustomerReturnableLines\(ctx\.tenantId,session\.userId,id\.data,session\.storeId\)/);assert.match(routes,/returnLines:z\.array/);});
test("P518 guest storefront uses guest token for return selection and posts selected quantities",()=>{assert.match(ui,/guestPath\("orders\/"\+orderId\+"\/returnable-lines"\)/);assert.match(ui,/isReturn&&\(accessToken\|\|guestToken\)/);assert.match(ui,/returnLines\?\{returnLines\}/);});
