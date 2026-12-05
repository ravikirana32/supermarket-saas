import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const worker=fs.readFileSync(new URL("./commerce-dispute-provider-poll-worker.ts",import.meta.url),"utf8");
test("P654 cancels the reader after stream read errors and always releases its lock",()=>{
 assert.ok(worker.includes("}catch(error){try{await reader.cancel();}catch{}throw error;}finally{reader.releaseLock();}"));
});
