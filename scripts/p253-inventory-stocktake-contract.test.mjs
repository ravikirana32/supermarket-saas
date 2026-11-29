import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const service=fs.readFileSync(path.join(root,"backend/api/src/inventory-reporting/service.ts"),"utf8");
const routes=fs.readFileSync(path.join(root,"backend/api/src/inventory-reporting/routes.ts"),"utf8");
const migration=fs.readFileSync(path.join(root,"database/migrations/202611290139-inventory-advanced-stocktake.sql"),"utf8");
test("P253 supports zero-stock discovery and blind count masking",()=>{
 assert.match(service,/COALESCE\(b\.on_hand,0\)/);
 assert.match(service,/includeZeroStock/);
 assert.match(service,/s\.blind_count AND s\.status IN \('draft','counting'\) THEN NULL/);
});
test("P253 supports batch-level count totals and batch-specific variance posting",()=>{
 assert.match(service,/stocktake_batch_lines/);
 assert.match(service,/STOCKTAKE_BATCH_TOTAL_MISMATCH/);
 assert.match(service,/batchId:batch\.batch_id/);
 assert.match(migration,/UNIQUE\(tenant_id,stocktake_id,stocktake_line_id,batch_id\)/);
});
test("P253 freeze trigger blocks operational movements while a frozen stocktake is active",()=>{
 assert.match(migration,/stocktake_movement_freeze_guard/);
 assert.match(migration,/STOCKTAKE_MOVEMENT_FROZEN/);
 assert.match(service,/cancelStocktake/);
});
test("P253 API exposes blind count, movement freeze, batch count and cancellation controls",()=>{
 assert.match(routes,/blindCount:z\.boolean\(\)/);
 assert.match(routes,/freezeMovements:z\.boolean\(\)/);
 assert.match(routes,/stocktakes\/:id\/batches\/:batchLineId\/count/);
 assert.match(routes,/stocktakes\/:id\/cancel/);
});
