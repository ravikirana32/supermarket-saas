BEGIN;
DROP TABLE IF EXISTS commerce.loyalty_point_transfers;
DROP FUNCTION IF EXISTS commerce.reject_loyalty_point_transfer_mutation();
ALTER TABLE commerce.loyalty_ledger DROP CONSTRAINT IF EXISTS loyalty_ledger_entry_type_check;
ALTER TABLE commerce.loyalty_ledger ADD CONSTRAINT loyalty_ledger_entry_type_check
 CHECK(entry_type IN ('earn','redeem','adjustment','expire','referral'));
COMMIT;
