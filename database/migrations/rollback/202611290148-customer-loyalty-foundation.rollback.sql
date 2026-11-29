BEGIN;
DROP TABLE IF EXISTS commerce.loyalty_ledger;
DROP TABLE IF EXISTS commerce.loyalty_accounts;
DROP TABLE IF EXISTS commerce.loyalty_programs;
DROP FUNCTION IF EXISTS commerce.reject_loyalty_ledger_mutation();
COMMIT;
