import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const worker=await readFile(new URL("./commerce-dispute-evidence-dispatch-recovery-worker.ts",import.meta.url),"utf8");
test("P710 recovery worker emits a heartbeat even when no stale dispatches are found",()=>{
 assert.match(worker,/processedAt:new Date\(\)\.toISOString\(\)/);
 assert.match(worker,/pollIntervalMs:pollMs/);
 assert.match(worker,/process\.stdout\.write\(JSON\.stringify\(\{worker:"commerce-dispute-evidence-dispatch-recovery",\.\.\.summary\}\)/);
 assert.doesNotMatch(worker,/if\(scanned\|\|tenantErrors\)process\.stdout/);
});
