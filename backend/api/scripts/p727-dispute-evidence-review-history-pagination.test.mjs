import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const service=await readFile(new URL("../src/commerce/dispute-service.ts",import.meta.url),"utf8");
const routes=await readFile(new URL("../src/commerce/routes.ts",import.meta.url),"utf8");
test("P727 manual-review history has bounded UUID keyset pagination",()=>{
 assert.match(service,/limit=50,cursor\?:string/);
 assert.match(service,/r\.id<CAST\(:cursor AS uuid\)/);
 assert.match(service,/ORDER BY r\.id DESC LIMIT :fetchLimit/);
 assert.match(service,/return \{items,hasMore,nextCursor/);
 assert.match(routes,/limit:z\.coerce\.number\(\)\.int\(\)\.min\(1\)\.max\(100\)/);
});
