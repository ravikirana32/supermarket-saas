BEGIN;
ALTER TABLE tenant.integration_credentials DROP CONSTRAINT IF EXISTS integration_credentials_key_id_ck;
ALTER TABLE tenant.integration_credentials DROP COLUMN IF EXISTS key_id;
COMMIT;
