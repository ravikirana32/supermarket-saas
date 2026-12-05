import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const routes=await readFile(new URL("../src/platform/routes.ts",import.meta.url),"utf8");
test("P761 exposes permission-protected recovery access audit history",()=>{
 assert.match(routes,/dispute-recovery\/access-audit/);
 assert.match(routes,/platform\.commerce\.dispute_recovery\.incidents\.read/);
 assert.match(routes,/commerce_worker_recovery_access_audit/);
});
test("P761 bounds audit history filters and pagination",()=>{
 assert.match(routes,/days:z\.coerce\.number\(\)\.int\(\)\.min\(1\)\.max\(365\)/);
 assert.match(routes,/limit:z\.coerce\.number\(\)\.int\(\)\.min\(1\)\.max\(200\)/);
 assert.match(routes,/offset:z\.coerce\.number\(\)\.int\(\)\.min\(0\)\.max\(10000\)/);
 assert.match(routes,/ORDER BY created_at DESC,id DESC LIMIT :limit OFFSET :offset/);
});
test("P761 records access to the audit history itself",()=>{
 assert.match(routes,/auditRecoveryRead\(req,'access_audit_list'/);
});
