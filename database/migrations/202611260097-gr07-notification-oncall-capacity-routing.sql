BEGIN;
CREATE TABLE IF NOT EXISTS identity.notification_alert_oncall_capacity_policies (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id UUID NOT NULL,
 team_role_id UUID NOT NULL REFERENCES identity.roles(id) ON DELETE RESTRICT,
 max_open_alerts INTEGER NOT NULL DEFAULT 5 CHECK(max_open_alerts BETWEEN 1 AND 100),
 enabled BOOLEAN NOT NULL DEFAULT TRUE,
 updated_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,team_role_id)
);
ALTER TABLE identity.notification_alert_handover_receipt_events
 DROP CONSTRAINT IF EXISTS notification_alert_handover_receipt_events_event_type_check;
ALTER TABLE identity.notification_alert_handover_receipt_events
 ADD CONSTRAINT notification_alert_handover_receipt_events_event_type_check
 CHECK(event_type IN ('created','accepted','rejected','overdue','re_escalated','superseded','capacity_blocked'));
CREATE INDEX IF NOT EXISTS notification_alert_oncall_capacity_tenant_idx
 ON identity.notification_alert_oncall_capacity_policies(tenant_id,enabled,team_role_id);
ALTER TABLE identity.notification_alert_oncall_capacity_policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity.notification_alert_oncall_capacity_policies FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS notification_alert_oncall_capacity_tenant_policy ON identity.notification_alert_oncall_capacity_policies;
CREATE POLICY notification_alert_oncall_capacity_tenant_policy ON identity.notification_alert_oncall_capacity_policies
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
CREATE OR REPLACE FUNCTION identity.reject_notification_alert_oncall_capacity_policy_delete() RETURNS trigger
 LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'on-call capacity policies must be disabled, not deleted'; END; $$;
DROP TRIGGER IF EXISTS notification_alert_oncall_capacity_policy_no_delete ON identity.notification_alert_oncall_capacity_policies;
CREATE TRIGGER notification_alert_oncall_capacity_policy_no_delete BEFORE DELETE ON identity.notification_alert_oncall_capacity_policies
 FOR EACH ROW EXECUTE FUNCTION identity.reject_notification_alert_oncall_capacity_policy_delete();
COMMIT;
