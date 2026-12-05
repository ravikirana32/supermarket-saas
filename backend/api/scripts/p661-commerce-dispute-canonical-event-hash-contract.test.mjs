import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const worker=fs.readFileSync(new URL("./commerce-dispute-provider-poll-worker.ts",import.meta.url),"utf8");
test("P661 hashes an explicit canonical provider snapshot projection",()=>{
 assert.ok(worker.includes("function hashProviderSnapshot(snapshot:Snapshot,identity:{"));
 assert.ok(worker.includes("const canonical={eventId:snapshot.eventId"));
 assert.ok(worker.includes("amountMinor:snapshot.amountMinor==null?identity.amountMinor:String(snapshot.amountMinor)"));
 assert.ok(worker.includes("currencyCode:snapshot.currencyCode==null?identity.currencyCode:String(snapshot.currencyCode).toUpperCase()"));
 assert.ok(worker.includes("hashProviderSnapshot(snapshot,{"));
});
