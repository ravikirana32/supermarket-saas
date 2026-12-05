import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const routes=await readFile(new URL("../src/platform/routes.ts",import.meta.url),"utf8");
const migration=await readFile(new URL("../../../database/migrations/202612050114-commerce-dispute-recovery-incident-management-permission.sql",import.meta.url),"utf8");
test("P749 acknowledgement and resolution require MFA and platform manage permission",()=>{assert.match(routes,/incidents\/:incidentId\/acknowledge', requireRecentMfa, requirePlatformPermission\('platform\.commerce\.dispute_recovery\.incidents\.manage'\)/);assert.match(routes,/incidents\/:incidentId\/resolve', requireRecentMfa, requirePlatformPermission\('platform\.commerce\.dispute_recovery\.incidents\.manage'\)/);});
test("P749 requires reason and guards lifecycle transitions",()=>{assert.match(routes,/reason:z\.string\(\)\.trim\(\)\.min\(8\)\.max\(500\)/);assert.match(routes,/status IN \('open','acknowledged'\)/);});
test("P749 writes audit events for both operator actions",()=>{assert.match(routes,/incident\.acknowledged/);assert.match(routes,/incident\.resolved/);});
test("P749 provisions the manage permission to operations and security roles",()=>{assert.match(migration,/platform\.commerce\.dispute_recovery\.incidents\.manage/);assert.match(migration,/platform_operations','platform_security/);});
