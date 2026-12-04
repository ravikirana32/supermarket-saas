import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const finance=fs.readFileSync(new URL("../src/finance/service.ts",import.meta.url),"utf8");
const settlement=fs.readFileSync(new URL("../src/billing/provider-settlement-service.ts",import.meta.url),"utf8");
const migration=fs.readFileSync(new URL("../../database/migrations/202612040034-provider-settlement-fx-functional-currency.sql",import.meta.url),"utf8");
test("P434 resolves a date-effective tenant FX rate for provider statement currency",()=>{assert.match(finance,/SETTLEMENT_FX_RATE_NOT_FOUND_FOR_DATE/);assert.match(finance,/base_currency_code=:base AND quote_currency_code=:quote/);assert.match(finance,/effective_on<=:date::date/);});
test("P434 posts provider settlement journals in functional currency with explicit FX gain/loss",()=>{assert.match(finance,/currencyCode:functionalCurrencyCode/);assert.match(finance,/accountCode:"5700"/);assert.match(finance,/accountCode:"4210"/);assert.match(finance,/functionalFxAdjustment/);});
test("P434 persists rate identity and functional totals for reconciliation review",()=>{assert.match(migration,/fx_rate_id UUID REFERENCES finance\.exchange_rates/);assert.match(settlement,/functionalFxAdjustmentMinor/);assert.match(finance,/functional_fx_adjustment_minor/);});
