import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const service=fs.readFileSync(new URL("../backend/api/src/loyalty/service.ts",import.meta.url),"utf8");
const routes=fs.readFileSync(new URL("../backend/api/src/loyalty/routes.ts",import.meta.url),"utf8");
const mobile=fs.readFileSync(new URL("../apps/customer-mobile/App.tsx",import.meta.url),"utf8");
test("P388 wallet is tenant/customer scoped and keeps balances per store",()=>{assert.match(service,/getCustomerLoyaltyWallet\(tenantId:string,userId:string\)/);assert.match(service,/WHERE tenant_id=:tenantId AND user_id=:userId AND status='active'/);assert.match(service,/pointsAreStoreSpecific:true/);assert.match(service,/redemptionNote:/);});
test("P388 wallet includes active store programmes, expiry and ledger",()=>{assert.match(service,/FROM commerce\.loyalty_programs p JOIN store\.stores/);assert.match(service,/expiring_points/);assert.match(service,/FROM commerce\.loyalty_ledger l JOIN store\.stores/);});
test("P388 exposes authenticated wallet API and mobile view",()=>{assert.match(routes,/commerce\/customer\/loyalty\/wallet/);assert.match(mobile,/View all store loyalty balances/);assert.match(mobile,/loyaltyWallet\.stores/);});
