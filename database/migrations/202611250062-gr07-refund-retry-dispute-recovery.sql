BEGIN;

CREATE TABLE billing.refund_retry_jobs (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 root_refund_intent_id UUID NOT NULL,
 failed_refund_intent_id UUID NOT NULL,
 new_refund_intent_id UUID NOT NULL,
 attempt_no SMALLINT NOT NULL CHECK(attempt_no BETWEEN 1 AND 5),
 idempotency_key VARCHAR(120) NOT NULL,
 request_fingerprint CHAR(64) NOT NULL,
 scheduled_at TIMESTAMPTZ NOT NULL,
 status VARCHAR(16) NOT NULL DEFAULT 'scheduled'
   CHECK(status IN ('scheduled','ready','cancelled')),
 created_by UUID NOT NULL,
 operator_note VARCHAR(500) NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,idempotency_key),
 UNIQUE(tenant_id,root_refund_intent_id,attempt_no),
 UNIQUE(tenant_id,new_refund_intent_id),
 FOREIGN KEY(root_refund_intent_id,tenant_id)
   REFERENCES billing.refund_intents(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(failed_refund_intent_id,tenant_id)
   REFERENCES billing.refund_intents(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(new_refund_intent_id,tenant_id)
   REFERENCES billing.refund_intents(id,tenant_id) ON DELETE RESTRICT
);
CREATE INDEX refund_retry_due_idx ON billing.refund_retry_jobs(tenant_id,scheduled_at,id)
 WHERE status='scheduled';

CREATE TABLE billing.refund_disputes (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 refund_intent_id UUID,
 provider_code VARCHAR(60) NOT NULL,
 provider_dispute_id VARCHAR(160) NOT NULL,
 amount_minor BIGINT NOT NULL CHECK(amount_minor>0),
 currency_code CHAR(3) NOT NULL,
 reason_code VARCHAR(80) NOT NULL,
 evidence_due_at TIMESTAMPTZ,
 status VARCHAR(24) NOT NULL DEFAULT 'open'
   CHECK(status IN ('open','evidence_submitted','won','lost','closed')),
 created_by UUID NOT NULL,
 operator_note VARCHAR(500) NOT NULL,
 request_fingerprint CHAR(64) NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,provider_code,provider_dispute_id),
 UNIQUE(id,tenant_id),
 FOREIGN KEY(refund_intent_id,tenant_id)
   REFERENCES billing.refund_intents(id,tenant_id) ON DELETE RESTRICT
);
CREATE INDEX refund_disputes_due_idx ON billing.refund_disputes(tenant_id,evidence_due_at)
 WHERE status IN ('open','evidence_submitted');

CREATE TABLE billing.refund_dispute_events (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 dispute_id UUID NOT NULL,
 actor_id UUID NOT NULL,
 event_type VARCHAR(32) NOT NULL,
 note VARCHAR(500) NOT NULL,
 evidence_reference VARCHAR(500),
 occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(dispute_id,tenant_id) REFERENCES billing.refund_disputes(id,tenant_id) ON DELETE RESTRICT
);
CREATE INDEX refund_dispute_events_idx ON billing.refund_dispute_events(tenant_id,dispute_id,occurred_at);

CREATE OR REPLACE FUNCTION billing.reject_refund_recovery_event_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'refund_recovery_events_are_append_only'; END $$;
CREATE TRIGGER refund_dispute_events_append_only BEFORE UPDATE OR DELETE ON billing.refund_dispute_events
 FOR EACH ROW EXECUTE FUNCTION billing.reject_refund_recovery_event_mutation();

DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['refund_retry_jobs','refund_disputes','refund_dispute_events']
 LOOP
  EXECUTE format('ALTER TABLE billing.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE billing.%I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('CREATE POLICY %I ON billing.%I USING (tenant_id = NULLIF(current_setting(''app.tenant_id'', true), '''')::uuid) WITH CHECK (tenant_id = NULLIF(current_setting(''app.tenant_id'', true), '''')::uuid)',t||'_tenant_isolation',t);
 END LOOP;
END $$;

INSERT INTO identity.permissions(code,description) VALUES
 ('billing.refund.retry','Schedule a governed retry for a failed refund intent'),
 ('billing.refund.dispute.manage','Manage provider refund dispute evidence and lifecycle')
ON CONFLICT(code) DO NOTHING;

COMMIT;
