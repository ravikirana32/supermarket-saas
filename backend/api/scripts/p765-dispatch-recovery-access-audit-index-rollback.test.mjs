import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const migration=await readFile(new URL("../../../database/migrations/202612050121-commerce-dispute-recovery-access-audit-index.sql",import.meta.url),"utf8");
const rollback=await readFile(new URL("../../../database/migrations/rollback/202612050121-commerce-dispute-recovery-access-audit-index.rollback.sql",import.meta.url),"utf8");
test("P765 recovery audit index migration creates the deterministic chronology index",()=>{assert.match(migration,/CREATE INDEX commerce_worker_recovery_access_audit_created_idx/);assert.match(migration,/created_at DESC,id DESC/);});
test("P765 rollback removes only the P761 chronology index",()=>{assert.match(rollback,/DROP INDEX IF EXISTS commerce_worker_recovery_access_audit_created_idx/);assert.doesNotMatch(rollback,/DROP TABLE|DELETE FROM/);});
