import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const worker=fs.readFileSync(new URL("./commerce-dispute-provider-poll-worker.ts",import.meta.url),"utf8");
test("P650 releases the bounded provider response reader lock in a finally block",()=>{
 assert.ok(worker.includes("try{for(;;){const part=await reader.read()"));
 assert.ok(worker.includes("}}finally{reader.releaseLock();}const joined="));
});
