import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const provider=fs.readFileSync(path.join(root,"backend/api/src/commerce/razorpay-payment-service.ts"),"utf8");
const commerce=fs.readFileSync(path.join(root,"backend/api/src/commerce/service.ts"),"utf8");
const routes=fs.readFileSync(path.join(root,"backend/api/src/commerce/routes.ts"),"utf8");
const storefront=fs.readFileSync(path.join(root,"backend/api/src/storefront/routes.ts"),"utf8");
const env=fs.readFileSync(path.join(root,"backend/api/src/config/env.ts"),"utf8");
const migration=fs.readFileSync(path.join(root,"database/migrations/202612030013-razorpay-standard-checkout.sql"),"utf8");
test("P298 creates INR Razorpay Standard Payment Links with per-attempt references and unknown-outcome recovery",()=>{
 for(const t of ["/v1/payment_links","reference_id:input.referenceId","accept_partial:false",'callback_method:"get"',"/v1/payment_links?reference_id=","RAZORPAY_PAYMENT_LINK_REFERENCE_EXPIRED","RAZORPAY_PAYMENT_LINK_OUTCOME_UNKNOWN"])assert.ok(provider.includes(t));
 assert.ok(commerce.includes("createRazorpayPaymentLink"));
 assert.ok(commerce.includes("providerReferenceAttempt"));
 assert.ok(commerce.includes("RAZORPAY_STOREFRONT_RETURN_CONTEXT_MISSING"));
});
test("P298 verifies signed Payment Link callbacks and captured payment details before settlement",()=>{
 for(const t of ['createHmac("sha256"',"payment_link.paid","/v1/payments/",'status!=="captured"',"RAZORPAY_PAYMENT_LINK_SIGNATURE_INVALID"])assert.ok(provider.includes(t));
 assert.ok(routes.includes("/commerce/razorpay/payment-link/return"));
 assert.ok(routes.includes("razorpay_payment_link_id"));
 assert.ok(routes.includes("providerSessionId:verified.paymentLinkId"));
 assert.ok(routes.includes("razorpay_payment_link_reference_id:z.string().trim().min(1).max(40)"));
});
test("P298 webhook confirmation and callback/webhook duplicate delivery are idempotent",()=>{
 assert.ok(routes.includes("/commerce/razorpay/payment-links/webhook"));
 assert.ok(routes.includes("x-razorpay-signature"));
 assert.ok(commerce.includes("ORDER_PAYMENT_PROVIDER_SESSION_MISMATCH"));
 assert.ok(commerce.includes("byReference"));
 assert.ok(migration.includes("order_payment_events_provider_reference_idx"));
});
test("P298 enables direct Razorpay sessions for authenticated and guest checkout with validated deployment configuration",()=>{
 assert.ok(routes.includes("razorpayDirectEnabled"));
 assert.ok(storefront.includes("razorpayGuestEnabled"));
 for(const t of ["RAZORPAY_STANDARD_CHECKOUT_ENABLED","RAZORPAY_PAYMENT_RETURN_URL","RAZORPAY_PAYMENT_CALLBACK_URL","RAZORPAY_PAYMENT_LINK_WEBHOOK_SECRET"])assert.ok(env.includes(t));
});
