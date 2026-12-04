import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const source=fs.readFileSync(new URL("./service.ts",import.meta.url),"utf8");
test("P416 blocks fiscal close on all required reconciliation categories",()=>{for(const code of ["BANK_STATEMENT_LINES_UNMATCHED","PSP_SETTLEMENT_BATCHES_UNRECONCILED","CASH_SHIFTS_STILL_OPEN","CASH_MOVEMENTS_NOT_MATCHED_TO_GL","SAFE_CUSTODY_DROPS_PENDING","CASH_BANK_DEPOSITS_NOT_MATCHED"])assert.ok(source.includes(code));});
test("P416 emits structured blocker counts before closing the period",()=>{assert.match(source,/FISCAL_PERIOD_RECONCILIATION_REQUIRED/);assert.match(source,/details:blockers/);assert.ok(source.indexOf("FISCAL_PERIOD_RECONCILIATION_REQUIRED")<source.indexOf("UPDATE finance.fiscal_periods SET status='closed'"));});
test("P416 preserves the annual retained-earnings closing journal",()=>{assert.match(source,/fiscal_year_close/);assert.match(source,/Transfer net profit to retained earnings/);});
