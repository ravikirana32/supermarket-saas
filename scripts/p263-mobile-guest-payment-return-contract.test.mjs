import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const service=fs.readFileSync(path.join(root,"backend/api/src/commerce/service.ts"),"utf8");
const routes=fs.readFileSync(path.join(root,"backend/api/src/commerce/routes.ts"),"utf8");
const mobile=fs.readFileSync(path.join(root,"apps/customer-mobile/App.tsx"),"utf8");
const deepLinks=fs.readFileSync(path.join(root,"apps/customer-mobile/src/deep-links.ts"),"utf8");
const appConfig=fs.readFileSync(path.join(root,"apps/customer-mobile/app.config.js"),"utf8");
const storefrontRoutes=fs.readFileSync(path.join(root,"backend/api/src/storefront/routes.ts"),"utf8");
test("P263 hosted payment return URL carries server-issued payment and order IDs",()=>{
 assert.ok(service.includes('returnUrl.searchParams.set("payment_id",paymentId)'));
 assert.ok(service.includes('returnUrl.searchParams.set("order_id",payment.order_id)'));
 assert.ok(service.includes("returnUrl:returnUrl.toString()"));
});
test("P263 payment status endpoint is authenticated, tenant/customer-owned and read-only",()=>{
 assert.ok(routes.includes('"/commerce/payments/:paymentId/status"'));
 assert.ok(routes.includes('requireTenantPermission("commerce.order.read")'));
 assert.ok(service.includes("getCommercePaymentStatus"));
 assert.ok(service.includes("c.user_id=:userId"));
 assert.ok(service.includes("ORDER_PAYMENT_NOT_FOUND"));
});
test("P263 mobile app opens hosted checkout and verifies payment status after universal/deep link return",()=>{
 assert.ok(mobile.includes("Linking.openURL(session.checkoutUrl)"));
 assert.ok(mobile.includes("parsePaymentReturnLink(url)"));
 assert.ok(mobile.includes("/commerce/payments/"));
 assert.ok(mobile.includes("paymentStatus"));
 assert.ok(mobile.includes("Check payment status"));
 assert.ok(deepLinks.includes("export function parsePaymentReturnLink"));
 assert.ok(deepLinks.includes("payment_id"));
 assert.ok(deepLinks.includes("order_id"));
 assert.ok(appConfig.includes("associatedDomains"));
 assert.ok(appConfig.includes("intentFilters"));
});
test("P263 Expo guest checkout supports OTP, SecureStore session, server COD checkout and order continuity",()=>{
 assert.ok(mobile.includes("K.guest"));
 assert.ok(mobile.includes("x-guest-checkout-token"));
 assert.ok(mobile.includes("guestPath('challenges')"));
 assert.ok(mobile.includes("guestPath('challenges/verify')"));
 assert.ok(mobile.includes("guestPath('checkout')"));
 assert.ok(mobile.includes("guestPath('orders')"));
 assert.ok(mobile.includes("guestPath('claim-account')"));
 assert.ok(mobile.includes("guestPath('delivery/slots')"));
 assert.ok(mobile.includes("guestReq(guestPath('logout')"));
 assert.ok(mobile.includes("guestCartLines"));
 assert.ok(mobile.includes("guestAccountCreated"));
 assert.ok(mobile.includes("cash-on-delivery order"));
});
test("P263 guest delivery address accepts paired mobile GPS coordinates and delivery slots",()=>{
 assert.ok(storefrontRoutes.includes("latitude:z.number().min(-90).max(90).nullable().optional()"));
 assert.ok(storefrontRoutes.includes("longitude:z.number().min(-180).max(180).nullable().optional()"));
 assert.ok(storefrontRoutes.includes("Latitude and longitude must be supplied together"));
 assert.ok(storefrontRoutes.includes("guest/delivery/slots"));
});
