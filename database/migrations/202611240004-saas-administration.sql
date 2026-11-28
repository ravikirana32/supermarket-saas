BEGIN;
CREATE SCHEMA IF NOT EXISTS platform;

CREATE TABLE platform.subscription_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(60) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  description TEXT,
  billing_interval VARCHAR(12) NOT NULL CHECK (billing_interval IN ('monthly','yearly')),
  currency_code CHAR(3) NOT NULL DEFAULT 'INR',
  price_minor BIGINT NOT NULL CHECK (price_minor >= 0),
  is_active BOOLEAN NOT NULL DEFAULT true,
  entitlements JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE platform.tenant_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE RESTRICT,
  plan_id UUID NOT NULL REFERENCES platform.subscription_plans(id) ON DELETE RESTRICT,
  status VARCHAR(16) NOT NULL CHECK (status IN ('trialing','active','past_due','suspended','cancelled')),
  starts_at TIMESTAMPTZ NOT NULL,
  current_period_start TIMESTAMPTZ NOT NULL,
  current_period_end TIMESTAMPTZ NOT NULL,
  cancelled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (current_period_end > current_period_start)
);
CREATE INDEX tenant_subscriptions_tenant_created_idx
  ON platform.tenant_subscriptions(tenant_id, created_at DESC);

CREATE TABLE platform.platform_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE CASCADE,
  role_id UUID NOT NULL REFERENCES identity.roles(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(user_id, role_id)
);

CREATE TABLE platform.audit_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id UUID REFERENCES identity.users(id) ON DELETE SET NULL,
  tenant_id UUID REFERENCES tenant.tenants(id) ON DELETE SET NULL,
  event_type VARCHAR(150) NOT NULL,
  entity_type VARCHAR(120),
  entity_id UUID,
  request_id VARCHAR(100),
  ip_address VARCHAR(64),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX platform_audit_tenant_created_idx ON platform.audit_events(tenant_id, created_at DESC);
CREATE INDEX platform_audit_actor_created_idx ON platform.audit_events(actor_user_id, created_at DESC);

-- Seed a starter plan only; pricing is intentionally configurable by platform operations.
INSERT INTO platform.subscription_plans
  (code, name, description, billing_interval, currency_code, price_minor, entitlements)
VALUES
  ('starter-monthly', 'Starter', 'Initial configurable starter plan', 'monthly', 'INR', 0,
   '{"stores":1,"users":5,"marketplace":false,"pos":true}'::jsonb)
ON CONFLICT (code) DO NOTHING;

-- Seed platform permission codes. Grant roles/users through controlled admin provisioning,
-- never from an unauthenticated public endpoint.
INSERT INTO identity.permissions (code, description) VALUES
 ('platform.tenants.read','View tenants in the SaaS control plane'),
 ('platform.tenants.create','Provision tenant accounts'),
 ('platform.tenants.manage','Manage tenant lifecycle'),
 ('platform.subscriptions.manage','Manage tenant subscriptions'),
 ('organization.create','Create organizations inside a tenant'),
 ('organization.update','Update organizations inside a tenant'),
 ('organization.read','View organizations inside a tenant')
ON CONFLICT (code) DO NOTHING;

COMMIT;
