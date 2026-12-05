BEGIN;
CREATE TABLE commerce.commerce_worker_failure_notification_outbox (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 incident_id UUID NOT NULL,
 event_type VARCHAR(40) NOT NULL CHECK (event_type IN ('sla_breached','severity_escalated','incident_reopened')),
 severity VARCHAR(16) NOT NULL CHECK (severity IN ('info','warning','critical')),
 recipient_scope VARCHAR(40) NOT NULL CHECK (recipient_scope IN ('platform_operations','platform_security')),
 payload JSONB NOT NULL DEFAULT '{}'::jsonb,
 status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','processing','delivered','failed','dead_letter')),
 attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts>=0),
 available_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 last_error VARCHAR(500),
 delivered_at TIMESTAMPTZ,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 CONSTRAINT commerce_worker_failure_notification_outbox_incident_event_unique UNIQUE(incident_id,event_type)
);
CREATE INDEX commerce_worker_failure_notification_outbox_ready_idx
 ON commerce.commerce_worker_failure_notification_outbox(available_at,created_at)
 WHERE status IN ('pending','failed');
COMMIT;
-- Rollback:
-- BEGIN;
-- DROP TABLE IF EXISTS commerce.commerce_worker_failure_notification_outbox;
-- COMMIT;
