import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const app=await readFile(new URL('../apps/customer-mobile/App.tsx',import.meta.url),'utf8');
const service=await readFile(new URL('../backend/api/src/loyalty/service.ts',import.meta.url),'utf8');
test('customer mobile exposes store-scoped loyalty balance, ledger and redemption estimate',()=>{
 assert.match(app,/commerce\/customer\/loyalty\?storeId=/);
 assert.match(app,/commerce\/customer\/loyalty\/redemption-quote\?storeId=/);
 assert.match(app,/Points activity/);
 assert.match(app,/Estimate redemption value/);
 assert.match(service,/getCustomerLoyaltyRedemptionQuote/);
 assert.match(service,/discountMinor:.*availablePoints/s);
});
test('mobile loyalty access is limited to signed-in customer sessions',()=>{
 assert.match(app,/if\(!token\|\|!store\?\.storeId\)/);
 assert.match(app,/if\(v==='profile'&&token\)/);
});
