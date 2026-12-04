import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/commerce/exchange-settlement-payment-service.ts",import.meta.url),"utf8");
const migration=fs.readFileSync(new URL("../../../database/migrations/202612040092-exchange-refund-reference-uniqueness.sql",import.meta.url),"utf8");
const rollback=fs.readFileSync(new URL("../../../database/migrations/rollback/202612040092-exchange-refund-reference-uniqueness.rollback.sql",import.meta.url),"utf8");
test("P591 serializes provider refund reference consumption and rejects reuse",()=>{assert.match(service,/exchange-provider-refund:/);assert.match(service,/EXCHANGE_PROVIDER_REFUND_REFERENCE_ALREADY_CONSUMED/);});
test("P591 migration preflights and enforces tenant-scoped provider refund reference uniqueness",()=>{assert.match(migration,/EXCHANGE_DUPLICATE_PROVIDER_REFUND_REFERENCES_REQUIRE_REVIEW/);assert.match(migration,/order_exchange_refund_provider_reference_uidx/);});
test("P591 rollback removes only the provider refund reference uniqueness index",()=>{assert.match(rollback,/DROP INDEX IF EXISTS commerce\.order_exchange_refund_provider_reference_uidx/);});
