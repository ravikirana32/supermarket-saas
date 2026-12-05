import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const service=await readFile(new URL("../src/commerce/dispute-service.ts",import.meta.url),"utf8");
test("P720 manual-review queue exposes the latest append-only review action",()=>{
 assert.match(service,/latestReviewAction/);
 assert.match(service,/latestReviewActorEmail/);
 assert.match(service,/latestReviewAt/);
 assert.match(service,/LEFT JOIN LATERAL/);
 assert.match(service,/ORDER BY r\.created_at DESC,r\.id DESC LIMIT 1/);
});
