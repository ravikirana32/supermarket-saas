BEGIN;
INSERT INTO identity.permissions(code,description) VALUES
 ('platform.notifications.delivery.manage','Acknowledge, assign, resolve and configure escalation for tenant notification alerts')
ON CONFLICT(code) DO NOTHING;
INSERT INTO identity.role_permissions(role_id,permission_id)
SELECT rp.role_id,pnew.id FROM identity.role_permissions rp
JOIN identity.permissions pmanage ON pmanage.id=rp.permission_id AND pmanage.code='platform.roles.manage'
CROSS JOIN identity.permissions pnew WHERE pnew.code='platform.notifications.delivery.manage'
ON CONFLICT(role_id,permission_id) DO NOTHING;
CREATE TABLE IF NOT EXISTS identity.notification_alert_workflows (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id UUID NOT NULL,
 alert_event_id UUID NOT NULL REFERENCES identity.notification_sla_alert_events(id),
 status VARCHAR(16) NOT NULL DEFAULT 'open' CHECK(status IN ('open','acknowledged','resolved','escalated')),
 owner_user_id UUID, acknowledged_by UUID, acknowledged_at TIMESTAMPTZ,
 resolved_by UUID, resolved_at TIMESTAMPTZ, resolution_note TEXT,
 escalation_count INTEGER NOT NULL DEFAULT 0 CHECK(escalation_count BETWEEN 0 AND 10),
 next_escalation_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,alert_event_id)
);
CREATE INDEX IF NOT EXISTS notification_alert_workflows_open_idx ON identity.notification_alert_workflows(tenant_id,status,next_escalation_at) WHERE status IN ('open','acknowledged','escalated');
CREATE TABLE IF NOT EXISTS identity.notification_alert_workflow_events (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id UUID NOT NULL,
 workflow_id UUID NOT NULL REFERENCES identity.notification_alert_workflows(id), actor_user_id UUID,
 event_type VARCHAR(24) NOT NULL CHECK(event_type IN ('opened','acknowledged','owner_changed','resolved','reopened','escalated')),
 event_key VARCHAR(160) NOT NULL, note TEXT, metadata JSONB NOT NULL DEFAULT '{}'::jsonb, occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,workflow_id,event_key)
);
CREATE INDEX IF NOT EXISTS notification_alert_workflow_events_tenant_time_idx ON identity.notification_alert_workflow_events(tenant_id,occurred_at DESC);
CREATE TABLE IF NOT EXISTS identity.notification_alert_escalation_policies (
 tenant_id UUID PRIMARY KEY, enabled BOOLEAN NOT NULL DEFAULT false,
 acknowledge_after_minutes INTEGER NOT NULL DEFAULT 30 CHECK(acknowledge_after_minutes BETWEEN 5 AND 10080),
 repeat_after_minutes INTEGER NOT NULL DEFAULT 60 CHECK(repeat_after_minutes BETWEEN 15 AND 10080),
 max_escalations INTEGER NOT NULL DEFAULT 3 CHECK(max_escalations BETWEEN 1 AND 10),
 updated_by UUID, updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
DO $$ DECLARE t TEXT; BEGIN
 FOREACH t IN ARRAY ARRAY['notification_alert_workflows','notification_alert_workflow_events','notification_alert_escalation_policies'] LOOP
  EXECUTE format('ALTER TABLE identity.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE identity.%I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('DROP POLICY IF EXISTS %I ON identity.%I',t||'_tenant_policy',t);
  EXECUTE format('CREATE POLICY %I ON identity.%I USING (tenant_id=NULLIF(current_setting(''app.tenant_id'',true),)::uuid) WITH CHECK (tenant_id=NULLIF(current_setting(app.tenant_id,true),)::uuid)',t||'_tenant_policy',t);
 END LOOP;
END $$;
CREATE OR REPLACE FUNCTION identity.reject_notification_alert_workflow_event_mutation() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'notification alert workflow events are append-only'; END; $$;
DROP TRIGGER IF EXISTS notification_alert_workflow_events_immutable ON identity.notification_alert_workflow_events;
CREATE TRIGGER notification_alert_workflow_events_immutable BEFORE UPDATE OR DELETE ON identity.notification_alert_workflow_events FOR EACH ROW EXECUTE FUNCTION identity.reject_notification_alert_workflow_event_mutation();
INSERT INTO identity.notification_alert_workflows(tenant_id,alert_event_id,status,next_escalation_at)
 SELECT a.tenant_id,a.id,'open',a.created_at+interval '30 minutes' FROM identity.notification_sla_alert_events a
 ON CONFLICT(tenant_id,alert_event_id) DO NOTHING;
INSERT INTO identity.notification_alert_workflow_events(tenant_id,workflow_id,event_type,event_key,note)
 SELECT w.tenant_id,w.id,'opened','opened:'||w.alert_event_id::text,'Imported from existing notification SLA alert'
 FROM identity.notification_alert_workflows w ON CONFLICT(tenant_id,workflow_id,event_key) DO NOTHING;
CREATE OR REPLACE FUNCTION identity.open_notification_alert_workflow() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE v_id UUID;
BEGIN
 INSERT INTO identity.notification_alert_workflows(tenant_id,alert_event_id,status,next_escalation_at)
 VALUES(NEW.tenant_id,NEW.id,'open',now()+make_interval(mins=>COALESCE((SELECT acknowledge_after_minutes FROM identity.notification_alert_escalation_policies WHERE tenant_id=NEW.tenant_id),30)))
 ON CONFLICT(tenant_id,alert_event_id) DO NOTHING RETURNING id INTO v_id;
 IF v_id IS NOT NULL THEN
  INSERT INTO identity.notification_alert_workflow_events(tenant_id,workflow_id,event_type,event_key,note)
  VALUES(NEW.tenant_id,v_id,'opened','opened:'||NEW.id::text,'Notification SLA alert opened');
 END IF;
 RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS notification_sla_alert_open_workflow ON identity.notification_sla_alert_events;
CREATE TRIGGER notification_sla_alert_open_workflow AFTER INSERT ON identity.notification_sla_alert_events
FOR EACH ROW EXECUTE FUNCTION identity.open_notification_alert_workflow();
COMMIT;
