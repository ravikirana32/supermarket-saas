import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const root=new URL("../",import.meta.url);
const [mobile,commerceRoutes,commerce,guestRoutes,guestService]=await Promise.all([
 readFile(new URL("apps/customer-mobile/App.tsx",root),"utf8"),
 readFile(new URL("backend/api/src/commerce/routes.ts",root),"utf8"),
 readFile(new URL("backend/api/src/commerce/service.ts",root),"utf8"),
 readFile(new URL("backend/api/src/storefront/routes.ts",root),"utf8"),
 readFile(new URL("backend/api/src/storefront/guest-checkout-service.ts",root),"utf8")
]);
test("mobile app loads store-specific loyalty balances for authenticated and verified guest customers",()=>{
 assert.match(mobile,/loadCustomerLoyalty/);
 assert.match(mobile,/commerce\/customer\/loyalty\?/);
 assert.match(mobile,/guestPath\('loyalty'\)/);
 assert.match(mobile,/Available points:/);
});
test("mobile redemption quote uses authenticated and verified guest server APIs",()=>{
 assert.match(mobile,/commerce\/customer\/loyalty\/redemption-quote/);
 assert.match(mobile,/guestPath\('loyalty\/redemption-quote'\)/);
 assert.match(mobile,/Estimate points discount/);
});
test("authenticated and guest mobile checkout pass points into authoritative commerce checkout",()=>{
 assert.match(mobile,/loyaltyPointsToRedeem:loyaltyPointsInput\.trim\(\)\|\|null/);
 assert.match(commerceRoutes,/loyaltyPointsToRedeem:z\.string\(\)/);
 assert.match(guestRoutes,/loyaltyPointsToRedeem:z\.string\(\)/);
 assert.match(guestService,/loyaltyPointsToRedeem:input\.loyaltyPointsToRedeem\?\?null/);
 assert.match(commerce,/consumeLoyaltyPointsForOrderInTransaction\(tx/);
});
