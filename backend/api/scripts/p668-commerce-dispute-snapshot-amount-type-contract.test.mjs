import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const worker=fs.readFileSync(new URL("./commerce-dispute-provider-poll-worker.ts",import.meta.url),"utf8");
test("P668 snapshot type represents accepted string or numeric minor-unit amounts",()=>{
 assert.ok(worker.includes("amountMinor?:string|number;currencyCode?:string"));
 assert.ok(worker.includes('typeof body.amountMinor==="number"&&!Number.isSafeInteger(body.amountMinor)'));
});
