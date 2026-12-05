import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const service=await readFile(new URL("../src/commerce/dispute-provider-evidence-service.ts",import.meta.url),"utf8");
test("P702 hashes the canonical database-returned snapshot before provider I/O",()=>{
 const returning=service.indexOf('RETURNING id,request_snapshot AS "requestSnapshot"');
 const providerCall=service.indexOf("submitEvidenceToProvider(claim.adapter");
 assert.ok(returning>=0&&providerCall>returning);
 assert.match(service,/Object\.keys\(v\)\.sort\(\)/);
 assert.match(service,/snapshotFingerprint\(claim\.requestSnapshot\)!==claim\.requestSnapshotSha256/);
 assert.match(service,/COMMERCE_DISPUTE_EVIDENCE_REQUEST_SNAPSHOT_INTEGRITY_FAILED/);
});
