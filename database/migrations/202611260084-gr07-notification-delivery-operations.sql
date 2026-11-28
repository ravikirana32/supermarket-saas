BEGIN;
INSERT INTO identity.permissions(code,description) VALUES ('platform.notifications.delivery.read','Read tenant notification delivery status and attempt history') ON CONFLICT(code) DO NOTHING;
INSERT INTO identity.role_permissions(role_id,permission_id)
SELECT rp.role_id,pnew.id
  FROM identity.role_permissions rp
  JOIN identity.permissions pmanage ON pmanage.id=rp.permission_id AND pmanage.code='platform.roles.manage'
  CROSS JOIN identity.permissions pnew
 WHERE pnew.code='platform.notifications.delivery.read'
ON CONFLICT(role_id,permission_id) DO NOTHING;

ALTER TABLE identity.notification_outbox
  DROP CONSTRAINT IF EXISTS notification_outbox_status_check;
ALTER TABLE identity.notification_outbox
  ADD CONSTRAINT notification_outbox_status_check
  CHECK (status IN ('pending','processing','sent','failed','cancelled','dead_letter'));

CREATE TABLE IF NOT EXISTS identity.notification_delivery_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  outbox_id UUID NOT NULL REFERENCES identity.notification_outbox(id) ON DELETE RESTRICT,
  tenant_id UUID REFERENCES tenant.tenants(id) ON DELETE CASCADE,
  attempt_number INTEGER NOT NULL CHECK (attempt_number > 0),
  event_type VARCHAR(24) NOT NULL CHECK (event_type IN ('claimed','sent','failed','dead_letter','lease_recovered')),
  error_code VARCHAR(80),
  provider_message_id VARCHAR(200),
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(outbox_id, attempt_number, event_type)
);
CREATE INDEX IF NOT EXISTS notification_delivery_attempts_tenant_idx
  ON identity.notification_delivery_attempts(tenant_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS notification_delivery_attempts_outbox_idx
  ON identity.notification_delivery_attempts(outbox_id, occurred_at DESC);

CREATE OR REPLACE FUNCTION identity.reject_notification_delivery_attempt_mutation()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'notification delivery attempts are append-only'; END;
$$;
DROP TRIGGER IF EXISTS notification_delivery_attempts_immutable ON identity.notification_delivery_attempts;
CREATE TRIGGER notification_delivery_attempts_immutable
BEFORE UPDATE OR DELETE ON identity.notification_delivery_attempts
FOR EACH ROW EXECUTE FUNCTION identity.reject_notification_delivery_attempt_mutation();

ALTER TABLE identity.notification_delivery_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity.notification_delivery_attempts FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS notification_delivery_attempts_tenant_policy ON identity.notification_delivery_attempts;
CREATE POLICY notification_delivery_attempts_tenant_policy ON identity.notification_delivery_attempts
USING (tenant_id IS NULL OR tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
WITH CHECK (tenant_id IS NULL OR tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
COMMIT;
