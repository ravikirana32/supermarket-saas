import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const service=await readFile(new URL("../src/commerce/dispute-provider-evidence-service.ts",import.meta.url),"utf8");
test("P707 dispatch-start audit event records the immutable snapshot digest",()=>{
 const insert=service.indexOf('RETURNING id,request_snapshot AS "requestSnapshot"');
 const event=service.indexOf("request snapshot SHA-256:",insert);
 const provider=service.indexOf("submitEvidenceToProvider(claim.adapter",event);
 assert.ok(insert>=0&&event>insert&&provider>event);
 assert.match(service,/requestSnapshotSha256\),actorId/);
});
