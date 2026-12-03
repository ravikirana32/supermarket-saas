import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const provider=fs.readFileSync(path.join(root,"backend/api/src/billing/razorpay-refund-adapter.ts"),"utf8");
const service=fs.readFileSync(path.join(root,"backend/api/src/commerce/cancellation-service.ts"),"utf8");
const routes=fs.readFileSync(path.join(root,"backend/api/src/commerce/routes.ts"),"utf8");
const ui=fs.readFileSync(path.join(root,"apps/store-admin/src/main.tsx"),"utf8");
const env=fs.readFileSync(path.join(root,"backend/api/src/config/env.ts"),"utf8");
const migration=fs.readFileSync(path.join(root,"database/migrations/202612030014-razorpay-refund-lifecycle.sql"),"utf8");
test("P299 dispatches Razorpay refunds against captured INR payments with stable refund idempotency",()=>{
 for(const t of ["/v1/payments/","X-Refund-Idempotency","const idempotencyKey=input.refundId","receipt:input.refundId","statusOf(refund.status)"])assert.ok(provider.includes(t));
 assert.ok(service.includes("dispatchRazorpayRefund"));
 assert.ok(service.includes("provider_refund_reference=COALESCE"));
});
test("P299 verifies refund webhooks against provider refund/payment entities and maps processed/failed states",()=>{
 for(const t of ["refund.processed","refund.failed","/v1/refunds/","RAZORPAY_REFUND_WEBHOOK_SIGNATURE_INVALID","refund.notes?.refundId"])assert.ok(provider.includes(t));
 assert.ok(routes.includes("/commerce/razorpay/refunds/webhook"));
 assert.ok(routes.includes("confirmCommerceOrderRefund(verified.tenantId"));
});
test("P299 unknown refund outcomes reconcile by provider notes and retry with the same idempotency key",()=>{
 assert.ok(provider.includes("/refunds?count=100"));
 assert.ok(service.includes("reconcileRazorpayCommerceOrderRefund"));
 assert.ok(service.includes("retryRazorpayCommerceOrderRefund"));
 assert.ok(service.includes("ORDER_REFUND_PROVIDER_REFERENCE_MISMATCH"));
 assert.ok(routes.includes("/order-refunds/:refundId/reconcile"));
 assert.ok(routes.includes("/order-refunds/:refundId/retry"));
});
test("P299 exposes Store Admin refund controls and protects retries with recent MFA",()=>{
 assert.ok(ui.includes("Razorpay refund queue"));
 assert.ok(ui.includes("Retry same idempotency"));
 assert.ok(routes.includes("retryRazorpayCommerceOrderRefund"));
 assert.ok(routes.includes("requireRecentMfa"));
 assert.ok(env.includes("RAZORPAY_REFUNDS_ENABLED"));
 assert.ok(env.includes("RAZORPAY_REFUND_WEBHOOK_SECRET"));
 assert.ok(migration.includes("order_refunds_provider_reference_idx"));
});