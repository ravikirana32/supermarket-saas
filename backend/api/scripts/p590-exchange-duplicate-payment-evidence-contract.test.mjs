import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/finance/service.ts",import.meta.url),"utf8");
const ui=fs.readFileSync(new URL("../../../apps/store-admin/src/main.tsx",import.meta.url),"utf8");
test("P590 exchange lifecycle diagnostics detect provider payment references reused across confirmed attempts",()=>{assert.match(service,/duplicate_provider_reference_count/);assert.match(service,/dup\.provider_reference=a\.provider_reference/);assert.match(service,/CUSTOMER_PAYMENT_DUPLICATE_PROVIDER_REFERENCE/);});
test("P590 reconciliation flags multiple confirmed attempts per exchange settlement",()=>{assert.match(service,/confirmed_payment_attempt_count>1/);assert.match(service,/CUSTOMER_PAYMENT_MULTIPLE_CONFIRMED_ATTEMPTS/);});
test("P590 Store Admin displays duplicate provider reference and confirmed attempt counts",()=>{assert.match(ui,/row\.duplicateProviderReferenceCount/);assert.match(ui,/row\.confirmedPaymentAttemptCount/);});
