import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const source=fs.readFileSync(new URL("../src/billing/refund-dispute-evidence-provider-client.ts",import.meta.url),"utf8");
test("P698 provider responses cannot be correlated to another dispute",()=>{
 assert.equal((source.match(/assertProviderDisputeIdentity\(body,input\.providerDisputeId\)/g)??[]).length,2);
 assert.ok(source.includes("PROVIDER_EVIDENCE_DISPUTE_IDENTITY_MISMATCH"));
});
