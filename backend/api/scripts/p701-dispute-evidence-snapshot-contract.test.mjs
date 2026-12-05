import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const root=new URL("../",import.meta.url);
const service=await readFile(new URL("../src/commerce/dispute-provider-evidence-service.ts",import.meta.url),"utf8");
const migration=await readFile(new URL("../../../database/migrations/202612050104-commerce-dispute-evidence-request-snapshots.sql",import.meta.url),"utf8");
test("P701 persists a bounded immutable provider request snapshot before outbound I/O",()=>{
 const insert=service.indexOf("INSERT INTO commerce.order_dispute_evidence_submissions");
 const call=service.indexOf("submitEvidenceToProvider(claim.adapter");
 assert.ok(insert>=0&&call>insert);
 assert.match(service,/request_snapshot,request_snapshot_sha256/);
 assert.match(service,/Buffer\.byteLength\(requestSnapshotJson,"utf8"\)>262144/);
 assert.match(service,/\.\.\.claim\.requestSnapshot,idempotencyKey:input\.idempotencyKey/);
 assert.match(migration,/request_snapshot_sha256 CHAR\(64\)/);
 assert.match(migration,/ORDER_DISPUTE_EVIDENCE_REQUEST_IDENTITY_IMMUTABLE/);
 assert.match(migration,/request_snapshot IS NULL AND request_snapshot_sha256 IS NULL/);
});
