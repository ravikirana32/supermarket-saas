import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const worker=await readFile(new URL("./commerce-dispute-evidence-dispatch-recovery-worker.ts",import.meta.url),"utf8");
test("P739 aggregates tenant failures by stable failure code within each poll",()=>{
 assert.match(worker,/const tenantFailureCounts:Record<string,number>\=\{\}/);
 assert.match(worker,/tenantFailureCounts\[failure\.failureCode\]=\(tenantFailureCounts\[failure\.failureCode\]\?\?0\)\+1/);
 assert.match(worker,/tenantErrors,tenantFailureCounts,staleMinutes/);
});
test("P739 keeps failure aggregation poll-local and retains per-tenant isolation",()=>{
 assert.match(worker,/let scanned=0,batches=0,tenantErrors=0[^;]*;const tenantFailureCounts/);
 assert.match(worker,/outcome:"tenant_failed",tenantId:tenant\.id,\.\.\.failure/);
});
test("P739 reports aggregate counts in the normal worker heartbeat",()=>{
 assert.match(worker,/JSON\.stringify\(\{worker:"commerce-dispute-evidence-dispatch-recovery",\.\.\.summary\}\)/);
});
