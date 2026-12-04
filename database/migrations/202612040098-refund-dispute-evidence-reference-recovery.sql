BEGIN;
CREATE TABLE billing.refund_dispute_evidence_reference_recovery_requests(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,dispute_id UUID NOT NULL,submission_id UUID NOT NULL,
 provider_submission_id VARCHAR(180) NOT NULL,evidence_reference VARCHAR(1000) NOT NULL CHECK(evidence_reference LIKE 'https://%'),
 note VARCHAR(500) NOT NULL CHECK(length(trim(note))>=8),requested_by UUID NOT NULL,created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(id,tenant_id),
 FOREIGN KEY(dispute_id,tenant_id) REFERENCES billing.refund_disputes(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(submission_id,tenant_id) REFERENCES billing.refund_dispute_evidence_submissions(id,tenant_id) ON DELETE RESTRICT
);
CREATE TABLE billing.refund_dispute_evidence_reference_recovery_decisions(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,request_id UUID NOT NULL,
 decision VARCHAR(12) NOT NULL CHECK(decision IN ('approved','rejected')),note VARCHAR(500) NOT NULL CHECK(length(trim(note))>=8),
 reviewed_by UUID NOT NULL,reviewed_at TIMESTAMPTZ NOT NULL DEFAULT now(),UNIQUE(request_id),
 FOREIGN KEY(request_id,tenant_id) REFERENCES billing.refund_dispute_evidence_reference_recovery_requests(id,tenant_id) ON DELETE RESTRICT
);
ALTER TABLE billing.refund_dispute_evidence_reference_recovery_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE billing.refund_dispute_evidence_reference_recovery_requests FORCE ROW LEVEL SECURITY;
CREATE POLICY refund_dispute_evidence_reference_recovery_requests_tenant_policy ON billing.refund_dispute_evidence_reference_recovery_requests
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE billing.refund_dispute_evidence_reference_recovery_decisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE billing.refund_dispute_evidence_reference_recovery_decisions FORCE ROW LEVEL SECURITY;
CREATE POLICY refund_dispute_evidence_reference_recovery_decisions_tenant_policy ON billing.refund_dispute_evidence_reference_recovery_decisions
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
CREATE FUNCTION billing.reject_provider_reference_recovery_mutation() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'PROVIDER_REFERENCE_RECOVERY_EVIDENCE_IMMUTABLE'; END $$;
CREATE TRIGGER refund_dispute_evidence_reference_recovery_requests_immutable BEFORE UPDATE OR DELETE ON billing.refund_dispute_evidence_reference_recovery_requests FOR EACH ROW EXECUTE FUNCTION billing.reject_provider_reference_recovery_mutation();
CREATE TRIGGER refund_dispute_evidence_reference_recovery_decisions_immutable BEFORE UPDATE OR DELETE ON billing.refund_dispute_evidence_reference_recovery_decisions FOR EACH ROW EXECUTE FUNCTION billing.reject_provider_reference_recovery_mutation();
ALTER TABLE billing.refund_dispute_evidence_submission_events DROP CONSTRAINT refund_dispute_evidence_submission_events_event_type_check;
ALTER TABLE billing.refund_dispute_evidence_submission_events ADD CONSTRAINT refund_dispute_evidence_submission_events_event_type_check CHECK(event_type IN ('submission_started','submission_retry_started','pre_dispatch_failed','provider_accepted','failed','outcome_unknown','provider_status_accepted','provider_status_rejected','provider_status_pending','provider_status_not_found','reconciliation_started','reconciliation_failed','provider_reference_recovery_requested','provider_reference_recovered'));
CREATE INDEX refund_dispute_evidence_reference_recovery_pending_idx ON billing.refund_dispute_evidence_reference_recovery_requests(tenant_id,created_at,id);
COMMIT;