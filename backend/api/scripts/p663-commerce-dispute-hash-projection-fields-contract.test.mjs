import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const worker=fs.readFileSync(new URL("./commerce-dispute-provider-poll-worker.ts",import.meta.url),"utf8");
test("P663 canonical provider event hash covers all consumed snapshot fields",()=>{
 const hash=worker.slice(worker.indexOf("function hashProviderSnapshot"),worker.indexOf("function buildProviderDisputeEndpoint"));
 for(const field of ["eventId","providerDisputeId","providerPaymentReference","amountMinor","currencyCode","status","occurredAt","evidenceDueAt"]) assert.ok(hash.includes(field));
 assert.ok(hash.includes('createHash("sha256").update(JSON.stringify(canonical)).digest("hex")'));
});
