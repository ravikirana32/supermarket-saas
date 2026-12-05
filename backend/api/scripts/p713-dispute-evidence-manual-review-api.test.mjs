import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const service=await readFile(new URL("../src/commerce/dispute-service.ts",import.meta.url),"utf8");
const routes=await readFile(new URL("../src/commerce/routes.ts",import.meta.url),"utf8");
test("P713 exposes a store-scoped unknown evidence submission review queue",()=>{
 assert.match(service,/listStoreDisputeEvidenceManualReview/);
 assert.match(service,/d\.store_id=:storeId AND s\.status='unknown'/);
 assert.match(service,/request_snapshot_sha256 AS "requestSnapshotSha256"/);
 assert.match(routes,/order-disputes\/evidence\/manual-review/);
 assert.match(routes,/requireStorePermission\("commerce\.order\.manage"\)/);
 assert.match(routes,/limit:z\.coerce\.number\(\)\.int\(\)\.min\(1\)\.max\(100\)/);
});
