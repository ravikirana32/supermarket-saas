BEGIN;
DROP INDEX IF EXISTS finance.supplier_tds_certificate_submission_idempotency_uq;
ALTER TABLE finance.supplier_tds_certificates DROP COLUMN IF EXISTS request_fingerprint,DROP COLUMN IF EXISTS idempotency_key;
COMMIT;
