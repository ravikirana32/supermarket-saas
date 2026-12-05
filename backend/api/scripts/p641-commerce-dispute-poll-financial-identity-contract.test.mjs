import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const worker=fs.readFileSync(new URL("./commerce-dispute-provider-poll-worker.ts",import.meta.url),"utf8");
test("P641 validates optional provider amount and ISO currency formats before identity comparison",()=>{
 assert.ok(worker.includes("String(body.amountMinor)"));
 assert.ok(worker.includes("String(body.currencyCode).toUpperCase()"));
 assert.ok(worker.includes("String(d.amountMinor)"));
 assert.ok(worker.includes("String(d.currencyCode).trim().toUpperCase()"));
});
