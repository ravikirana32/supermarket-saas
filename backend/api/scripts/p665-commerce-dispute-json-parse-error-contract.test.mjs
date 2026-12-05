import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const worker=fs.readFileSync(new URL("./commerce-dispute-provider-poll-worker.ts",import.meta.url),"utf8");
test("P665 does not expose raw parser messages or provider body text for invalid JSON",()=>{
 assert.ok(worker.includes('catch{throw new Error("provider_snapshot_json_invalid");}'));
 assert.ok(!worker.includes('throw new Error("provider_snapshot_json_invalid: "+'));
});
