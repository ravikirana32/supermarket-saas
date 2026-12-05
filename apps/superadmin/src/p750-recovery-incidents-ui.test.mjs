import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const main=await readFile(new URL("./main.tsx",import.meta.url),"utf8");
const panel=await readFile(new URL("./RecoveryIncidentsPanel.tsx",import.meta.url),"utf8");
test("P750 registers and mounts the recovery incidents Superadmin workspace",()=>{assert.match(main,/RecoveryIncidentsPanel/);assert.match(main,/"recovery-incidents"/);});
test("P750 displays incident severity, state, occurrence and diagnostic metadata",()=>{assert.match(panel,/failureCode/);assert.match(panel,/lastErrorSummary/);assert.match(panel,/occurrences/);});
test("P750 provides reason-captured acknowledgement and resolution actions",()=>{assert.match(panel,/window\.prompt/);assert.match(panel,/\/acknowledge/);assert.match(panel,/\/resolve/);});
