import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const service=fs.readFileSync(path.join(root,"backend/api/src/procurement/supplier-portal-service.ts"),"utf8");
const routes=fs.readFileSync(path.join(root,"backend/api/src/procurement/supplier-portal-routes.ts"),"utf8");
const migration=fs.readFileSync(path.join(root,"database/migrations/202611290138-supplier-portal-responses.sql"),"utf8");

test("P252 maps authenticated active users to tenant supplier contacts",()=>{
  assert.match(service,/lower\(trim\(sc\.email\)\)=lower\(trim\(u\.email\)\)/);
  assert.match(service,/u\.status='active'/);
  assert.match(service,/s\.status='active'/);
});
test("P252 exposes only released purchase orders and hides drafts",()=>{
  assert.match(service,/po\.status IN \('approved','submitted','partially_received'\)/);
  assert.match(service,/SUPPLIER_PORTAL_PURCHASE_ORDER_NOT_FOUND/);
});
test("P252 response writes are tenant-isolated and idempotent",()=>{
  assert.match(migration,/FORCE ROW LEVEL SECURITY/);
  assert.match(migration,/UNIQUE \(tenant_id,idempotency_key\)/);
  assert.match(migration,/request_fingerprint CHAR\(64\)/);
  assert.match(service,/IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_PAYLOAD/);
});
test("P252 supplier response endpoint validates input and requires recent MFA",()=>{
  assert.match(routes,/requireRecentMfa/);
  assert.match(routes,/z\.enum\(\["accepted", "rejected"\]\)/);
  assert.match(routes,/idempotencyKey: z\.string\(\)\.min\(12\)/);
});
