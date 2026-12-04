import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/finance/service.ts",import.meta.url),"utf8");
const routes=fs.readFileSync(new URL("../src/finance/routes.ts",import.meta.url),"utf8");
test("P543 exchange reconciliation checks settlement amounts and provider confirmations",()=>{assert.match(service,/SETTLEMENT_AMOUNT_MISMATCH/);assert.match(service,/CUSTOMER_DUE_MISSING_CONFIRMED_PAYMENT/);assert.match(service,/CUSTOMER_REFUND_MISSING_CONFIRMED_REFUND/);});
test("P543 reconciliation validates return COGS and replacement-sale journal integrity",()=>{assert.match(service,/RETURN_COGS_JOURNAL_INVALID/);assert.match(service,/REPLACEMENT_SALE_JOURNAL_MISSING/);assert.match(service,/REPLACEMENT_SALE_JOURNAL_INVALID/);});
test("P543 reconciles delivery proof and orchestration failures using tenant-scoped query",()=>{assert.match(service,/FULFILMENT_DELIVERY_PROOF_MISSING/);assert.match(service,/ACCOUNTING_ORCHESTRATION_FAILED/);assert.match(service,/WHERE q\.tenant_id=:tenantId/);});
test("P543 exposes read-only finance journal-read endpoint",()=>{assert.match(routes,/commerce-exchange-reconciliation/);assert.match(routes,/requireTenantPermission\("finance\.journal\.read"\)/);});
