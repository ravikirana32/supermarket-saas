BEGIN;
ALTER TABLE finance.supplier_payments
 ADD COLUMN request_fingerprint CHAR(64),
 ADD COLUMN tds_section VARCHAR(20),
 ADD COLUMN tds_rate_basis_points INTEGER,
 ADD COLUMN tds_base_minor BIGINT NOT NULL DEFAULT 0 CHECK(tds_base_minor>=0),
 ADD COLUMN tds_amount_minor BIGINT NOT NULL DEFAULT 0 CHECK(tds_amount_minor>=0),
 ADD COLUMN tds_functional_minor BIGINT NOT NULL DEFAULT 0 CHECK(tds_functional_minor>=0),
 ADD COLUMN tds_account_id UUID,
 ADD COLUMN tds_certificate_number VARCHAR(100);
ALTER TABLE finance.supplier_payments
 ADD CONSTRAINT supplier_payment_tds_account_fk
 FOREIGN KEY(tds_account_id,tenant_id) REFERENCES finance.accounts(id,tenant_id) ON DELETE RESTRICT;
ALTER TABLE finance.supplier_payments
 ADD CONSTRAINT supplier_payment_tds_consistency_ck CHECK(
  (tds_amount_minor=0 AND tds_functional_minor=0 AND tds_account_id IS NULL AND tds_section IS NULL AND tds_rate_basis_points IS NULL)
  OR (tds_amount_minor>0 AND tds_functional_minor>0 AND tds_account_id IS NOT NULL
      AND tds_section IS NOT NULL AND tds_rate_basis_points BETWEEN 1 AND 10000
      AND tds_base_minor>0 AND tds_amount_minor<tds_base_minor+amount_minor)
 );
CREATE INDEX supplier_payments_tds_section_idx ON finance.supplier_payments(tenant_id,tds_section,payment_date)
 WHERE tds_amount_minor>0;
COMMIT;
