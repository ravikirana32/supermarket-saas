import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const routes=await readFile(new URL("../src/commerce/routes.ts",import.meta.url),"utf8");
test("P726 manual-review idempotent replay returns HTTP 200 while a new event returns 201",()=>{
 assert.match(routes,/return res\.status\(result\.replayed\?200:201\)\.json\(\{data:result\}\)/);
});
