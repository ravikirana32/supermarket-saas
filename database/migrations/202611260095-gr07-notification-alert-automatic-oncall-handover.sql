BEGIN;
-- Automated shift handover uses the existing immutable workflow event stream.
ALTER TABLE identity.notification_alert_workflow_events
 DROP CONSTRAINT IF EXISTS notification_alert_workflow_events_event_type_check;
ALTER TABLE identity.notification_alert_workflow_events
 ADD CONSTRAINT notification_alert_workflow_events_event_type_check
 CHECK(event_type IN ('opened','acknowledged','owner_changed','resolved','reopened','escalated','assigned','reassigned','handover','routing_policy_changed','handover_uncovered'));
CREATE INDEX IF NOT EXISTS notification_alert_oncall_expired_schedule_idx
 ON identity.notification_alert_oncall_schedules(tenant_id,ends_at,team_role_id)
 WHERE enabled=true;
CREATE INDEX IF NOT EXISTS notification_alert_workflow_oncall_handover_idx
 ON identity.notification_alert_workflows(tenant_id,assignment_role_id,owner_user_id,status)
 WHERE status<>'resolved';
COMMIT;
