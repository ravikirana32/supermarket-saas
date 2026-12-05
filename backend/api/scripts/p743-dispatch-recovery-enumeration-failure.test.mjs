import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const worker=await readFile(new URL("./commerce-dispute-evidence-dispatch-recovery-worker.ts",import.meta.url),"utf8");
test("P743 classifies tenant enumeration failures for the heartbeat",()=>{assert.match(worker,/const tenantEnumerationFailure=tenantEnumerationError\?classifyWorkerFailure\(new Error\(tenantEnumerationError\)\):null/);assert.match(worker,/tenantEnumerationFailed:Boolean\(tenantEnumerationError\),tenantEnumerationError,tenantEnumerationFailure/);});
test("P743 promotes action-required enumeration failures to critical severity",()=>{assert.match(worker,/actionRequiredTenantErrors>0\|\|tenantEnumerationFailure\?\.actionRequired\?"critical"/);});
test("P743 preserves the existing tenant-failure warning threshold",()=>{assert.match(worker,/tenantErrors>=tenantFailureAlertThreshold\?"warning":"healthy"/);});
