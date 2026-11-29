BEGIN;
-- P276: auditable plan changes, proration invoices and downgrade credit-note linkage.
ALTER TABLE platform.subscription_invoices
  ADD COLUMN invoice_kind VARCHAR(20) NOT NULL DEFAULT 'subscription'
  CHECK (invoice_kind IN ('subscription','proration'));
CREATE INDEX subscription_invoice_kind_idx
  ON platform.subscription_invoices(tenant_id,invoice_kind,created_at DESC);

CREATE TABLE platform.subscription_plan_changes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE RESTRICT,
  subscription_id UUID NOT NULL REFERENCES platform.tenant_subscriptions(id) ON DELETE RESTRICT,
  from_plan_id UUID NOT NULL REFERENCES platform.subscription_plans(id) ON DELETE RESTRICT,
  to_plan_id UUID NOT NULL REFERENCES platform.subscription_plans(id) ON DELETE RESTRICT,
  effective_at TIMESTAMPTZ NOT NULL,
  status VARCHAR(24) NOT NULL CHECK (status IN ('pending_payment','scheduled','applied','cancelled')),
  proration_delta_minor BIGINT NOT NULL DEFAULT 0,
  proration_invoice_id UUID REFERENCES platform.subscription_invoices(id) ON DELETE RESTRICT,
  credit_note_id UUID REFERENCES platform.subscription_credit_notes(id) ON DELETE RESTRICT,
  idempotency_key VARCHAR(160) NOT NULL UNIQUE,
  requested_by UUID REFERENCES identity.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  applied_at TIMESTAMPTZ,
  CHECK (from_plan_id<>to_plan_id),
  CHECK (status<>'pending_payment' OR proration_invoice_id IS NOT NULL),
  CHECK (status<>'scheduled' OR proration_invoice_id IS NULL)
);
CREATE UNIQUE INDEX subscription_plan_change_pending_unique
  ON platform.subscription_plan_changes(subscription_id)
  WHERE status IN ('pending_payment','scheduled');
CREATE INDEX subscription_plan_change_effective_idx
  ON platform.subscription_plan_changes(status,effective_at);
CREATE INDEX subscription_plan_change_tenant_idx
  ON platform.subscription_plan_changes(tenant_id,created_at DESC);
COMMIT;
