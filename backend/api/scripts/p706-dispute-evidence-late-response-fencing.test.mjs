import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const service=await readFile(new URL("../src/commerce/dispute-provider-evidence-service.ts",import.meta.url),"utf8");
test("P706 fences late provider responses after dispatch recovery",()=>{
 const update=service.indexOf("status=:status,provider_submission_id=:providerId");
 const fence=service.indexOf("if(!fenced.length)",update);
 const disputeMutation=service.indexOf("UPDATE commerce.order_disputes SET status='evidence_submitted'",fence);
 assert.ok(update>=0&&fence>update&&disputeMutation>fence);
 assert.match(service,/Late provider response arrived after dispatch recovery/);
 assert.match(service,/RETURNING id/);
});
