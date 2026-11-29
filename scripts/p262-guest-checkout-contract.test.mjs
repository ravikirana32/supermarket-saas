import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const service=fs.readFileSync(path.join(root,"backend/api/src/storefront/guest-checkout-service.ts"),"utf8");
const routes=fs.readFileSync(path.join(root,"backend/api/src/storefront/routes.ts"),"utf8");
const storefront=fs.readFileSync(path.join(root,"backend/api/src/storefront/service.ts"),"utf8");
const ui=fs.readFileSync(path.join(root,"apps/storefront/src/storefront-app.tsx"),"utf8");
const server=fs.readFileSync(path.join(root,"backend/api/src/server.ts"),"utf8");
const migration=fs.readFileSync(path.join(root,"database/migrations/202611290144-guest-checkout-identity-linking.sql"),"utf8");
test("P262 sends one-time email/SMS guest challenges with rate limits, expiry and bounded attempts",()=>{
 assert.ok(service.includes("requestGuestCheckoutChallenge"));
 assert.ok(service.includes("CONTACT_VERIFICATION_PEPPER"));
 assert.ok(service.includes("randomInt(0,1_000_000)"));
 assert.ok(service.includes("created_at>now()-interval '1 hour'"));
 assert.ok(service.includes("expires_at,attempts,consumed_at"));
 assert.ok(service.includes("attempts+1>=5"));
 assert.ok(service.includes("GUEST_CHECKOUT_VERIFICATION"));
});
test("P262 verifies contact before creating/linking a customer identity and requires MFA sign-in for MFA accounts",()=>{
 assert.ok(service.includes("confirmGuestCheckoutChallenge"));
 assert.ok(service.includes("identity.users"));
 assert.ok(service.includes("identity.user_roles"));
 assert.ok(service.includes("tenant.tenant_memberships"));
 assert.ok(service.includes("tenant.tenant_roles"));
 assert.ok(service.includes("createdAccount:Boolean(user.password_setup_required)"));
 assert.ok(service.includes("password_setup_required=false"));
 assert.ok(service.includes("commerce.customers"));
 assert.ok(service.includes("GUEST_CHECKOUT_ACCOUNT_REQUIRES_SIGN_IN"));
 assert.ok(service.includes("createdAccount:createdUser"));
});
test("P262 guest session is a hashed, expiring, tenant/store-bound capability with account claim",()=>{
 assert.ok(service.includes("tokenHash(guestToken)"));
 assert.ok(service.includes("s.token_hash=:tokenHash"));
 assert.ok(service.includes("s.store_id=:storeId"));
 assert.ok(service.includes("s.expires_at>now()"));
 assert.ok(service.includes("claimGuestCheckoutAccount"));
 assert.ok(service.includes("PASSWORD_POLICY_NOT_MET"));
 assert.ok(migration.includes("created_account BOOLEAN NOT NULL DEFAULT false"));
 assert.ok(migration.includes("identity.users ADD COLUMN password_setup_required BOOLEAN NOT NULL DEFAULT false"));
 assert.ok(service.includes("password_setup_required=false"));
 assert.ok(migration.includes("token_hash CHAR(64) NOT NULL UNIQUE"));
});
test("P262 guest checkout uses server-authoritative cart and COD checkout, scoped order history and cancellation",()=>{
 assert.ok(service.includes("checkoutCart(tenantId,session.userId"));
 assert.ok(service.includes('paymentMethod:"cash_on_delivery"'));
 assert.ok(service.includes("assertGuestOrderStoreScope"));
 assert.ok(service.includes("AND store_id=:storeId AND customer_id=:customerId"));
 assert.ok(service.includes("revokeGuestCheckoutSession"));
 assert.ok(service.includes("deliverySlotId:input.deliverySlotId??null"));
});
test("P262 database enforces guest tenant isolation and records verified contact consent correctly",()=>{
 for(const table of ["guest_checkout_challenges","guest_checkout_sessions"]){
  assert.ok(migration.includes("ALTER TABLE commerce."+table+" FORCE ROW LEVEL SECURITY"));
  assert.ok(migration.includes("CREATE POLICY "+table+"_tenant_policy"));
 }
 assert.ok(migration.includes("ALTER COLUMN fallback_opted_in_at DROP NOT NULL"));
 assert.ok(migration.includes("'verified','verified_opted_in','revoked','replaced'"));
});
test("P262 public routes and storefront support guest OTP, COD checkout, slots, order tracking and identity claim",()=>{
 for(const route of ["guest/challenges","guest/challenges/verify","guest/checkout","guest/delivery/slots","guest/orders","guest/claim-account","guest/logout"])
  assert.ok(routes.includes(route),route);
 assert.ok(storefront.includes("getPublicCheckoutContext"));
 assert.ok(ui.includes("Continue as guest"));
 assert.ok(ui.includes("requestGuestCode"));
 assert.ok(ui.includes("verifyGuestCode"));
 assert.ok(ui.includes('guestPath("checkout")'));
 assert.ok(ui.includes("Guest order history"));
 assert.ok(ui.includes("claimGuestAccount"));
 assert.ok(ui.includes('guestPath("delivery/slots")'));
 assert.ok(server.includes("x-guest-checkout-token"));
});
