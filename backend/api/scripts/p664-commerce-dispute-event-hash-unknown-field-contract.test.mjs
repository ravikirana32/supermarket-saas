import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const worker=fs.readFileSync(new URL("./commerce-dispute-provider-poll-worker.ts",import.meta.url),"utf8");
test("P664 canonical provider event hash excludes unconsumed provider extension fields",()=>{
 const hash=worker.slice(worker.indexOf("function hashProviderSnapshot"),worker.indexOf("function buildProviderDisputeEndpoint"));
 assert.ok(hash.includes("const canonical={"));
 assert.ok(!hash.includes("...snapshot"));
 assert.ok(!hash.includes("JSON.stringify(snapshot)"));
});
