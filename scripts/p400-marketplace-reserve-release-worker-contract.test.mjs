import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const service=fs.readFileSync(path.join(root,"backend/api/src/marketplace/razorpay-reconciliation-service.ts"),"utf8");
const worker=fs.readFileSync(path.join(root,"backend/api/scripts/marketplace-razorpay-reconciliation-worker.ts"),"utf8");
const env=fs.readFileSync(path.join(root,"backend/api/.env.example"),"utf8");
test("P400 reconciliation worker scans only approved or unresolved reserve releases",()=>{
 assert.ok(service.includes("MARKETPLACE_SELLER_RESERVE_RELEASE_WORKER_USER_ID"));
 assert.ok(service.includes("status IN ('approved','dispatching','outcome_unknown','pending')"));
 assert.ok(service.includes("reconcileMarketplaceSellerReserveRelease(releaseWorkerId,row.id)"));
});
test("P400 preserves provider reconciliation counters and worker logging",()=>{
 assert.ok(service.includes("sellerReserveReleases={examined:0,processed:0,pending:0,failed:0,configured:false}"));
 assert.ok(service.includes("sellerReserveReleases"));
 assert.ok(worker.includes("result.sellerReserveReleases?.examined"));
});
test("P400 documents the dedicated platform service identity",()=>{
 assert.ok(env.includes("MARKETPLACE_SELLER_RESERVE_RELEASE_WORKER_USER_ID"));
});
