BEGIN;
CREATE TABLE finance.journal_reversal_requests(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,
 original_journal_id UUID NOT NULL,requested_by UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 entry_date DATE NOT NULL,reason_code VARCHAR(32) NOT NULL CHECK(reason_code IN ('duplicate_entry','incorrect_amount','incorrect_account','incorrect_period','duplicate_source','other')),
 reason VARCHAR(300) NOT NULL,idempotency_key VARCHAR(120) NOT NULL,payload_hash CHAR(64) NOT NULL,
 status VARCHAR(12) NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
 reviewed_by UUID REFERENCES identity.users(id) ON DELETE RESTRICT,reviewed_at TIMESTAMPTZ,review_note VARCHAR(300),
 reversal_journal_id UUID,created_at TIMESTAMPTZ NOT NULL DEFAULT now(),updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(original_journal_id,tenant_id) REFERENCES finance.journal_entries(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(reversal_journal_id,tenant_id) REFERENCES finance.journal_entries(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,idempotency_key),UNIQUE(id,tenant_id),
 CHECK((status='pending' AND reviewed_by IS NULL AND reviewed_at IS NULL AND reversal_journal_id IS NULL)
  OR (status='rejected' AND reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL AND reversal_journal_id IS NULL)
  OR (status='approved' AND reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL AND reversal_journal_id IS NOT NULL)),
 CHECK(reviewed_by IS NULL OR reviewed_by<>requested_by)
);
CREATE UNIQUE INDEX journal_reversal_one_active_request_uq ON finance.journal_reversal_requests(tenant_id,original_journal_id) WHERE status IN ('pending','approved');
CREATE INDEX journal_reversal_request_queue_idx ON finance.journal_reversal_requests(tenant_id,status,created_at DESC);
CREATE TABLE finance.journal_reversal_request_events(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,request_id UUID NOT NULL,
 event_type VARCHAR(16) NOT NULL CHECK(event_type IN ('requested','approved','rejected')),
 actor_user_id UUID REFERENCES identity.users(id) ON DELETE RESTRICT,metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(request_id,tenant_id) REFERENCES finance.journal_reversal_requests(id,tenant_id) ON DELETE RESTRICT
);
CREATE INDEX journal_reversal_request_events_idx ON finance.journal_reversal_request_events(tenant_id,request_id,created_at);
CREATE FUNCTION finance.guard_journal_reversal_request_transition_p390() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'JOURNAL_REVERSAL_REQUEST_DELETE_FORBIDDEN'; END IF;
 IF NEW.id IS DISTINCT FROM OLD.id OR NEW.tenant_id IS DISTINCT FROM OLD.tenant_id
  OR NEW.original_journal_id IS DISTINCT FROM OLD.original_journal_id OR NEW.requested_by IS DISTINCT FROM OLD.requested_by
  OR NEW.entry_date IS DISTINCT FROM OLD.entry_date OR NEW.reason_code IS DISTINCT FROM OLD.reason_code
  OR NEW.reason IS DISTINCT FROM OLD.reason OR NEW.idempotency_key IS DISTINCT FROM OLD.idempotency_key
  OR NEW.payload_hash IS DISTINCT FROM OLD.payload_hash OR NEW.created_at IS DISTINCT FROM OLD.created_at
 THEN RAISE EXCEPTION 'JOURNAL_REVERSAL_REQUEST_IDENTITY_IMMUTABLE'; END IF;
 IF OLD.status<>'pending' OR NEW.status NOT IN ('approved','rejected') THEN RAISE EXCEPTION 'JOURNAL_REVERSAL_REQUEST_TRANSITION_INVALID'; END IF;
 IF NEW.reviewed_by IS NULL OR NEW.reviewed_at IS NULL OR NEW.reviewed_by=NEW.requested_by THEN RAISE EXCEPTION 'JOURNAL_REVERSAL_CHECKER_REQUIRED'; END IF;
 IF NEW.status='approved' AND NEW.reversal_journal_id IS NULL THEN RAISE EXCEPTION 'JOURNAL_REVERSAL_JOURNAL_REQUIRED'; END IF;
 IF NEW.status='rejected' AND NEW.reversal_journal_id IS NOT NULL THEN RAISE EXCEPTION 'REJECTED_REVERSAL_MUST_NOT_POST'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER journal_reversal_request_transition_guard BEFORE UPDATE OR DELETE ON finance.journal_reversal_requests
 FOR EACH ROW EXECUTE FUNCTION finance.guard_journal_reversal_request_transition_p390();
ALTER TABLE finance.journal_reversal_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance.journal_reversal_requests FORCE ROW LEVEL SECURITY;
CREATE POLICY journal_reversal_requests_tenant_policy ON finance.journal_reversal_requests
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE finance.journal_reversal_request_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance.journal_reversal_request_events FORCE ROW LEVEL SECURITY;
CREATE POLICY journal_reversal_request_events_tenant_policy ON finance.journal_reversal_request_events
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
CREATE FUNCTION finance.reject_journal_reversal_event_mutation_p390() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'JOURNAL_REVERSAL_REQUEST_EVENTS_APPEND_ONLY'; END $$;
CREATE TRIGGER journal_reversal_request_events_append_only BEFORE UPDATE OR DELETE ON finance.journal_reversal_request_events
 FOR EACH ROW EXECUTE FUNCTION finance.reject_journal_reversal_event_mutation_p390();
COMMIT;
