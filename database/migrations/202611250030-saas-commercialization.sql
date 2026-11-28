BEGIN;
-- P30 SaaS commercialization. Shared-schema tenancy; platform records are not tenant RLS scoped.
CREATE TABLE platform.plan_entitlements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id UUID NOT NULL REFERENCES platform.subscription_plans(id) ON DELETE CASCADE,
  feature_code VARCHAR(100) NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT true,
  limit_value BIGINT,
  UNIQUE(plan_id, feature_code),
  CHECK (limit_value IS NULL OR limit_value >= 0)
);
CREATE TABLE platform.tenant_usage_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE CASCADE,
  metric_code VARCHAR(100) NOT NULL,
  quantity BIGINT NOT NULL CHECK (quantity > 0),
  idempotency_key VARCHAR(160) NOT NULL,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  UNIQUE(tenant_id, metric_code, idempotency_key)
);
CREATE INDEX tenant_usage_period_idx ON platform.tenant_usage_events(tenant_id, metric_code, occurred_at);
CREATE TABLE platform.usage_period_snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE CASCADE,
  subscription_id UUID NOT NULL REFERENCES platform.tenant_subscriptions(id) ON DELETE RESTRICT,
  period_start TIMESTAMPTZ NOT NULL,
  period_end TIMESTAMPTZ NOT NULL,
  metrics JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(subscription_id, period_start, period_end),
  CHECK(period_end > period_start)
);
CREATE SEQUENCE platform.subscription_invoice_number_seq START 1;
CREATE TABLE platform.subscription_invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE RESTRICT,
  subscription_id UUID NOT NULL REFERENCES platform.tenant_subscriptions(id) ON DELETE RESTRICT,
  invoice_number VARCHAR(80) NOT NULL,
  status VARCHAR(20) NOT NULL CHECK(status IN ('draft','open','paid','void','uncollectible')),
  currency_code CHAR(3) NOT NULL,
  subtotal_minor BIGINT NOT NULL CHECK(subtotal_minor >= 0),
  tax_minor BIGINT NOT NULL DEFAULT 0 CHECK(tax_minor >= 0),
  total_minor BIGINT NOT NULL CHECK(total_minor >= 0),
  period_start TIMESTAMPTZ NOT NULL,
  period_end TIMESTAMPTZ NOT NULL,
  due_at TIMESTAMPTZ,
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(tenant_id, invoice_number),
  CHECK(total_minor = subtotal_minor + tax_minor),
  CHECK(period_end > period_start)
);
CREATE TABLE platform.subscription_invoice_lines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id UUID NOT NULL REFERENCES platform.subscription_invoices(id) ON DELETE RESTRICT,
  description VARCHAR(240) NOT NULL,
  quantity NUMERIC(14,3) NOT NULL CHECK(quantity > 0),
  unit_amount_minor BIGINT NOT NULL CHECK(unit_amount_minor >= 0),
  amount_minor BIGINT NOT NULL CHECK(amount_minor >= 0)
);
CREATE TABLE platform.subscription_payment_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id UUID NOT NULL REFERENCES platform.subscription_invoices(id) ON DELETE RESTRICT,
  provider_code VARCHAR(60) NOT NULL,
  provider_reference VARCHAR(180),
  status VARCHAR(20) NOT NULL CHECK(status IN ('pending','succeeded','failed')),
  amount_minor BIGINT NOT NULL CHECK(amount_minor > 0),
  currency_code CHAR(3) NOT NULL,
  idempotency_key VARCHAR(160) NOT NULL UNIQUE,
  failure_code VARCHAR(100),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  confirmed_at TIMESTAMPTZ
);
CREATE TABLE platform.provider_webhook_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_code VARCHAR(60) NOT NULL,
  provider_event_id VARCHAR(180) NOT NULL,
  payload_hash CHAR(64) NOT NULL,
  processed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(provider_code, provider_event_id)
);
CREATE TABLE platform.tenant_domains (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE CASCADE,
  domain_name VARCHAR(253) NOT NULL UNIQUE,
  status VARCHAR(20) NOT NULL CHECK(status IN ('pending','verified','active','failed')),
  verification_token VARCHAR(100) NOT NULL,
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE platform.feature_flags (
  flag_code VARCHAR(100) PRIMARY KEY,
  description TEXT NOT NULL,
  default_enabled BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE platform.tenant_feature_flags (
  tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE CASCADE,
  flag_code VARCHAR(100) NOT NULL REFERENCES platform.feature_flags(flag_code) ON DELETE CASCADE,
  enabled BOOLEAN NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY(tenant_id, flag_code)
);
CREATE TABLE platform.subscription_credit_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id UUID NOT NULL REFERENCES platform.subscription_invoices(id) ON DELETE RESTRICT,
  amount_minor BIGINT NOT NULL CHECK(amount_minor > 0),
  reason VARCHAR(500) NOT NULL,
  created_by UUID REFERENCES identity.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE platform.tenant_subscriptions
  ADD COLUMN IF NOT EXISTS trial_ends_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS grace_ends_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS cancel_at_period_end BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS updated_by UUID REFERENCES identity.users(id);
ALTER TABLE platform.tenant_subscriptions DROP CONSTRAINT IF EXISTS tenant_subscriptions_status_check;
ALTER TABLE platform.tenant_subscriptions ADD CONSTRAINT tenant_subscriptions_status_check
 CHECK(status IN ('trialing','active','past_due','suspended','cancelled','expired'));
INSERT INTO identity.permissions(code,description) VALUES
 ('platform.plans.read','View SaaS subscription plans'),
 ('platform.plans.manage','Create and update SaaS subscription plans'),
 ('subscription.read','View tenant subscription and usage'),
 ('subscription.usage.write','Record tenant usage events'),
 ('subscription.payment.manage','Create subscription payment attempts'),
 ('subscription.manage','Manage tenant feature flags'),
 ('storefront.settings.update','Manage tenant storefront domain configuration')
ON CONFLICT(code) DO NOTHING;
INSERT INTO identity.role_permissions(role_id,permission_id)
 SELECT rp.role_id,p.id FROM identity.role_permissions rp
 JOIN identity.permissions existing ON existing.id=rp.permission_id AND existing.code IN ('storefront.manage','organization.update')
 JOIN identity.permissions p ON p.code IN ('subscription.read','subscription.usage.write','subscription.payment.manage','subscription.manage','storefront.settings.update')
 ON CONFLICT(role_id,permission_id) DO NOTHING;
-- Carry forward existing platform administrator permissions to the new plan-management endpoints.
INSERT INTO identity.role_permissions(role_id,permission_id)
 SELECT rp.role_id,p.id FROM identity.role_permissions rp
 JOIN identity.permissions existing ON existing.id=rp.permission_id AND existing.code='platform.tenants.read'
 JOIN identity.permissions p ON p.code='platform.plans.read'
 ON CONFLICT(role_id,permission_id) DO NOTHING;
INSERT INTO identity.role_permissions(role_id,permission_id)
 SELECT rp.role_id,p.id FROM identity.role_permissions rp
 JOIN identity.permissions existing ON existing.id=rp.permission_id AND existing.code='platform.subscriptions.manage'
 JOIN identity.permissions p ON p.code='platform.plans.manage'
 ON CONFLICT(role_id,permission_id) DO NOTHING;
INSERT INTO platform.feature_flags(flag_code,description,default_enabled) VALUES
 ('ai_features','AI-assisted product features; explicitly opt-in only',false),
 ('marketplace','Marketplace access',false),
 ('advanced_analytics','Advanced analytics access',false)
ON CONFLICT(flag_code) DO NOTHING;
INSERT INTO platform.plan_entitlements(plan_id,feature_code,enabled,limit_value)
SELECT id,'stores',true,1 FROM platform.subscription_plans WHERE code='starter-monthly'
ON CONFLICT(plan_id,feature_code) DO NOTHING;
INSERT INTO platform.plan_entitlements(plan_id,feature_code,enabled,limit_value)
SELECT id,'users',true,5 FROM platform.subscription_plans WHERE code='starter-monthly'
ON CONFLICT(plan_id,feature_code) DO NOTHING;
CREATE INDEX subscription_invoice_tenant_created_idx ON platform.subscription_invoices(tenant_id,created_at DESC);
CREATE INDEX subscription_payment_invoice_idx ON platform.subscription_payment_attempts(invoice_id,created_at DESC);
CREATE INDEX tenant_domains_tenant_idx ON platform.tenant_domains(tenant_id);
COMMIT;
