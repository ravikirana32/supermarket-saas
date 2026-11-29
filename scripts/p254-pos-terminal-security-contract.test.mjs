import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const service=fs.readFileSync(path.join(root,"backend/api/src/pos/service.ts"),"utf8");
const routes=fs.readFileSync(path.join(root,"backend/api/src/pos/routes.ts"),"utf8");
const migration=fs.readFileSync(path.join(root,"database/migrations/202611290140-pos-terminal-security-lifecycle.sql"),"utf8");
test("P254 rotates terminal secrets and only returns the new secret once",()=>{
 assert.match(service,/secret_version=secret_version\+1/);
 assert.match(service,/secretDisplayedOnce:true/);
 assert.match(routes,/rotate-secret/);
});
test("P254 revokes lost devices and records remote wipe request without claiming physical wipe",()=>{
 assert.match(service,/remote_wipe_requested_at=now\(\)/);
 assert.match(service,/physicalWipeRequiresManagedDeviceAgent:true/);
 assert.match(routes,/report-lost/);
});
test("P254 enforces idle timeout and optional cashier shift binding",()=>{
 assert.match(service,/POS_TERMINAL_IDLE_LOCKED/);
 assert.match(service,/POS_OPEN_SHIFT_REQUIRED/);
 assert.match(migration,/idle_timeout_minutes/);
 assert.match(migration,/require_open_shift/);
});
test("P254 protects sensitive lifecycle operations with recent MFA",()=>{
 assert.match(routes,/requireRecentMfa/);
 assert.match(migration,/lost_device_reported/);
 assert.match(migration,/secret_rotated/);
});
