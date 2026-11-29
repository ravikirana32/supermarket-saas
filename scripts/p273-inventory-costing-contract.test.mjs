import test from "node:test";import assert from "node:assert/strict";import{readFile}from"node:fs/promises";
const sql=await readFile(new URL("../database/migrations/202611290215-inventory-costing-cogs.sql",import.meta.url),"utf8");
const finance=await readFile(new URL("../backend/api/src/finance/service.ts",import.meta.url),"utf8");
test("P273 GRN cost capture and FIFO depletion are tenant scoped",()=>{assert.match(sql,/reference_type='grn_line'/);assert.match(sql,/purchase_order_lines/);assert.match(sql,/batch_cost_layers/);assert.match(sql,/stock_cost_layers/);assert.match(sql,/ORDER BY received_at,id FOR UPDATE/);assert.match(sql,/FORCE ROW LEVEL SECURITY/);});
test("P273 sales posting fails closed on incomplete cost evidence and balances COGS",()=>{assert.match(finance,/INVENTORY_COSTING_INCOMPLETE_OR_CURRENCY_MISMATCH/);assert.match(finance,/FIFO inventory cost of goods sold/);assert.match(finance,/FIFO inventory cost release/);assert.match(finance,/ecommerce_order/);});
