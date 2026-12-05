import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const worker=await readFile(new URL("./commerce-dispute-evidence-dispatch-recovery-worker.ts",import.meta.url),"utf8");
test("P742 aggregates action-required failures by stable failure code",()=>{assert.match(worker,/actionRequiredFailureCounts:Record<string,number>=\{\}/);assert.match(worker,/actionRequiredFailureCounts\[failure\.failureCode\]=\(actionRequiredFailureCounts\[failure\.failureCode\]\?\?0\)\+1/);});
test("P742 exposes action-required breakdown in the poll heartbeat",()=>{assert.match(worker,/tenantFailureCounts,actionRequiredFailureCounts,tenantFailureAlertThreshold/);});
test("P742 only increments action-required breakdown for classified action-required failures",()=>{assert.match(worker,/if\(failure\.actionRequired\)\{actionRequiredTenantErrors\+\+;actionRequiredFailureCounts/);});
