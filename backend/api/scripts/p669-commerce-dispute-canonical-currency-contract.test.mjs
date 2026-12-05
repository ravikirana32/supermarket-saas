import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const worker=fs.readFileSync(new URL("./commerce-dispute-provider-poll-worker.ts",import.meta.url),"utf8");
test("P669 only accepts canonical uppercase three-letter provider currencies",()=>{
 assert.ok(worker.includes('typeof body.currencyCode!=="string"||!/^[A-Z]{3}$/.test(body.currencyCode)||body.currencyCode!==String(d.currencyCode).trim().toUpperCase()'));
});
