BEGIN;
CREATE TABLE IF NOT EXISTS tenant.integration_credentials(
 tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE CASCADE,
 provider_code VARCHAR(60) NOT NULL CHECK(provider_code ~ '^[a-zA-Z0-9_-]{2,60}$'),
 ciphertext_version SMALLINT NOT NULL CHECK(ciphertext_version=1),nonce VARCHAR(64) NOT NULL,auth_tag VARCHAR(64) NOT NULL,ciphertext TEXT NOT NULL,
 configured_by UUID NOT NULL REFERENCES identity.users(id),created_at TIMESTAMPTZ NOT NULL DEFAULT now(),updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 PRIMARY KEY(tenant_id,provider_code),CHECK(length(ciphertext)>0)
);
CREATE TABLE IF NOT EXISTS tenant.integration_credential_events(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE CASCADE,
 provider_code VARCHAR(60) NOT NULL,action VARCHAR(40) NOT NULL,actor_id UUID NOT NULL REFERENCES identity.users(id),created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS integration_credential_events_tenant_idx ON tenant.integration_credential_events(tenant_id,created_at DESC);
ALTER TABLE tenant.integration_credentials ENABLE ROW LEVEL SECURITY;ALTER TABLE tenant.integration_credentials FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS integration_credentials_tenant_isolation ON tenant.integration_credentials;
CREATE POLICY integration_credentials_tenant_isolation ON tenant.integration_credentials USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE tenant.integration_credential_events ENABLE ROW LEVEL SECURITY;ALTER TABLE tenant.integration_credential_events FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS integration_credential_events_tenant_isolation ON tenant.integration_credential_events;
CREATE POLICY integration_credential_events_tenant_isolation ON tenant.integration_credential_events USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
COMMIT;
