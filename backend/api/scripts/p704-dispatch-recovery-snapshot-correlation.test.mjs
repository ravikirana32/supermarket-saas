import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
const worker=readFileSync(new URL("./commerce-dispute-evidence-dispatch-recovery-worker.ts",import.meta.url),"utf8");
test("P704 recovery events correlate the immutable request snapshot digest",()=>{
 assert.match(worker,/request_snapshot_sha256 AS snapshot_hash/);
 assert.match(worker,/Snapshot SHA-256:/);
 assert.match(worker,/row\.snapshot_hash\?\?"unavailable \(legacy row\)"/);
});
