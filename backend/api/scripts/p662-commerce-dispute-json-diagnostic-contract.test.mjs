import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const worker=fs.readFileSync(new URL("./commerce-dispute-provider-poll-worker.ts",import.meta.url),"utf8");
test("P662 maps provider JSON parse failures to a stable bounded diagnostic",()=>{
 assert.ok(worker.includes('catch{throw new Error("provider_snapshot_json_invalid");}'));
 assert.ok(worker.includes("let body:Snapshot;try{body=JSON.parse(raw) as Snapshot;}"));
});
