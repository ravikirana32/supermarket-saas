import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const service=await readFile(new URL("../src/commerce/dispute-provider-evidence-service.ts",import.meta.url),"utf8");
test("P703 idempotent replays validate the stored request snapshot",()=>{
 const prior=service.indexOf('request_snapshot AS "requestSnapshot"');
 const fingerprint=service.indexOf("snapshotFingerprint(prior[0].requestSnapshot)");
 const replay=service.indexOf("return {existing:prior[0]}");
 assert.ok(prior>=0&&fingerprint>prior&&replay>fingerprint);
 assert.match(service,/COMMERCE_DISPUTE_EVIDENCE_LEGACY_SNAPSHOT_MANUAL_REVIEW_REQUIRED/);
 assert.match(service,/COMMERCE_DISPUTE_EVIDENCE_REQUEST_SNAPSHOT_INTEGRITY_FAILED/);
});
