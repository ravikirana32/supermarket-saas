BEGIN;
INSERT INTO identity.permissions(code,description)
VALUES ('platform.notifications.delivery.recover','Requeue a reviewed dead-letter notification for bounded delivery recovery')
ON CONFLICT(code) DO NOTHING;
INSERT INTO identity.role_permissions(role_id,permission_id)
SELECT rp.role_id,pnew.id FROM identity.role_permissions rp
JOIN identity.permissions pmanage ON pmanage.id=rp.permission_id AND pmanage.code='platform.roles.manage'
CROSS JOIN identity.permissions pnew WHERE pnew.code='platform.notifications.delivery.recover'
ON CONFLICT(role_id,permission_id) DO NOTHING;

ALTER TABLE identity.notification_outbox
  ADD COLUMN IF NOT EXISTS operator_requeue_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE identity.notification_outbox
  DROP CONSTRAINT IF EXISTS notification_outbox_operator_requeue_count_check;
ALTER TABLE identity.notification_outbox
  ADD CONSTRAINT notification_outbox_operator_requeue_count_check
  CHECK (operator_requeue_count BETWEEN 0 AND 3);

CREATE TABLE IF NOT EXISTS identity.notification_delivery_recovery_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  outbox_id UUID NOT NULL REFERENCES identity.notification_outbox(id) ON DELETE RESTRICT,
  tenant_id UUID REFERENCES tenant.tenants(id) ON DELETE CASCADE,
  actor_user_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
  recovery_number INTEGER NOT NULL CHECK (recovery_number BETWEEN 1 AND 3),
  reason TEXT NOT NULL CHECK (length(btrim(reason)) BETWEEN 8 AND 500),
  previous_attempts INTEGER NOT NULL CHECK (previous_attempts >= 0),
  previous_max_attempts INTEGER NOT NULL CHECK (previous_max_attempts > 0),
  new_max_attempts INTEGER NOT NULL CHECK (new_max_attempts > previous_max_attempts),
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(outbox_id,recovery_number)
);
CREATE INDEX IF NOT EXISTS notification_delivery_recovery_tenant_idx
 ON identity.notification_delivery_recovery_events(tenant_id,occurred_at DESC);
CREATE OR REPLACE FUNCTION identity.reject_notification_delivery_recovery_mutation()
RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'notification recovery events are append-only'; END; $$;
DROP TRIGGER IF EXISTS notification_delivery_recovery_immutable ON identity.notification_delivery_recovery_events;
CREATE TRIGGER notification_delivery_recovery_immutable
BEFORE UPDATE OR DELETE ON identity.notification_delivery_recovery_events
FOR EACH ROW EXECUTE FUNCTION identity.reject_notification_delivery_recovery_mutation();
ALTER TABLE identity.notification_delivery_recovery_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity.notification_delivery_recovery_events FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS notification_delivery_recovery_tenant_policy ON identity.notification_delivery_recovery_events;
CREATE POLICY notification_delivery_recovery_tenant_policy ON identity.notification_delivery_recovery_events
USING (tenant_id IS NULL OR tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
WITH CHECK (tenant_id IS NULL OR tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
COMMIT;
