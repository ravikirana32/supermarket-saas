import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const worker=fs.readFileSync(new URL("./commerce-dispute-provider-poll-worker.ts",import.meta.url),"utf8");
test("P671 timestamp validation handles indexed regex/calendar values under strict indexed access",()=>{
 assert.ok(worker.includes("zone=match[7]??\"\""));
 assert.ok(worker.includes("(monthDays[m-1]??0)"));
 assert.ok(!worker.includes("const [,year,month,day,hour,minute,second,zone]=match"));
});
