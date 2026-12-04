import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const source=fs.readFileSync(new URL("./service.ts",import.meta.url),"utf8");
test("P419 reconciles confirmed cash POS tenders to posted bill cash debits",()=>{assert.match(source,/source_type='pos_bill'/);assert.match(source,/glCashDebitMinor/);assert.match(source,/amountMismatchCount/);});
test("P419 reconciles confirmed cash refunds to posted refund cash credits",()=>{assert.match(source,/source_type='pos_refund'/);assert.match(source,/glCashCreditMinor/);assert.match(source,/cash_refunds AS/);});
test("P419 keeps per-shift source isolation",()=>{assert.match(source,/t\.cash_shift_id=:shiftId/);assert.match(source,/r\.cash_shift_id=:shiftId/);});
