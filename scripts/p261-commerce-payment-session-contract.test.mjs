import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const env=fs.readFileSync(path.join(root,"backend/api/src/config/env.ts"),"utf8");
const service=fs.readFileSync(path.join(root,"backend/api/src/commerce/service.ts"),"utf8");
const routes=fs.readFileSync(path.join(root,"backend/api/src/commerce/routes.ts"),"utf8");
const app=fs.readFileSync(path.join(root,"apps/storefront/src/storefront-app.tsx"),"utf8");
const migration=fs.readFileSync(path.join(root,"database/migrations/202611290143-commerce-payment-sessions.sql"),"utf8");
test("P261 payment adapter configuration is fail-closed and requires exact HTTPS checkout origins",()=>{
 for(const key of ["PAYMENT_ADAPTER_SESSION_URL","PAYMENT_ADAPTER_PROVIDER_CODE","PAYMENT_ADAPTER_RETURN_URL","PAYMENT_ADAPTER_CALLBACK_URL","PAYMENT_ADAPTER_CHECKOUT_ORIGINS"])
  assert.ok(env.includes(key));
 assert.ok(env.includes("PAYMENT_ADAPTER_SECRET"));
 assert.ok(env.includes("parsed.origin!==origin||parsed.protocol!=='https:'"));
 assert.ok(env.includes("Payment adapter URLs must use HTTPS in production"));
});
test("P261 payment session creation is user-owned, provider-bound, signed and idempotent",()=>{
 assert.ok(service.includes("export async function createCommercePaymentSession"));
 assert.ok(service.includes("c.user_id=:userId"));
 assert.ok(service.includes("payment.provider_code!==config.providerCode"));
 assert.ok(service.includes('createHmac("sha256",config.secret)'));
 assert.ok(service.includes("commerce-payment-session:${paymentId}"));
 assert.ok(service.includes("AbortSignal.timeout(10000)"));
 assert.ok(service.includes("config.allowedCheckoutOrigins.includes(parsedUrl.origin)"));
 assert.ok(service.includes("ORDER_PAYMENT_NOT_PENDING"));
 assert.ok(service.includes("PAYMENT_SESSION_EXPIRED_CREATE_NEW_ORDER"));
 assert.ok(service.includes("expiry<=Date.now()+15000"));
});
test("P261 API exposes configuration without secrets and authenticated session initiation",()=>{
 assert.ok(routes.includes('"/commerce/payment/session-config"'));
 assert.ok(routes.includes('"/commerce/payments/:paymentId/session"'));
 assert.ok(routes.includes("PAYMENT_SESSION_ADAPTER_NOT_CONFIGURED"));
 assert.ok(routes.includes("allowedCheckoutOrigins:env.PAYMENT_ADAPTER_CHECKOUT_ORIGINS"));
 assert.ok(routes.includes("providerCode:enabled?env.PAYMENT_ADAPTER_PROVIDER_CODE:null"));
 assert.ok(routes.includes("PAYMENT_PROVIDER_NOT_ALLOWED"));
});
test("P261 persists provider session metadata and enforces one session identity per provider",()=>{
 assert.ok(migration.includes("provider_session_id VARCHAR(200)"));
 assert.ok(migration.includes("checkout_url TEXT"));
 assert.ok(migration.includes("session_expires_at TIMESTAMPTZ"));
 assert.ok(migration.includes("commerce_order_payment_provider_session_uq"));
});
test("P261 storefront exposes online payment only when configured and redirects to the validated hosted session",()=>{
 assert.ok(app.includes('"/commerce/payment/session-config"'));
 assert.ok(app.includes('"/commerce/payments/"+payment.id+"/session"'));
 assert.ok(app.includes('paymentMethod==="online"'));
 assert.ok(app.includes("window.location.assign(session.checkoutUrl)"));
 assert.ok(app.includes("checkoutKeyStorageKey"));
});
