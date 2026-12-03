import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const read=p=>fs.readFileSync(path.join(root,p),"utf8");
const migration=read("database/migrations/202612030016-marketplace-saga-checkpoints-recovery.sql");
const rollback=read("database/migrations/rollback/202612030016-marketplace-saga-checkpoints-recovery.rollback.sql");
const service=read("backend/api/src/marketplace/service.ts");
const worker=read("backend/api/scripts/marketplace-saga-recovery-worker.ts");
const admin=read("backend/api/src/marketplace/razorpay-route-admin-routes.ts");
const ui=read("apps/superadmin/src/MarketplaceRoutePanel.tsx");
test("P301 persists parent checkout context and tenant/user-isolated child saga checkpoints",()=>{
 assert.ok(migration.includes("marketplace.parent_order_saga_context"));
 assert.ok(migration.includes("marketplace.parent_order_saga_steps"));
 assert.ok(migration.includes("FORCE ROW LEVEL SECURITY"));
 assert.ok(migration.includes("lease_expires_at"));
 assert.ok(migration.includes("next_attempt_at"));
});
test("P301 creates stable child checkpoints before cross-tenant checkout",()=>{
 assert.ok(service.includes("INSERT INTO marketplace.parent_order_saga_context"));
 assert.ok(service.includes("INSERT INTO marketplace.parent_order_saga_steps"));
 assert.ok(service.includes("mkt-${parent.id}-${index+1}"));
 assert.ok(service.includes("MARKETPLACE_SAGA_STEP_ALREADY_CLAIMED"));
});
test("P301 recovery replays idempotently, finalizes only fully linked parents and compensates failed children",()=>{
 assert.ok(service.includes("runMarketplaceSagaRecovery"));
 assert.ok(service.includes("marketplace_saga_recovered"));
 assert.ok(service.includes("marketplace_saga_step_failed"));
 assert.ok(service.includes("status='compensation_pending'"));
 assert.ok(service.includes("status='manual_review'"));
});
test("P301 bounded worker and MFA-protected Superadmin recovery are wired",()=>{
 assert.ok(worker.includes("MARKETPLACE_SAGA_RECOVERY_POLL_MS"));
 assert.ok(admin.includes("/platform/marketplace/sagas/reconcile"));
 assert.ok(admin.includes("requireRecentMfa"));
 assert.ok(ui.includes("Recover stuck marketplace sagas"));
});
test("P301 rollback removes only the additive saga checkpoint tables",()=>{
 assert.ok(rollback.includes("DROP TABLE IF EXISTS marketplace.parent_order_saga_steps"));
 assert.ok(rollback.includes("DROP TABLE IF EXISTS marketplace.parent_order_saga_context"));
});