BEGIN;
ALTER TABLE finance.supplier_tds_rules DROP CONSTRAINT IF EXISTS supplier_tds_rules_no_pan_rate_policy_ck;
ALTER TABLE finance.supplier_tds_rules DROP COLUMN IF EXISTS rate_without_pan_basis_points,DROP COLUMN IF EXISTS pan_policy;
COMMIT;
