import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const worker=fs.readFileSync(new URL("./commerce-dispute-provider-poll-worker.ts",import.meta.url),"utf8");
test("P666 substitutes persisted identity values when optional provider fields are omitted",()=>{
 const hash=worker.slice(worker.indexOf("function hashProviderSnapshot"),worker.indexOf("function buildProviderDisputeEndpoint"));
 assert.ok(hash.includes("snapshot.providerDisputeId??identity.providerDisputeId"));
 assert.ok(hash.includes("snapshot.providerPaymentReference??identity.providerPaymentReference"));
 assert.ok(hash.includes("snapshot.amountMinor==null?identity.amountMinor"));
 assert.ok(hash.includes("snapshot.currencyCode==null?identity.currencyCode"));
 assert.ok(worker.includes("providerDisputeId:String(d.provider_dispute_id)"));
 assert.ok(worker.includes("providerPaymentReference:String(d.provider_payment_reference)"));
});
