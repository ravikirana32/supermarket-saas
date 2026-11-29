BEGIN;
-- P275: subscription renewal preferences, idempotent lifecycle event history and dunning.
CREATE TABLE platform.subscription_billing_preferences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE CASCADE,
  subscription_id UUID NOT NULL REFERENCES platform.tenant_subscriptions(id) ON DELETE CASCADE,
  auto_renew BOOLEAN NOT NULL DEFAULT true,
  renewal_notice_days SMALLINT NOT NULL DEFAULT 7 CHECK (renewal_notice_days BETWEEN 1 AND 30),
  grace_period_days SMALLINT NOT NULL DEFAULT 7 CHECK (grace_period_days BETWEEN 1 AND 30),
  updated_by UUID REFERENCES identity.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id,subscription_id)
);
CREATE INDEX subscription_billing_preferences_tenant_idx
  ON platform.subscription_billing_preferences(tenant_id,updated_at DESC);
CREATE INDEX subscription_renewal_due_idx ON platform.tenant_subscriptions(status,current_period_end)
  WHERE status IN ('trialing','active','past_due');
CREATE INDEX subscription_invoice_dunning_idx ON platform.subscription_invoices(due_at,tenant_id)
  WHERE status='open' AND due_at IS NOT NULL;

CREATE TABLE platform.subscription_billing_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE RESTRICT,
  subscription_id UUID NOT NULL REFERENCES platform.tenant_subscriptions(id) ON DELETE RESTRICT,
  invoice_id UUID REFERENCES platform.subscription_invoices(id) ON DELETE RESTRICT,
  event_type VARCHAR(60) NOT NULL,
  idempotency_key VARCHAR(160) NOT NULL UNIQUE,
  recipient_count INTEGER NOT NULL DEFAULT 0 CHECK (recipient_count>=0),
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  actor_user_id UUID REFERENCES identity.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX subscription_billing_events_tenant_created_idx
  ON platform.subscription_billing_events(tenant_id,created_at DESC);
CREATE INDEX subscription_billing_events_subscription_idx
  ON platform.subscription_billing_events(subscription_id,created_at DESC);
CREATE INDEX subscription_billing_events_invoice_event_idx
  ON platform.subscription_billing_events(invoice_id,event_type);

CREATE OR REPLACE FUNCTION platform.reject_subscription_billing_event_mutation() RETURNS trigger LANGUAGE plpgsql AS $
BEGIN RAISE EXCEPTION 'SUBSCRIPTION_BILLING_EVENT_IMMUTABLE'; END $;
CREATE TRIGGER subscription_billing_event_immutable BEFORE UPDATE OR DELETE ON platform.subscription_billing_events
FOR EACH ROW EXECUTE FUNCTION platform.reject_subscription_billing_event_mutation();

INSERT INTO identity.permissions(code,description) VALUES
 ('platform.subscriptions.billing.read','View subscription renewal and dunning operations'),
 ('platform.subscriptions.billing.manage','Run subscription billing automation and manage renewal preferences')
ON CONFLICT (code) DO NOTHING;
INSERT INTO identity.role_permissions(role_id,permission_id)
 SELECT rp.role_id,p.id FROM identity.role_permissions rp
 JOIN identity.permissions existing ON existing.id=rp.permission_id AND existing.code='platform.subscriptions.manage'
 JOIN identity.permissions p ON p.code='platform.subscriptions.billing.manage'
 ON CONFLICT (role_id,permission_id) DO NOTHING;
INSERT INTO identity.role_permissions(role_id,permission_id)
 SELECT rp.role_id,p.id FROM identity.role_permissions rp
 JOIN identity.permissions existing ON existing.id=rp.permission_id AND existing.code='platform.tenants.read'
 JOIN identity.permissions p ON p.code='platform.subscriptions.billing.read'
 ON CONFLICT (role_id,permission_id) DO NOTHING;
COMMIT;
