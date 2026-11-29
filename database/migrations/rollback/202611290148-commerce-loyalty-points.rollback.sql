BEGIN;
DROP TABLE IF EXISTS commerce.loyalty_point_lots;
DROP TRIGGER IF EXISTS loyalty_transactions_immutable ON commerce.loyalty_transactions;
DROP FUNCTION IF EXISTS commerce.reject_loyalty_transaction_mutation();
DROP TABLE IF EXISTS commerce.loyalty_transactions;
DROP TABLE IF EXISTS commerce.loyalty_accounts;
DROP TABLE IF EXISTS commerce.loyalty_programs;
ALTER TABLE commerce.orders DROP COLUMN IF EXISTS loyalty_discount_minor,DROP COLUMN IF EXISTS loyalty_points_redeemed;
COMMIT;
