BEGIN;
ALTER TABLE identity.notification_alert_workflows
 ADD COLUMN IF NOT EXISTS assignment_role_id UUID REFERENCES identity.roles(id) ON DELETE SET NULL,
 ADD COLUMN IF NOT EXISTS assigned_by_user_id UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 ADD COLUMN IF NOT EXISTS assigned_at TIMESTAMPTZ;

ALTER TABLE identity.notification_alert_workflow_events
 DROP CONSTRAINT IF EXISTS notification_alert_workflow_events_event_type_check;
ALTER TABLE identity.notification_alert_workflow_events
 ADD CONSTRAINT notification_alert_workflow_events_event_type_check
 CHECK(event_type IN ('opened','acknowledged','owner_changed','resolved','reopened','escalated','assigned','reassigned','handover','routing_policy_changed'));

CREATE INDEX IF NOT EXISTS notification_alert_workflows_owner_queue_idx ON identity.notification_alert_workflows(tenant_id,owner_user_id,status,next_escalation_at);

CREATE TABLE IF NOT EXISTS identity.notification_alert_routing_rules (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 severity VARCHAR(16) NOT NULL CHECK(severity IN ('warning','critical')),
 role_id UUID NOT NULL REFERENCES identity.roles(id) ON DELETE RESTRICT,
 enabled BOOLEAN NOT NULL DEFAULT true,
 updated_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,severity)
);
CREATE INDEX IF NOT EXISTS notification_alert_routing_rules_tenant_idx
 ON identity.notification_alert_routing_rules(tenant_id,enabled,severity);

ALTER TABLE identity.notification_alert_routing_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity.notification_alert_routing_rules FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS notification_alert_routing_rules_tenant_policy ON identity.notification_alert_routing_rules;
CREATE POLICY notification_alert_routing_rules_tenant_policy ON identity.notification_alert_routing_rules
 USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);

CREATE OR REPLACE FUNCTION identity.reject_notification_alert_routing_rule_delete() RETURNS trigger
 LANGUAGE plpgsql AS $$ BEGIN
  IF TG_OP='DELETE' THEN RAISE EXCEPTION 'notification alert routing rules must be disabled, not deleted'; END IF;
  RETURN NEW;
 END; $$;
DROP TRIGGER IF EXISTS notification_alert_routing_rule_no_delete ON identity.notification_alert_routing_rules;
CREATE TRIGGER notification_alert_routing_rule_no_delete BEFORE DELETE ON identity.notification_alert_routing_rules
 FOR EACH ROW EXECUTE FUNCTION identity.reject_notification_alert_routing_rule_delete();
COMMIT;
