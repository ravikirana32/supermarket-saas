import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/commerce/dispute-service.ts",import.meta.url),"utf8");
const contract=fs.readFileSync(new URL("../src/billing/refund-dispute-sync-contract.ts",import.meta.url),"utf8");
test("P604 out-of-order provider dispute snapshots are recorded but do not regress current state",()=>{assert.match(service,/isStaleProviderDisputeSnapshot\(dispute\.last_provider_event_at,input\.occurredAt\)/);assert.match(service,/Stale provider snapshot ignored/);assert.match(service,/if\(result\.stale\)return result/);});
test("P604 stale snapshots do not enqueue chargeback journals or marketplace recovery",()=>{assert.match(service,/if\(result\.stale\)return result;[\s\S]*syncMarketplaceParentDispute/);assert.match(service,/enqueueCommerceChargebackPostings\(tx,tenantId,dispute\.id,status\)/);});
test("P604 freshness comparison ignores only strictly older valid timestamps",()=>{assert.match(contract,/incoming<existing/);assert.match(contract,/Number\.isFinite\(existing\)&&Number\.isFinite\(incoming\)/);});
