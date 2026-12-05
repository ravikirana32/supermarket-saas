import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const worker=await readFile(new URL("./commerce-dispute-evidence-dispatch-recovery-worker.ts",import.meta.url),"utf8");
test("P735 restores durable cycle count with the tenant cursor",()=>{
 assert.match(worker,/last_tenant_id::text AS last_tenant_id,completed_cycles::text AS completed_cycles/);
 assert.match(worker,/completedCycles=Number\(rows\[0\]\.completed_cycles\?\?0\)/);
});
test("P735 exposes checkpoint health without disclosing tenant identifiers",()=>{
 assert.match(worker,/cursorPresent:tenantCursor!==null,completedCycles/);
 assert.doesNotMatch(worker,/tenantCursor,completedCycles/);
});
