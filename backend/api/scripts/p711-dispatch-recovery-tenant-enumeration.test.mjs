import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const worker=await readFile(new URL("./commerce-dispute-evidence-dispatch-recovery-worker.ts",import.meta.url),"utf8");
test("P711 tenant enumeration failures are represented in the worker heartbeat",()=>{
 assert.match(worker,/tenantEnumerationError:string\|null=null/);
 assert.match(worker,/tenantEnumerationFailed:Boolean\(tenantEnumerationError\)/);
 assert.match(worker,/tenantEnumerationError,scanned/);
});
