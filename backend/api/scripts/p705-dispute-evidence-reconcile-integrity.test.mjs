import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const service=await readFile(new URL("../src/commerce/dispute-provider-evidence-service.ts",import.meta.url),"utf8");
test("P705 quarantines corrupt persisted snapshots before provider reconciliation",()=>{
 const select=service.indexOf('s.request_snapshot AS "requestSnapshot"');
 const guard=service.indexOf("snapshotFingerprint(row.requestSnapshot)");
 const lookup=service.indexOf("lookupEvidenceSubmissionAtProvider(claim.adapter");
 assert.ok(select>=0&&guard>select&&lookup>guard);
 assert.match(service,/manualReviewRequired:true/);
 assert.match(service,/COMMERCE_DISPUTE_EVIDENCE_REQUEST_SNAPSHOT_INTEGRITY_FAILED/);
});
