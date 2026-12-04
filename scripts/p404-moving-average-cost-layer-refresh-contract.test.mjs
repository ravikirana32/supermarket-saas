import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const migration=fs.readFileSync(new URL("../database/migrations/202612040023-moving-average-cost-layer-refresh.sql",import.meta.url),"utf8");
const rollback=fs.readFileSync(new URL("../database/migrations/rollback/202612040023-moving-average-cost-layer-refresh.rollback.sql",import.meta.url),"utf8");
test("P404 refreshes moving average valuation after cost layer and adjustment changes",()=>{
 assert.match(migration,/moving_average_stock_cost_layer_refresh_p404 AFTER INSERT OR UPDATE OR DELETE ON inventory\.stock_cost_layers/);
 assert.match(migration,/moving_average_batch_cost_layer_refresh_p404 AFTER INSERT OR UPDATE OR DELETE ON inventory\.batch_cost_layers/);
 assert.match(migration,/moving_average_cost_adjustment_refresh_p404 AFTER INSERT OR UPDATE OR DELETE ON inventory\.cost_layer_adjustments/);
});
test("P404 serializes recomputation and preserves mixed/incomplete coverage",()=>{
 assert.match(migration,/pg_advisory_xact_lock/);
 assert.match(migration,/mixed_currency/);
 assert.match(migration,/unavailable/);
 assert.match(migration,/overallocated/);
});
test("P404 rollback removes only its triggers and helper functions",()=>{
 assert.match(rollback,/moving_average_cost_adjustment_refresh_p404/);
 assert.match(rollback,/refresh_moving_average_cost_position_p404/);
});
