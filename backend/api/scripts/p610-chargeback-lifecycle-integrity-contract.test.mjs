import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const service=fs.readFileSync(new URL("../src/finance/chargeback-service.ts",import.meta.url),"utf8");
const audit=service.slice(service.indexOf("export async function listCommerceChargebackPostingIntegrity"));

test("P610 chargeback integrity audit correlates terminal postings to the reserve outbox",()=>{
 assert.match(audit,/LEFT JOIN finance\.chargeback_posting_outbox r/);
 assert.match(audit,/TERMINAL_POSTING_MISSING_RESERVE/);
 assert.match(audit,/TERMINAL_POSTED_WITHOUT_RESERVE/);
});

test("P610 detects reserve and terminal amount or currency drift",()=>{
 assert.match(audit,/RESERVE_TERMINAL_AMOUNT_CURRENCY_MISMATCH/);
 assert.match(audit,/r\.amount_minor<>o\.amount_minor/);
 assert.match(audit,/upper\(trim\(r\.currency_code\)\)<>upper\(trim\(o\.currency_code\)\)/);
});

test("P610 detects conflicting terminal financial outcomes without mutating records",()=>{
 assert.match(audit,/CONFLICTING_TERMINAL_FINANCIAL_OUTCOMES/);
 assert.match(audit,/opposite\.event_type=CASE o\.event_type/);
 assert.doesNotMatch(audit,/\b(?:INSERT|UPDATE|DELETE)\s+finance\.chargeback_posting_outbox/i);
});
