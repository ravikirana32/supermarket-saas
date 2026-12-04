BEGIN;
ALTER TABLE finance.supplier_tds_rules ADD COLUMN pan_policy VARCHAR(32) NOT NULL DEFAULT 'optional' CHECK(pan_policy IN ('optional','require_finance_accepted_pan','apply_no_pan_rate'));
ALTER TABLE finance.supplier_tds_rules ADD COLUMN rate_without_pan_basis_points INTEGER CHECK(rate_without_pan_basis_points IS NULL OR rate_without_pan_basis_points BETWEEN 1 AND 10000);
ALTER TABLE finance.supplier_tds_rules ADD CONSTRAINT supplier_tds_rules_no_pan_rate_policy_ck CHECK(pan_policy<>'apply_no_pan_rate' OR rate_without_pan_basis_points IS NOT NULL);
COMMIT;
