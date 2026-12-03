BEGIN;
ALTER TABLE finance.supplier_tds_certificates ADD COLUMN idempotency_key VARCHAR(120),ADD COLUMN request_fingerprint CHAR(64);
CREATE UNIQUE INDEX supplier_tds_certificate_submission_idempotency_uq ON finance.supplier_tds_certificates(tenant_id,idempotency_key) WHERE idempotency_key IS NOT NULL;
COMMIT;
