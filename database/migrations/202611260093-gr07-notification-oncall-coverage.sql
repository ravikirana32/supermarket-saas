BEGIN;
CREATE TABLE IF NOT EXISTS identity.notification_alert_oncall_schedules (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id UUID NOT NULL,
 team_role_id UUID NOT NULL REFERENCES identity.roles(id) ON DELETE RESTRICT,
 primary_user_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 backup_user_id UUID REFERENCES identity.users(id) ON DELETE RESTRICT,
 starts_at TIMESTAMPTZ NOT NULL, ends_at TIMESTAMPTZ NOT NULL,
 timezone VARCHAR(64) NOT NULL DEFAULT 'UTC', enabled BOOLEAN NOT NULL DEFAULT TRUE,
 created_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 CHECK(ends_at>starts_at), CHECK(primary_user_id IS DISTINCT FROM backup_user_id),
 CHECK(timezone ~ '^[A-Za-z_+-]+(/[A-Za-z0-9_+.-]+)*$')
);
CREATE INDEX IF NOT EXISTS notification_alert_oncall_active_idx
 ON identity.notification_alert_oncall_schedules(tenant_id,starts_at,ends_at)
 WHERE enabled=true;
CREATE TABLE IF NOT EXISTS identity.notification_alert_oncall_events (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id UUID NOT NULL,
 schedule_id UUID NOT NULL REFERENCES identity.notification_alert_oncall_schedules(id) ON DELETE RESTRICT,
 actor_user_id UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 event_type VARCHAR(32) NOT NULL CHECK(event_type IN ('created','disabled','coverage_conflict_rejected')),
 event_key VARCHAR(180) NOT NULL, metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
 occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(), UNIQUE(tenant_id,event_key)
);
ALTER TABLE identity.notification_alert_oncall_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity.notification_alert_oncall_schedules FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS notification_alert_oncall_schedules_tenant_policy ON identity.notification_alert_oncall_schedules;
CREATE POLICY notification_alert_oncall_schedules_tenant_policy ON identity.notification_alert_oncall_schedules
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE identity.notification_alert_oncall_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity.notification_alert_oncall_events FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS notification_alert_oncall_events_tenant_policy ON identity.notification_alert_oncall_events;
CREATE POLICY notification_alert_oncall_events_tenant_policy ON identity.notification_alert_oncall_events
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
CREATE OR REPLACE FUNCTION identity.reject_notification_alert_oncall_event_mutation() RETURNS trigger
 LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'notification on-call events are append-only'; END; $$;
DROP TRIGGER IF EXISTS notification_alert_oncall_event_immutable ON identity.notification_alert_oncall_events;
CREATE TRIGGER notification_alert_oncall_event_immutable BEFORE UPDATE OR DELETE ON identity.notification_alert_oncall_events
 FOR EACH ROW EXECUTE FUNCTION identity.reject_notification_alert_oncall_event_mutation();
COMMIT;
