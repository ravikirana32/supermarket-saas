import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";

const worker = await readFile(new URL("./commerce-dispute-evidence-dispatch-recovery-worker.ts", import.meta.url), "utf8");

test("P740 exposes a bounded, configurable tenant failure alert threshold", () => {
  assert.match(worker, /COMMERCE_DISPUTE_EVIDENCE_DISPATCH_RECOVERY_TENANT_FAILURE_ALERT_THRESHOLD/);
  assert.match(worker, /tenantFailureAlertThreshold=bounded\(process\.env\.COMMERCE_DISPUTE_EVIDENCE_DISPATCH_RECOVERY_TENANT_FAILURE_ALERT_THRESHOLD,5,1,1000\)/);
  assert.match(worker, /tenantFailureAlertThreshold,tenantFailureAlert:tenantErrors>=tenantFailureAlertThreshold/);
});

test("P740 alert signal is poll-local and based on tenant errors, not failure-code cardinality", () => {
  assert.match(worker, /let scanned=0,batches=0,tenantErrors=0/);
  assert.match(worker, /tenantFailureCounts:Record<string,number>=\{\}/);
  assert.match(worker, /tenantErrors\+\+,const failure=classifyWorkerFailure\(error\)/);
  assert.doesNotMatch(worker, /tenantFailureAlert:.*Object\.keys\(tenantFailureCounts\)/);
});

test("P740 clamps threshold configuration to safe integer bounds", () => {
  assert.match(worker, /const bounded=\(v:string\|undefined,d:number,min:number,max:number\)/);
  assert.match(worker, /,5,1,1000\)/);
});
