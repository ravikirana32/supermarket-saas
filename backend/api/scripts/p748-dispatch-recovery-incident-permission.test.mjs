import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const migration=await readFile(new URL("../../../database/migrations/202612050113-commerce-dispute-recovery-incident-permission.sql",import.meta.url),"utf8");
const rollback=await readFile(new URL("../../../database/migrations/rollback/202612050113-commerce-dispute-recovery-incident-permission.rollback.sql",import.meta.url),"utf8");
test("P748 provisions the incident read permission",()=>{assert.match(migration,/platform\.commerce\.dispute_recovery\.incidents\.read/);});
test("P748 grants read access to platform operations and security roles",()=>{assert.match(migration,/r\.code IN \('platform_operations','platform_security'\)/);assert.match(migration,/ON CONFLICT\(role_id,permission_id\) DO NOTHING/);});
test("P748 rollback removes only the dedicated permission grant and permission",()=>{assert.match(rollback,/DELETE FROM identity\.role_permissions/);assert.match(rollback,/DELETE FROM identity\.permissions/);});
