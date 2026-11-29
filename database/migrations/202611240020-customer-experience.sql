BEGIN;
CREATE TABLE IF NOT EXISTS commerce.customer_preferences (
 tenant_id UUID NOT NULL,
 customer_id UUID NOT NULL,
 order_updates BOOLEAN NOT NULL DEFAULT true,
 promotions BOOLEAN NOT NULL DEFAULT false,
 preferred_locale VARCHAR(20),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 PRIMARY KEY(tenant_id,customer_id),
 FOREIGN KEY (tenant_id,customer_id) REFERENCES commerce.customers(tenant_id,id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS commerce.customer_consents (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 customer_id UUID NOT NULL,
 consent_type VARCHAR(40) NOT NULL CHECK(consent_type IN ('terms','privacy','marketing_email','marketing_sms')),
 policy_version VARCHAR(40) NOT NULL,
 granted BOOLEAN NOT NULL,
 captured_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 source VARCHAR(30) NOT NULL DEFAULT 'mobile',
 FOREIGN KEY (tenant_id,customer_id) REFERENCES commerce.customers(tenant_id,id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS customer_consents_history_idx ON commerce.customer_consents(tenant_id,customer_id,captured_at DESC);
CREATE TABLE IF NOT EXISTS commerce.customer_privacy_requests (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 customer_id UUID NOT NULL,
 request_type VARCHAR(20) NOT NULL CHECK(request_type IN ('export','deletion')),
 status VARCHAR(20) NOT NULL DEFAULT 'requested' CHECK(status IN ('requested','processing','completed','rejected')),
 reason TEXT,
 requested_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 completed_at TIMESTAMPTZ,
 FOREIGN KEY (tenant_id,customer_id) REFERENCES commerce.customers(tenant_id,id) ON DELETE RESTRICT
);
CREATE TABLE IF NOT EXISTS commerce.customer_invites (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE CASCADE,
 token_hash CHAR(64) NOT NULL UNIQUE,
 email VARCHAR(320),
 phone VARCHAR(32),
 expires_at TIMESTAMPTZ NOT NULL,
 accepted_at TIMESTAMPTZ,
 created_by UUID NOT NULL REFERENCES identity.users(id),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS customer_invites_tenant_idx ON commerce.customer_invites(tenant_id,expires_at);
CREATE TABLE IF NOT EXISTS identity.password_reset_tokens (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE CASCADE,
 token_hash CHAR(64) NOT NULL UNIQUE,
 expires_at TIMESTAMPTZ NOT NULL,
 consumed_at TIMESTAMPTZ,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS identity.notification_outbox (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID REFERENCES tenant.tenants(id) ON DELETE CASCADE,
 user_id UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 channel VARCHAR(20) NOT NULL CHECK(channel IN ('email','sms','push')),
 template_code VARCHAR(80) NOT NULL,
 destination VARCHAR(320) NOT NULL,
 payload JSONB NOT NULL DEFAULT '{}'::jsonb,
 status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','processing','sent','failed','cancelled')),
 attempts INTEGER NOT NULL DEFAULT 0,
 available_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 sent_at TIMESTAMPTZ,
 last_error_code VARCHAR(80),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS notification_outbox_pending_idx ON identity.notification_outbox(status,available_at) WHERE status IN ('pending','failed');
-- Invitation tokens are 256-bit random capabilities. The invite table is intentionally
-- queried by token hash during public acceptance; never expose token hashes or list it.
-- All management access remains protected by tenant authorization in the API.
-- Customer role is deliberately least-privilege and cannot access store operations.
INSERT INTO identity.roles(code,name) VALUES('customer','Customer') ON CONFLICT(code) DO NOTHING;
INSERT INTO identity.permissions(code,description) VALUES
 ('commerce.cart.manage','Manage own customer cart and checkout'),
 ('commerce.order.read','Read own customer orders'),
 ('commerce.customer.profile.manage','Manage own customer profile and privacy requests')
ON CONFLICT(code) DO NOTHING;
INSERT INTO identity.role_permissions(role_id,permission_id)
 SELECT r.id,p.id FROM identity.roles r CROSS JOIN identity.permissions p
 WHERE r.code='customer' AND p.code IN ('commerce.cart.manage','commerce.order.read','commerce.customer.profile.manage')
 ON CONFLICT(role_id,permission_id) DO NOTHING;
-- Existing tenant roles already authorized to manage commerce carts may access
-- the authenticated customer's own profile endpoints, still scoped by user ID.
INSERT INTO identity.role_permissions(role_id,permission_id)
 SELECT rp.role_id,p.id FROM identity.role_permissions rp
 JOIN identity.permissions cartp ON cartp.id=rp.permission_id AND cartp.code='commerce.cart.manage'
 JOIN identity.permissions p ON p.code='commerce.customer.profile.manage'
 ON CONFLICT(role_id,permission_id) DO NOTHING;
DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['customer_preferences','customer_consents','customer_privacy_requests']
 LOOP
  EXECUTE format('ALTER TABLE commerce.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE commerce.%I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('CREATE POLICY %I ON commerce.%I USING (tenant_id = NULLIF(current_setting(''app.tenant_id'',true), '''')::uuid) WITH CHECK (tenant_id = NULLIF(current_setting(''app.tenant_id'',true), '''')::uuid)',t||'_tenant_isolation',t);
 END LOOP;
END $$;
COMMIT;
