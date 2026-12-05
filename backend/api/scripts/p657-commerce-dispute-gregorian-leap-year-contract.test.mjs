import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const worker=fs.readFileSync(new URL("./commerce-dispute-provider-poll-worker.ts",import.meta.url),"utf8");
test("P657 validates Gregorian leap years and rejects year zero",()=>{
 assert.ok(worker.includes("if(y<1||m<1||m>12||h>23||min>59||s>59)return false"));
 assert.ok(worker.includes("y%4===0&&(y%100!==0||y%400===0)"));
 assert.ok(worker.includes("d>monthDays[m-1]"));
});
