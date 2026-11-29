import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const service=fs.readFileSync(path.join(root,"backend/api/src/commerce/service.ts"),"utf8");
const routes=fs.readFileSync(path.join(root,"backend/api/src/commerce/routes.ts"),"utf8");
const app=fs.readFileSync(path.join(root,"apps/storefront/src/storefront-app.tsx"),"utf8");
const css=fs.readFileSync(path.join(root,"apps/storefront/src/styles.css"),"utf8");
const migration=fs.readFileSync(path.join(root,"database/migrations/202611240020-customer-experience.sql"),"utf8");
const repair=fs.readFileSync(path.join(root,"database/migrations/202611290142-customer-engagement-notifications.sql"),"utf8");
test("P260 exposes tenant-scoped customer communication preferences",()=>{
 assert.ok(service.includes("export async function getCustomerPreferences"));
 assert.ok(service.includes("export async function updateCustomerPreferences"));
 assert.ok(service.includes("commerce.customer_preferences"));
 assert.ok(routes.includes('"/commerce/customer/preferences"'));
 assert.ok(routes.includes("orderUpdates:z.boolean()"));
 assert.ok(migration.includes("CREATE TABLE IF NOT EXISTS commerce.customer_preferences"));
});
test("P260 records promotional email preference changes as versioned consent history",()=>{
 assert.ok(service.includes("commerce.customer_consents"));
 assert.ok(service.includes("'marketing_email','customer-marketing-v1'"));
 assert.ok(service.includes("policy_version,granted,source"));
});
test("P260 repairs forced tenant RLS policies for customer preferences, consents and privacy requests",()=>{
 assert.ok(migration.includes("current_setting(''app.tenant_id'',true), '''')"));
 for(const table of ["customer_preferences","customer_consents","customer_privacy_requests"]){
  assert.ok(repair.includes("ALTER TABLE commerce."+table+" FORCE ROW LEVEL SECURITY"));
  assert.ok(repair.includes("CREATE POLICY "+table+"_tenant_isolation"));
  assert.ok(repair.includes("NULLIF(current_setting('app.tenant_id',true),'')::uuid"));
 }
});
test("P260 queues order lifecycle notifications idempotently to verified active contacts only",()=>{
 assert.ok(service.includes("queueCustomerOrderNotificationInTransaction"));
 assert.ok(service.includes("COALESCE(p.order_updates,true) AS enabled"));
 assert.ok(service.includes("c.revoked_at IS NULL AND c.verified_at IS NOT NULL"));
 assert.ok(service.includes("ON CONFLICT(idempotency_key) WHERE idempotency_key IS NOT NULL DO NOTHING"));
 assert.ok(service.includes("CUSTOMER_ORDER_UPDATE"));
 for(const event of ['eventCode:"placed"','eventCode:"payment-confirmed"','eventCode:"payment-failed"','eventCode:"customer-cancelled"','eventCode:`store-status-${status}`'])
  assert.ok(service.includes(event),event);
});
test("P260 storefront provides order update, marketing email and locale preference controls",()=>{
 assert.ok(app.includes('"/commerce/customer/preferences"'));
 assert.ok(app.includes("Communication preferences"));
 assert.ok(app.includes("preferences.orderUpdates"));
 assert.ok(app.includes("preferences.promotions"));
 assert.ok(app.includes("preferredLocale"));
 assert.ok(app.includes("Save preferences"));
 assert.ok(css.includes(".preferences-section"));
});
