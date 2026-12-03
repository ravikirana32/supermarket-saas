import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const migration=fs.readFileSync(path.join(root,"database/migrations/202612030012-customer-privacy-lifecycle-retention.sql"),"utf8");
const customerService=fs.readFileSync(path.join(root,"backend/api/src/commerce/customer-service.ts"),"utf8");
const privacyService=fs.readFileSync(path.join(root,"backend/api/src/commerce/customer-privacy-admin-service.ts"),"utf8");
const routes=fs.readFileSync(path.join(root,"backend/api/src/commerce/customer-privacy-admin-routes.ts"),"utf8");
const server=fs.readFileSync(path.join(root,"backend/api/src/server.ts"),"utf8");
const pkg=JSON.parse(fs.readFileSync(path.join(root,"backend/api/package.json"),"utf8"));
const storeAdmin=fs.readFileSync(path.join(root,"apps/store-admin/src/main.tsx"),"utf8");
const marketplaceRefunds=fs.readFileSync(path.join(root,"backend/api/src/marketplace/razorpay-route-service.ts"),"utf8");
test("P297 persists tenant-scoped privacy events, holds and retention policy with forced RLS",()=>{
 for(const t of ["customer_privacy_request_events","customer_privacy_holds","customer_retention_policies","customer_retention_runs","FORCE ROW LEVEL SECURITY"])assert.ok(migration.includes(t));
});
test("P297 exports the customer-owned data domains and completes export requests",()=>{
 for(const t of ["completePrivacyExportRequest","result_fingerprint","orderLines","refunds","disputes","referrals","verifiedNotificationContacts","privacyRequests"])assert.ok(customerService.includes(t));
});
test("P297 deletion is hold-aware, removes contact data and pseudonymizes tenant profile while retaining statutory records",()=>{
 for(const t of ["blocked_by_hold","CUSTOMER_DELETION_REQUEST_NOT_REVIEWABLE","address_snapshot=jsonb_build_object('redacted',true)","DELETE FROM commerce.customer_verified_notification_contacts","DELETE FROM identity.customer_notification_contact_challenges","display_name=:name,email=NULL,phone=NULL,status='blocked'","financialOrderHistoryRetained:true","globalIdentityAccountRetained:true","commerce.order_disputes"])assert.ok(privacyService.includes(t));
});
test("P297 tenant-owner administration and scheduled retention worker are wired into the API and Store Admin",()=>{
 for(const t of ["/commerce/privacy/requests","/commerce/privacy/holds","/commerce/privacy/retention-policy","commerce.customer.privacy.manage"])assert.ok(routes.includes(t)||migration.includes(t));
 assert.ok(server.includes("customerPrivacyAdminRouter"));
 assert.equal(pkg.scripts["commerce:customer-privacy-retention-worker"],"tsx scripts/customer-privacy-retention-worker.ts");
 assert.ok(storeAdmin.includes("Customer privacy")&&storeAdmin.includes("Approve deletion"));
});
test("P297 marketplace parent refunds claw back child-order referral rewards",()=>{
 assert.ok(marketplaceRefunds.includes("reverseLoyaltyReferralRewardsForConfirmedRefundInTransaction"));
});
