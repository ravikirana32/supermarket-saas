BEGIN;
CREATE TABLE billing.refund_dispute_evidence_submissions (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE CASCADE,
 dispute_id UUID NOT NULL,
 provider_code VARCHAR(60) NOT NULL,
 provider_dispute_id VARCHAR(160) NOT NULL,
 evidence_fingerprint CHAR(64) NOT NULL CHECK(evidence_fingerprint ~ '^[0-9a-f]{64}$'),
 request_fingerprint CHAR(64) NOT NULL CHECK(request_fingerprint ~ '^[0-9a-f]{64}$'),
 provider_submission_id VARCHAR(180),
 status VARCHAR(20) NOT NULL CHECK(status IN ('submitting','submitted','failed','outcome_unknown')),
 attempt_count SMALLINT NOT NULL DEFAULT 1 CHECK(attempt_count BETWEEN 1 AND 10),
 created_by UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 operator_note VARCHAR(500) NOT NULL,
 last_error VARCHAR(300),
 submitted_at TIMESTAMPTZ,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(dispute_id,tenant_id) REFERENCES billing.refund_disputes(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,dispute_id,evidence_fingerprint),
 UNIQUE(tenant_id,provider_code,provider_submission_id),
 UNIQUE(id,tenant_id)
);
CREATE INDEX refund_dispute_evidence_submissions_timeline_idx
 ON billing.refund_dispute_evidence_submissions(tenant_id,dispute_id,created_at DESC);

CREATE TABLE billing.refund_dispute_evidence_submission_events (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 submission_id UUID NOT NULL,
 actor_id UUID REFERENCES identity.users(id) ON DELETE RESTRICT,
 event_type VARCHAR(32) NOT NULL CHECK(event_type IN ('submission_started','provider_accepted','failed','outcome_unknown')),
 note VARCHAR(500) NOT NULL,
 provider_submission_id VARCHAR(180),
 occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(submission_id,tenant_id) REFERENCES billing.refund_dispute_evidence_submissions(id,tenant_id) ON DELETE RESTRICT
);
CREATE INDEX refund_dispute_evidence_submission_events_timeline_idx
 ON billing.refund_dispute_evidence_submission_events(tenant_id,submission_id,occurred_at,id);
CREATE OR REPLACE FUNCTION billing.reject_refund_dispute_evidence_submission_event_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'refund_dispute_evidence_submission_events_are_append_only'; END $$;
CREATE TRIGGER refund_dispute_evidence_submission_events_append_only
 BEFORE UPDATE OR DELETE ON billing.refund_dispute_evidence_submission_events
 FOR EACH ROW EXECUTE FUNCTION billing.reject_refund_dispute_evidence_submission_event_mutation();

ALTER TABLE billing.refund_dispute_evidence_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE billing.refund_dispute_evidence_submissions FORCE ROW LEVEL SECURITY;
CREATE POLICY refund_dispute_evidence_submissions_tenant_isolation
 ON billing.refund_dispute_evidence_submissions
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE billing.refund_dispute_evidence_submission_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE billing.refund_dispute_evidence_submission_events FORCE ROW LEVEL SECURITY;
CREATE POLICY refund_dispute_evidence_submission_events_tenant_isolation
 ON billing.refund_dispute_evidence_submission_events
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);

INSERT INTO identity.permissions(code,description) VALUES
 ('billing.refund.dispute.evidence.submit','Submit stored dispute evidence to the configured provider adapter'),
 ('billing.refund.dispute.evidence.submission.read','Read provider evidence submission status')
ON CONFLICT(code) DO NOTHING;
INSERT INTO identity.role_permissions(role_id,permission_id)
 SELECT r.id,p.id FROM identity.roles r CROSS JOIN identity.permissions p
 WHERE r.code='tenant-owner' AND p.code IN ('billing.refund.dispute.evidence.submit','billing.refund.dispute.evidence.submission.read')
ON CONFLICT(role_id,permission_id) DO NOTHING;
COMMIT;
