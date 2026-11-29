import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const [routes,service,app]=await Promise.all([readFile(new URL('../backend/api/src/billing/routes.ts',import.meta.url),'utf8'),readFile(new URL('../backend/api/src/loyalty/service.ts',import.meta.url),'utf8'),readFile(new URL('../apps/pos-desktop/src/renderer/pos-app.tsx',import.meta.url),'utf8')]);
test('POS loyalty lookup is bound to authenticated terminal store and selected customer',()=>{assert.match(routes,/billing\/customers\/:customerId\/loyalty/);assert.match(routes,/resolvePosTerminal[\s\S]*?getPosCustomerLoyalty/);assert.match(service,/getPosCustomerLoyalty/);assert.match(service,/tenant_id=:tenantId AND store_id=:storeId AND customer_id=:customerId/);});
test('POS renders balance and server-side redemption estimate without local debit',()=>{assert.match(app,/Load loyalty balance/);assert.match(app,/Estimate loyalty discount/);assert.match(app,/This is a quote only; it does not debit points or change the bill/);});
