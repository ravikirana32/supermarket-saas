import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const migration=fs.readFileSync(path.join(root,"database/migrations/202611290148-customer-loyalty-foundation.sql"),"utf8");
const service=fs.readFileSync(path.join(root,"backend/api/src/loyalty/service.ts"),"utf8");
const routes=fs.readFileSync(path.join(root,"backend/api/src/loyalty/routes.ts"),"utf8");
const commerce=fs.readFileSync(path.join(root,"backend/api/src/commerce/service.ts"),"utf8");
const server=fs.readFileSync(path.join(root,"backend/api/src/server.ts"),"utf8");
const storefrontRoutes=fs.readFileSync(path.join(root,"backend/api/src/storefront/routes.ts"),"utf8");
const storefront=fs.readFileSync(path.join(root,"apps/storefront/src/storefront-app.tsx"),"utf8");
test("P268 creates tenant/store/customer scoped loyalty program, account and append-only ledger with forced RLS",()=>{
 for(const table of ["loyalty_programs","loyalty_accounts","loyalty_ledger"])assert.ok(migration.includes("CREATE TABLE commerce."+table));
 assert.equal((migration.match(/FORCE ROW LEVEL SECURITY/g)||[]).length,3);
 assert.ok(migration.includes("loyalty_ledger_append_only"));
 assert.ok(migration.includes("UNIQUE(tenant_id,store_id,idempotency_key)"));
});
test("P268 accrues rewards once only after a paid completed ecommerce order",()=>{
 assert.ok(service.includes("accrueLoyaltyForCompletedOrderInTransaction"));
 assert.ok(service.includes('orders[0].status!=="completed"'));
 assert.ok(service.includes('orders[0].payment_status!=="paid"'));
 assert.ok(service.includes('"order-completed:"+orderId'));
 assert.ok(service.includes("ON CONFLICT(tenant_id,store_id,idempotency_key) DO NOTHING"));
 assert.ok(commerce.includes("accrueLoyaltyForCompletedOrderInTransaction(tx,tenantId,storeId,orderId,o.customer_id)"));
});
test("P268 protects store programme configuration and manual points adjustments with MFA",()=>{
 assert.ok(routes.includes('requireStorePermission("storefront.manage")'));
 assert.ok(routes.includes("requireRecentMfa"));
 assert.ok(routes.includes("LOYALTY_BALANCE_OUT_OF_RANGE"));
 assert.ok(routes.includes("LOYALTY_BALANCE_WOULD_BE_NEGATIVE")||service.includes("LOYALTY_BALANCE_OUT_OF_RANGE"));
});
test("P268 exposes authenticated and verified-guest customer loyalty summaries in storefront",()=>{
 assert.ok(server.includes('app.use("/api", loyaltyRouter)'));
 assert.ok(storefrontRoutes.includes("/guest/loyalty"));
 assert.ok(storefront.includes("/commerce/customer/loyalty"));
 assert.ok(storefront.includes('guestPath("loyalty")'));
 assert.ok(storefront.includes("Store rewards"));
});
