BEGIN;
ALTER TABLE tenant.integration_credentials ADD COLUMN IF NOT EXISTS is_enabled BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE tenant.integration_credentials ADD COLUMN IF NOT EXISTS disabled_at TIMESTAMPTZ;
ALTER TABLE tenant.integration_credentials ADD COLUMN IF NOT EXISTS disabled_by UUID REFERENCES identity.users(id);
CREATE INDEX IF NOT EXISTS integration_credentials_enabled_idx ON tenant.integration_credentials(tenant_id,provider_code) WHERE is_enabled=true;
COMMIT;
