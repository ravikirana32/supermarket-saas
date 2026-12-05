import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const worker=await readFile(new URL("./commerce-dispute-evidence-dispatch-recovery-worker.ts",import.meta.url),"utf8");
test("P741 counts action-required tenant failures independently",()=>{assert.match(worker,/actionRequiredTenantErrors=0/);assert.match(worker,/if\(failure\.actionRequired\)actionRequiredTenantErrors\+\+/);});
test("P741 prioritizes integrity/action-required incidents as critical",()=>{assert.match(worker,/tenantFailureAlertSeverity:actionRequiredTenantErrors>0\?"critical":tenantErrors>=tenantFailureAlertThreshold\?"warning":"healthy"/);});
test("P741 preserves threshold alert and per-code counters",()=>{assert.match(worker,/tenantFailureAlert:tenantErrors>=tenantFailureAlertThreshold/);assert.match(worker,/tenantFailureCounts,tenantFailureAlertThreshold/);});
