import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const service=await readFile(new URL("../src/commerce/dispute-service.ts",import.meta.url),"utf8");
test("P724 exact manual-review retries replay before current submission status is evaluated",()=>{
 const start=service.indexOf("export async function recordStoreDisputeEvidenceManualReview");
 const end=service.indexOf("export async function listStoreDisputeEvidenceManualReviewHistory",start);
 const body=service.slice(start,end);
 const prior=body.indexOf("const prior=await sequelize.query");
 const replay=body.indexOf("return {...prior[0],replayed:true}");
 const status=body.indexOf('rows[0].status!=="unknown"');
 assert.ok(prior>=0&&replay>prior&&status>replay);
});
