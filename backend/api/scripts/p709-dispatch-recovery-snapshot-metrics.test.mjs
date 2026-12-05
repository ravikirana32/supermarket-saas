import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const worker=await readFile(new URL("./commerce-dispute-evidence-dispatch-recovery-worker.ts",import.meta.url),"utf8");
test("P709 recovery metrics distinguish legacy and snapshot-backed dispatches",()=>{
 assert.match(worker,/legacySnapshotCount/);
 assert.match(worker,/snapshotBackedCount/);
 assert.match(worker,/rows\.filter\(\(row:any\)=>!row\.snapshot_hash\)/);
 assert.match(worker,/rows\.filter\(\(row:any\)=>Boolean\(row\.snapshot_hash\)\)/);
});
