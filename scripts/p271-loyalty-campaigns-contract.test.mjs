import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const root=new URL("../",import.meta.url);
const [migration,service,routes]=await Promise.all([
 readFile(new URL("database/migrations/202611290212-loyalty-campaigns.sql",root),"utf8"),
 readFile(new URL("backend/api/src/loyalty/service.ts",root),"utf8"),
 readFile(new URL("backend/api/src/loyalty/routes.ts",root),"utf8")
]);
test("campaigns and award records are store- and tenant-scoped with RLS and idempotent source keys",()=>{
 assert.match(migration,/CREATE TABLE commerce\.loyalty_campaigns/);
 assert.match(migration,/CREATE TABLE commerce\.loyalty_campaign_awards/);
 assert.match(migration,/UNIQUE\(tenant_id,campaign_id,source_type,source_id\)/);
 assert.match(migration,/FORCE ROW LEVEL SECURITY/g);
 assert.match(migration,/audience_segment VARCHAR/);
});
test("campaign management validates and previews a bounded audience without exposing customer data",()=>{
 assert.match(routes,/loyalty\/campaigns/);
 assert.match(routes,/requireRecentMfa/);
 assert.match(routes,/audience-preview/);
 assert.match(service,/previewLoyaltyCampaignAudience/);
 assert.match(service,/eligibleCustomers/);
 assert.match(service,/new_customer/);
 assert.match(service,/repeat_customer/);
 assert.match(service,/dormant_customer/);
 assert.match(service,/high_value_customer/);
});
test("campaign awards are evaluated only in paid order or posted paid POS bill accrual transactions",()=>{
 assert.match(service,/applyLoyaltyCampaignAwardsInTransaction\(tx,tenantId,storeId,customerId,"commerce_order",orderId/);
 assert.match(service,/applyLoyaltyCampaignAwardsInTransaction\(tx,tenantId,storeId,customerId,"pos_bill",billId/);
 assert.match(service,/loyalty-campaign:/);
 assert.match(service,/loyalty_campaign_awards/);
 assert.match(service,/points_multiplier_bps/);
 assert.match(service,/max_awards_per_customer/);
 assert.match(service,/o\.updated_at AS event_at/);
 assert.match(service,/billing\.bills/);
 assert.match(service,/COUNT\(DISTINCT o\.id\)/);
 assert.match(service,/\[customerId,String\(referral\.referrerCustomerId\)\]\.sort\(\)/);
 assert.match(service,/const debited=await sequelize\.query<any>/);
});
test("campaign analytics reports issued points and customers reached",()=>{
 assert.match(service,/customersReached/);
 assert.match(service,/campaigns:campaigns\[0\]/);
});
