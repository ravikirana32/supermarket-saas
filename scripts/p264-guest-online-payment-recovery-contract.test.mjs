import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const guest=fs.readFileSync(path.join(root,"backend/api/src/storefront/guest-checkout-service.ts"),"utf8");
const routes=fs.readFileSync(path.join(root,"backend/api/src/storefront/routes.ts"),"utf8");
const web=fs.readFileSync(path.join(root,"apps/storefront/src/storefront-app.tsx"),"utf8");
const mobile=fs.readFileSync(path.join(root,"apps/customer-mobile/App.tsx"),"utf8");
test("P264 guest checkout creates server-authoritative COD or online orders and retains address/slot",()=>{
 assert.ok(guest.includes('paymentMethod?:"cash_on_delivery"|"online"'));
 assert.ok(guest.includes("paymentMethod=input.paymentMethod??\"cash_on_delivery\""));
 assert.ok(guest.includes("paymentMethod,providerCode,fulfilmentMethod:\"delivery\",address:input.address"));
 assert.ok(guest.includes("deliverySlotId:input.deliverySlotId??null"));
 assert.ok(!guest.includes('fulfilmentMethod:"delivery",address,\n  deliverySlotId:null'));
});
test("P264 guest hosted payment session is scoped to verified guest customer and store",()=>{
 assert.ok(guest.includes("createGuestCommercePaymentSession"));
 assert.ok(guest.includes("o.store_id=:storeId AND o.customer_id=:customerId"));
 assert.ok(guest.includes("createCommercePaymentSession(tenantId,session.userId,paymentId,config)"));
 assert.ok(routes.includes("guest/payments/:paymentId/session"));
 assert.ok(routes.includes("PAYMENT_SESSION_ADAPTER_NOT_CONFIGURED"));
});
test("P264 guest payment status endpoint exposes only the guest session's store/customer order",()=>{
 assert.ok(guest.includes("getGuestCommercePaymentStatus"));
 assert.ok(guest.includes("o.store_id=:storeId AND o.customer_id=:customerId LIMIT 1"));
 assert.ok(routes.includes("guest/payments/:paymentId/status"));
 assert.ok(routes.includes("guest/payment/session-config"));
});
test("P264 web storefront supports guest online payment and verifies payment return with server status",()=>{
 assert.ok(web.includes("loadGuestPaymentConfig"));
 assert.ok(web.includes('paymentMethod,providerCode:paymentMethod==="online"?paymentConfig.providerCode:null'));
 assert.ok(web.includes('guestApiRequest(guestPath("payments/"+payment.id+"/session")'));
 assert.ok(web.includes('guestApiRequest(guestPath("payments/"+paymentReturn.paymentId+"/status"))'));
 assert.ok(web.includes("prepareGuestPaymentRetry"));
});
test("P264 Expo guest checkout launches online payment and checks guest payment return",()=>{
 assert.ok(mobile.includes("else if(guestToken&&store)"));
 assert.ok(mobile.includes("paymentMethod:payment"));
 assert.ok(mobile.includes("guestReq(guestPath(`payments/${v.payment.id}/session`),'POST',{})"));
 assert.ok(mobile.includes("guestReq(guestPath(`payments/${paymentReturn.paymentId}/status`))"));
 assert.ok(mobile.includes("prepareGuestPaymentRetry"));
});
