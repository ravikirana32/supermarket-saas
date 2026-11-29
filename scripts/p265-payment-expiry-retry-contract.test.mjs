import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const commerce=fs.readFileSync(path.join(root,"backend/api/src/commerce/service.ts"),"utf8");
const guest=fs.readFileSync(path.join(root,"backend/api/src/storefront/guest-checkout-service.ts"),"utf8");
const migration=fs.readFileSync(path.join(root,"database/migrations/202611290145-commerce-payment-session-recovery.sql"),"utf8");
const rollback=fs.readFileSync(path.join(root,"database/migrations/rollback/202611290145-commerce-payment-session-recovery.rollback.sql"),"utf8");
const worker=fs.readFileSync(path.join(root,"backend/api/scripts/commerce-pending-payment-expiry-worker.ts"),"utf8");
const web=fs.readFileSync(path.join(root,"apps/storefront/src/storefront-app.tsx"),"utf8");
const mobile=fs.readFileSync(path.join(root,"apps/customer-mobile/App.tsx"),"utf8");
test("P265 serializes payment session claims and reuses active sessions",()=>{
 assert.ok(commerce.includes("FOR UPDATE OF p,o"));
 assert.ok(commerce.includes("PAYMENT_SESSION_REQUEST_IN_PROGRESS"));
 assert.ok(commerce.includes("PAYMENT_SESSION_RETRY_COOLDOWN"));
 assert.ok(commerce.includes("PAYMENT_SESSION_ATTEMPT_SUPERSEDED"));
 assert.ok(commerce.includes("ORDER_PAYMENT_DEADLINE_EXCEEDED"));
 assert.ok(commerce.includes("commerce-payment-session:"));
 assert.ok(commerce.includes("config.allowedCheckoutOrigins.includes(parsedUrl.origin)"));
 assert.ok(!commerce.includes(String.fromCharCode(92)+"`"));
});
test("P265 renews expired sessions with monotonic attempt identity and audit history",()=>{
 assert.ok(commerce.includes("session_attempt=:attempt"));
 assert.ok(commerce.includes("order_payment_session_attempts"));
 assert.ok(commerce.includes("status='expired'"));
 assert.ok(commerce.includes("SESSION_REQUEST_LEASE_EXPIRED"));
 assert.ok(migration.includes("session_attempt INTEGER NOT NULL DEFAULT 0"));
 assert.ok(migration.includes("UNIQUE(tenant_id,payment_id,attempt_number)"));
 assert.ok(migration.includes("status IN ('requesting','ready','failed','expired')"));
 assert.ok(migration.includes("FORCE ROW LEVEL SECURITY"));
 assert.ok(rollback.includes("DROP TABLE IF EXISTS commerce.order_payment_session_attempts"));
});
test("P265 guest and authenticated status APIs expose attempt diagnostics",()=>{
 assert.ok(commerce.includes('sessionAttempt"'));
 assert.ok(guest.includes('sessionAttempt"'));
 assert.ok(commerce.includes("export async function getCommercePaymentStatus"));
 assert.ok(guest.includes("export async function getGuestCommercePaymentStatus"));
});
test("P265 expiry worker releases stock and expires only overdue pending online orders",()=>{
 assert.ok(commerce.includes("export async function expirePendingCommercePayments"));
 assert.ok(commerce.includes("o.status='awaiting_payment' AND o.payment_method='online'"));
 assert.ok(commerce.includes("releaseOrderReservations(tenant.id,tx,row.orderId)"));
 assert.ok(commerce.includes("'payment_expired'"));
 assert.ok(commerce.includes("requiresRefundReview:true"));
 assert.ok(worker.includes("expirePendingCommercePayments(batchSize)"));
 assert.ok(worker.includes("--once"));
});
test("P265 web and Expo clients can renew expired hosted payment sessions",()=>{
 assert.ok(web.includes("async function retryPaymentSession"));
 assert.ok(web.includes("Renew secure payment session"));
 assert.ok(mobile.includes("const renewPaymentSession=async()=>"));
 assert.ok(mobile.includes("Renew secure payment session"));
});
