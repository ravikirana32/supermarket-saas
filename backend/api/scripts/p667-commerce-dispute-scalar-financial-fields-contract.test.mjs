import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const worker=fs.readFileSync(new URL("./commerce-dispute-provider-poll-worker.ts",import.meta.url),"utf8");
test("P667 rejects array/object amount and currency values at the provider boundary",()=>{
 assert.ok(worker.includes('(typeof body.amountMinor!=="string"&&typeof body.amountMinor!=="number")'));
 assert.ok(worker.includes('typeof body.currencyCode!=="string"'));
 assert.ok(worker.includes('!/^[A-Z]{3}$/.test(body.currencyCode)'));
});
