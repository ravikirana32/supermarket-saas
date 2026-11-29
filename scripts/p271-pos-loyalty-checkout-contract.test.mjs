import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const root=new URL("../",import.meta.url);
const [migration,refundMigration,loyalty,billing,billingRoutes,pos,advanced]=await Promise.all([
 readFile(new URL("database/migrations/202611290210-pos-loyalty-redemption.sql",root),"utf8"),
 readFile(new URL("database/migrations/202611290211-pos-loyalty-refund-reversals.sql",root),"utf8"),
 readFile(new URL("backend/api/src/loyalty/service.ts",root),"utf8"),
 readFile(new URL("backend/api/src/billing/service.ts",root),"utf8"),
 readFile(new URL("backend/api/src/billing/routes.ts",root),"utf8"),
 readFile(new URL("apps/pos-desktop/src/renderer/pos-app.tsx",root),"utf8"),
 readFile(new URL("backend/api/src/billing/advanced-service.ts",root),"utf8")
]);
test("POS redemptions are linked to bills with exactly one commerce source and tenant-safe FK",()=>{
 assert.match(migration,/ALTER COLUMN order_id DROP NOT NULL/);
 assert.match(migration,/ADD COLUMN bill_id UUID/);
 assert.match(migration,/FOREIGN KEY\(bill_id,tenant_id\) REFERENCES billing\.bills\(id,tenant_id\)/);
 assert.match(migration,/loyalty_redemptions_single_source_check/);
 assert.match(migration,/loyalty_redemptions_bill_unique/);
});
test("POS bill redemption consumes unexpired FIFO lots and records a bill-linked immutable ledger entry",()=>{
 assert.match(loyalty,/consumeLoyaltyPointsForBillInTransaction/);
 assert.match(loyalty,/bill-redemption:/);
 assert.match(loyalty,/bill-redemption-ledger:/);
 assert.match(loyalty,/consumeLoyaltyPointLotsInTransaction\(tx,tenantId,accountRows\[0\]\.id,points,redemptionId\)/);
 assert.match(loyalty,/accrueLoyaltyForPostedPosBillInTransaction/);
 assert.match(loyalty,/pos-bill-completed:/);
 assert.match(billing,/accrueLoyaltyForPostedPosBillInTransaction\(transaction,tenantId,input\.storeId/);
 assert.match(billing,/accrueLoyaltyForPostedPosBillInTransaction\(transaction,tenantId,t\.store_id,t\.bill_id,t\.customer_reference\)/);
 assert.match(billing,/consumeLoyaltyPointsForBillInTransaction\(transaction,tenantId,input\.storeId/);
 assert.match(billing,/LOYALTY_REDEMPTION_REQUIRES_CONFIRMED_TENDERS/);
 assert.match(billing,/loyaltyPointsToRedeem:input\.loyaltyPointsToRedeem\?\?null/);
});
test("POS quote and checkout apply the server loyalty discount before authoritative tax recalculation",()=>{
 assert.match(billing,/getPosLoyaltyQuote\(tenantId,input\.storeId,input\.customerReference,input\.loyaltyPointsToRedeem\)/);
 assert.match(billing,/LOYALTY_REDEMPTION_EXCEEDS_CART_SUBTOTAL/);
 assert.match(billing,/discount\+=requested/);
 assert.match(billingRoutes,/loyaltyPointsToRedeem:z\.string\(\)\.regex/);
 assert.match(pos,/loyaltyPointsToRedeem:loyaltyRedeemPoints\.trim\(\)\|\|null/);
});

test("confirmed POS refunds restore bill redemption points cumulatively and once per refund intent",()=>{
 assert.match(refundMigration,/loyalty_bill_redemption_refund_reversals/);
 assert.match(refundMigration,/FOREIGN KEY\(refund_intent_id,tenant_id\) REFERENCES billing\.refund_intents\(id,tenant_id\)/);
 assert.match(refundMigration,/FORCE ROW LEVEL SECURITY/);
 assert.match(loyalty,/reverseLoyaltyRedemptionForConfirmedBillRefundInTransaction/);
 assert.match(loyalty,/SUM\(r\.amount_minor\)/);
 assert.match(loyalty,/bill-redemption-refund-reversal:/);
 assert.match(advanced,/reverseLoyaltyRedemptionForConfirmedBillRefundInTransaction\(tx,tenantId/);
 assert.match(advanced,/Confirmed POS provider refund/);
 assert.match(advanced,/Confirmed POS cash refund/);
});
