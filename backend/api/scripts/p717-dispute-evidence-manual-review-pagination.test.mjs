import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const service=await readFile(new URL("../src/commerce/dispute-service.ts",import.meta.url),"utf8");
const routes=await readFile(new URL("../src/commerce/routes.ts",import.meta.url),"utf8");
test("P717 manual-review API uses bounded UUID keyset pagination",()=>{
 assert.match(service,/cursor\?:string/);
 assert.match(service,/s\.id<CAST\(:cursor AS uuid\)/);
 assert.match(service,/ORDER BY s\.id DESC LIMIT :fetchLimit/);
 assert.match(service,/fetchLimit:limit\+1/);
 assert.match(service,/nextCursor:hasMore/);
 assert.match(routes,/cursor:z\.string\(\)\.uuid\(\)\.optional\(\)/);
});
