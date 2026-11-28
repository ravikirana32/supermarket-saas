BEGIN;
ALTER TABLE identity.user_sessions ADD COLUMN IF NOT EXISTS mfa_verified_at TIMESTAMPTZ;
CREATE TABLE IF NOT EXISTS identity.mfa_login_challenges (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS mfa_login_challenges_expiry_idx ON identity.mfa_login_challenges(expires_at);
CREATE TABLE IF NOT EXISTS platform.security_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id UUID REFERENCES identity.users(id) ON DELETE SET NULL,
  tenant_id UUID REFERENCES tenant.tenants(id) ON DELETE SET NULL,
  event_type VARCHAR(150) NOT NULL,
  outcome VARCHAR(24) NOT NULL CHECK (outcome IN ('success','failure','blocked','challenge')),
  request_id VARCHAR(100), ip_address VARCHAR(64), user_agent TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS security_events_actor_created_idx ON platform.security_events(actor_user_id,created_at DESC);
CREATE INDEX IF NOT EXISTS security_events_tenant_created_idx ON platform.security_events(tenant_id,created_at DESC);
CREATE TABLE IF NOT EXISTS platform.api_rate_limit_buckets (
  bucket_key VARCHAR(200) PRIMARY KEY, window_started_at TIMESTAMPTZ NOT NULL,
  request_count INTEGER NOT NULL CHECK(request_count>=0), updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
INSERT INTO identity.permissions(code,description) VALUES
 ('identity.roles.manage','Manage tenant roles and permission assignments'),
 ('platform.roles.manage','Manage platform role assignments'),
 ('platform.security.events.read','Read platform security events'),
 ('store.roles.manage','Manage store-level role assignments')
ON CONFLICT(code) DO NOTHING;

-- Establish a tenant-owner role so the first tenant member can administer RBAC.
INSERT INTO identity.roles(code,name) VALUES('tenant-owner','Tenant Owner')
ON CONFLICT(code) DO UPDATE SET name=EXCLUDED.name;
INSERT INTO identity.role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM identity.roles r CROSS JOIN identity.permissions p
WHERE r.code='tenant-owner' AND p.code NOT LIKE 'platform.%'
ON CONFLICT(role_id,permission_id) DO NOTHING;
-- Existing tenants are bootstrapped explicitly with scripts/bootstrap-tenant-owner.mjs;
-- do not infer ownership from membership creation order.
COMMIT;
