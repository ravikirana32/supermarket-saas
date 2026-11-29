import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const app=fs.readFileSync(path.join(root,"apps/storefront/src/storefront-app.tsx"),"utf8");
const css=fs.readFileSync(path.join(root,"apps/storefront/src/styles.css"),"utf8");
test("P258 storefront supports customer login and MFA challenge completion",()=>{
 assert.ok(app.includes('"/auth/login"'));
 assert.ok(app.includes('"/auth/mfa/verify-login"'));
 assert.ok(app.includes("sessionStorage.setItem(tokenKey,result.accessToken)"));
});
test("P258 persists guest cart locally and merges it with authenticated server cart",()=>{
 assert.ok(app.includes("localStorage.setItem(storageKey,JSON.stringify(cart))"));
 assert.ok(app.includes('"/commerce/carts"'));
 assert.ok(app.includes("const mergedCart={...cart}"));
 assert.ok(app.includes("serverCart.lines"));
});
test("P258 supports delivery quote, COD checkout, promotions and customer order lifecycle",()=>{
 assert.ok(app.includes('"/commerce/delivery/quote"'));
 assert.ok(app.includes('"/commerce/checkout"'));
 assert.ok(app.includes('paymentMethod:"cash_on_delivery"'));
 assert.ok(app.includes("promotionCode:promotionCode.trim()||null"));
 assert.ok(app.includes('"/commerce/orders"'));
 assert.ok(app.includes('"/commerce/orders/"+orderId+"/cancel"'));
});
test("P258 renders responsive checkout, order history and SEO metadata",()=>{
 assert.ok(app.includes('link[rel="canonical"]'));
 assert.ok(app.includes('application/ld+json')||app.includes('application/ld+json'));
 assert.ok(app.includes("Your orders"));
 assert.ok(css.includes(".checkout-columns"));
 assert.ok(css.includes("@media(max-width:760px)"));
});
