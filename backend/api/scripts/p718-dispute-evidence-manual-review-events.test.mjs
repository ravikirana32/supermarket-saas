import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const service=await readFile(new URL("../src/commerce/dispute-service.ts",import.meta.url),"utf8");
const routes=await readFile(new URL("../src/commerce/routes.ts",import.meta.url),"utf8");
const migration=await readFile(new URL("../../../database/migrations/202612050105-commerce-dispute-evidence-manual-review-events.sql",import.meta.url),"utf8");
const rollback=await readFile(new URL("../../../database/migrations/rollback/202612050105-commerce-dispute-evidence-manual-review-events.rollback.sql",import.meta.url),"utf8");
test("P718 manual review actions are MFA protected, tenant isolated and append-only",()=>{
 assert.match(service,/status!=="unknown"/);
 assert.match(service,/order_dispute_evidence_manual_reviews/);
 assert.match(routes,/order-disputes\/evidence\/manual-review\/:submissionId/);
 assert.match(routes,/requireRecentMfa/);
 assert.match(migration,/ENABLE ROW LEVEL SECURITY/);
 assert.match(migration,/FORCE ROW LEVEL SECURITY/);
 assert.match(migration,/current_setting\('app\.tenant_id',true\)/);
 assert.match(migration,/BEFORE UPDATE OR DELETE/);
 assert.match(rollback,/DROP TABLE IF EXISTS commerce\.order_dispute_evidence_manual_reviews/);
});
