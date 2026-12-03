BEGIN;
DELETE FROM identity.permissions WHERE code IN ('platform.marketplace.route.read','platform.marketplace.route.manage');
DROP TABLE IF EXISTS marketplace.razorpay_webhook_events;
DROP TABLE IF EXISTS marketplace.razorpay_webhook_lookup;
DROP TABLE IF EXISTS marketplace.parent_payment_refunds;
DROP TABLE IF EXISTS marketplace.parent_payment_transfers;
DROP TABLE IF EXISTS marketplace.parent_payment_attempts;
DROP TABLE IF EXISTS marketplace.razorpay_route_accounts;
COMMIT;
