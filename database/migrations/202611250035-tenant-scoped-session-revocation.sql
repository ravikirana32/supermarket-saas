BEGIN;
CREATE TABLE IF NOT EXISTS tenant.revoked_session_access (
  tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE CASCADE,
  session_id UUID NOT NULL REFERENCES identity.user_sessions(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE CASCADE,
  revoked_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  reason VARCHAR(40) NOT NULL CHECK(reason IN ('tenant_suspended','tenant_closed')),
  PRIMARY KEY(tenant_id,session_id)
);
CREATE INDEX IF NOT EXISTS revoked_session_access_user_idx ON tenant.revoked_session_access(tenant_id,user_id);
ALTER TABLE tenant.revoked_session_access ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant.revoked_session_access FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS revoked_session_access_isolation ON tenant.revoked_session_access;
CREATE POLICY revoked_session_access_isolation ON tenant.revoked_session_access
  USING (tenant_id = NULLIF(current_setting('app.tenant_id',true),'')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id',true),'')::uuid);
COMMIT;
