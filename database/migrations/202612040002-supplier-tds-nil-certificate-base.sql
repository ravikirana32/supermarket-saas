BEGIN;
ALTER TABLE finance.supplier_payments DROP CONSTRAINT supplier_payment_tds_consistency_ck;
ALTER TABLE finance.supplier_payments ADD CONSTRAINT supplier_payment_tds_consistency_ck CHECK(
 (tds_amount_minor=0 AND tds_functional_minor=0 AND tds_account_id IS NULL
   AND ((tds_base_minor=0 AND tds_section IS NULL AND tds_rate_basis_points IS NULL)
     OR (tds_base_minor>0 AND tds_section IS NOT NULL AND tds_rate_basis_points=0
       AND tds_rule_id IS NOT NULL AND tds_certificate_number IS NOT NULL)))
 OR
 (tds_amount_minor>0 AND tds_functional_minor>0 AND tds_account_id IS NOT NULL
   AND tds_section IS NOT NULL AND tds_rate_basis_points BETWEEN 1 AND 10000
   AND tds_base_minor>0 AND tds_amount_minor<tds_base_minor+amount_minor)
);
DROP INDEX IF EXISTS finance.supplier_payments_tds_section_idx;
CREATE INDEX supplier_payments_tds_section_idx ON finance.supplier_payments(tenant_id,tds_section,payment_date) WHERE tds_base_minor>0;
COMMIT;
