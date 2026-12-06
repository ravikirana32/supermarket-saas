BEGIN;
ALTER TABLE tenant.integration_credentials ADD COLUMN IF NOT EXISTS key_id VARCHAR(32) NOT NULL DEFAULT 'v1';
ALTER TABLE tenant.integration_credentials ADD CONSTRAINT integration_credentials_key_id_ck CHECK(key_id ~ '^[A-Za-z0-9_-]{1,32}$');
COMMIT;
