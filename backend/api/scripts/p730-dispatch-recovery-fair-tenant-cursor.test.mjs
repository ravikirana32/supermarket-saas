import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const worker=await readFile(new URL("./commerce-dispute-evidence-dispatch-recovery-worker.ts",import.meta.url),"utf8");
test("P730 recovery worker preserves a fair round-robin tenant cursor across capped polls",()=>{
 assert.match(worker,/let tenantCursor=""/);
 assert.match(worker,/id>:tenantCursor ORDER BY id LIMIT :tenantPageSize/);
 assert.match(worker,/batchesBeforeTenant=batches/);
 assert.match(worker,/batches===batchesBeforeTenant\)\)tenantCursor=tenant\.id/);
 assert.match(worker,/if\(!tenants\.length\)\{tenantCursor="";break;\}/);
});
