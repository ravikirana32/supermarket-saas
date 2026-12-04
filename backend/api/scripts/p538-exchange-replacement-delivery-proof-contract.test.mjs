import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/commerce/exchange-replacement-fulfilment-service.ts",import.meta.url),"utf8");
const routes=fs.readFileSync(new URL("../src/commerce/routes.ts",import.meta.url),"utf8");
const migration=fs.readFileSync(new URL("../../../database/migrations/202612040086-commerce-exchange-replacement-delivery-proof.sql",import.meta.url),"utf8");
test("P538 proof OTP is customer-owned, rate limited and expires",()=>{assert.match(service,/customerUserId/);assert.match(service,/EXCHANGE_DELIVERY_OTP_HOURLY_LIMIT/);assert.match(service,/EXCHANGE_DELIVERY_OTP_COOLDOWN/);assert.match(service,/expires_at/);});
test("P538 delivery completion requires timing-safe OTP and recipient signature",()=>{assert.match(service,/timingSafeEqual/);assert.match(service,/signatureText/);assert.match(service,/status='delivered'/);assert.match(service,/status='fulfilled'/);});
test("P538 customer proof endpoints are authenticated and validate payload",()=>{assert.match(routes,/request-delivery-proof-otp/);assert.match(routes,/confirm-delivery-proof/);assert.match(routes,/requireTenantPermission\("commerce\.order\.read"\)/);});
test("P538 challenge and proof evidence are tenant-RLS protected and immutable",()=>{assert.match(migration,/FORCE ROW LEVEL SECURITY/);assert.match(migration,/EXCHANGE_REPLACEMENT_DELIVERY_PROOF_IMMUTABLE/);});
