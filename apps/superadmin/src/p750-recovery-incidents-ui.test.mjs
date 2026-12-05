import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const main=await readFile(new URL("./main.tsx",import.meta.url),"utf8");
const panel=await readFile(new URL("./RecoveryIncidentsPanel.tsx",import.meta.url),"utf8");
test("P750 registers and mounts the recovery incidents Superadmin workspace",()=>{assert.match(main,/RecoveryIncidentsPanel/);assert.match(main,/"recovery-incidents"/);});
test("P750 displays incident severity, state, occurrence and diagnostic metadata",()=>{assert.match(panel,/failureCode/);assert.match(panel,/lastErrorSummary/);assert.match(panel,/occurrences/);});
test("P750 provides reason-captured acknowledgement and resolution actions",()=>{assert.match(panel,/window\.prompt/);assert.match(panel,/\/acknowledge/);assert.match(panel,/\/resolve/);});

test("P762 Superadmin recovery workspace can load and display access-audit history",()=>{
 assert.match(panel,/loadAccessAudit/);
 assert.match(panel,/access-audit\?days=30&limit=100/);
 assert.match(panel,/Recovery access audit/);
 assert.match(panel,/actorUserId/);
});

test("P763 Superadmin recovery audit supports actor/action filters and bounded paging",()=>{
 assert.match(panel,/auditActor/);
 assert.match(panel,/auditAction/);
 assert.match(panel,/Apply audit filters/);
 assert.match(panel,/auditOffset\+100/);
 assert.match(panel,/auditTotal/);
});

test("P764 audit workspace remains available when a filtered query returns zero entries",()=>{
 assert.match(panel,/auditLoaded/);
 assert.match(panel,/setAuditLoaded\(true\)/);
 assert.match(panel,/\{auditLoaded&&/);
});
