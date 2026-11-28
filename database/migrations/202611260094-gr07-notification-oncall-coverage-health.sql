BEGIN;
CREATE TABLE IF NOT EXISTS identity.notification_alert_oncall_coverage_findings (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id UUID NOT NULL,
 finding_key VARCHAR(220) NOT NULL, finding_type VARCHAR(40) NOT NULL CHECK(finding_type IN ('upcoming_gap','uncovered_alert','owner_after_shift','operator_overlap')),
 severity VARCHAR(16) NOT NULL CHECK(severity IN ('warning','critical')),
 status VARCHAR(16) NOT NULL DEFAULT 'open' CHECK(status IN ('open','resolved')),
 schedule_id UUID REFERENCES identity.notification_alert_oncall_schedules(id) ON DELETE SET NULL,
 workflow_id UUID REFERENCES identity.notification_alert_workflows(id) ON DELETE SET NULL,
 operator_user_id UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 title VARCHAR(220) NOT NULL, details JSONB NOT NULL DEFAULT '{}'::jsonb,
 first_detected_at TIMESTAMPTZ NOT NULL DEFAULT now(), last_detected_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 resolved_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,finding_key), CHECK((status='open' AND resolved_at IS NULL) OR (status='resolved' AND resolved_at IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS notification_alert_oncall_findings_open_idx ON identity.notification_alert_oncall_coverage_findings(tenant_id,status,severity,last_detected_at DESC);
CREATE TABLE IF NOT EXISTS identity.notification_alert_oncall_coverage_events (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id UUID NOT NULL,
 finding_id UUID NOT NULL REFERENCES identity.notification_alert_oncall_coverage_findings(id) ON DELETE RESTRICT,
 event_type VARCHAR(24) NOT NULL CHECK(event_type IN ('opened','refreshed','resolved')),
 event_key VARCHAR(220) NOT NULL, metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
 occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(), UNIQUE(tenant_id,event_key)
);
ALTER TABLE identity.notification_alert_oncall_coverage_findings ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity.notification_alert_oncall_coverage_findings FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS notification_alert_oncall_coverage_findings_tenant_policy ON identity.notification_alert_oncall_coverage_findings;
CREATE POLICY notification_alert_oncall_coverage_findings_tenant_policy ON identity.notification_alert_oncall_coverage_findings USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE identity.notification_alert_oncall_coverage_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity.notification_alert_oncall_coverage_events FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS notification_alert_oncall_coverage_events_tenant_policy ON identity.notification_alert_oncall_coverage_events;
CREATE POLICY notification_alert_oncall_coverage_events_tenant_policy ON identity.notification_alert_oncall_coverage_events USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
CREATE OR REPLACE FUNCTION identity.reject_notification_alert_oncall_coverage_event_mutation() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'on-call coverage events are append-only'; END; $$;
DROP TRIGGER IF EXISTS notification_alert_oncall_coverage_event_immutable ON identity.notification_alert_oncall_coverage_events;
CREATE TRIGGER notification_alert_oncall_coverage_event_immutable BEFORE UPDATE OR DELETE ON identity.notification_alert_oncall_coverage_events FOR EACH ROW EXECUTE FUNCTION identity.reject_notification_alert_oncall_coverage_event_mutation();
COMMIT;
