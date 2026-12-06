BEGIN;
DROP INDEX IF EXISTS tenant.integration_credentials_enabled_idx;
ALTER TABLE tenant.integration_credentials DROP COLUMN IF EXISTS disabled_by;
ALTER TABLE tenant.integration_credentials DROP COLUMN IF EXISTS disabled_at;
ALTER TABLE tenant.integration_credentials DROP COLUMN IF EXISTS is_enabled;
COMMIT;
