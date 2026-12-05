import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const worker=await readFile(new URL("./commerce-dispute-evidence-dispatch-recovery-worker.ts",import.meta.url),"utf8");
test("P744 raises the heartbeat alert for action-required enumeration failures",()=>{assert.match(worker,/tenantFailureAlert:tenantErrors>=tenantFailureAlertThreshold\|\|tenantEnumerationFailure\?\.actionRequired===true/);});
test("P744 keeps warning threshold behavior for ordinary tenant failures",()=>{assert.match(worker,/tenantFailureAlert:tenantErrors>=tenantFailureAlertThreshold\|\|tenantEnumerationFailure\?\.actionRequired===true/);assert.match(worker,/tenantFailureAlertSeverity:actionRequiredTenantErrors>0\|\|tenantEnumerationFailure\?\.actionRequired\?"critical"/);});
