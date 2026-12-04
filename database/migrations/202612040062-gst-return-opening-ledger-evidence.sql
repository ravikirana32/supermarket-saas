BEGIN;
CREATE TABLE finance.gst_return_opening_balance_evidence(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,
 return_period CHAR(7) NOT NULL CHECK(return_period ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
 as_of_date DATE NOT NULL,balance_type VARCHAR(24) NOT NULL CHECK(balance_type IN ('electronic_cash_ledger','opening_tax_liability')),
 igst_minor NUMERIC(20,0) NOT NULL DEFAULT 0 CHECK(igst_minor>=0),
 cgst_minor NUMERIC(20,0) NOT NULL DEFAULT 0 CHECK(cgst_minor>=0),
 sgst_minor NUMERIC(20,0) NOT NULL DEFAULT 0 CHECK(sgst_minor>=0),
 cess_minor NUMERIC(20,0) NOT NULL DEFAULT 0 CHECK(cess_minor>=0),
 interest_minor NUMERIC(20,0) NOT NULL DEFAULT 0 CHECK(interest_minor>=0),
 late_fee_minor NUMERIC(20,0) NOT NULL DEFAULT 0 CHECK(late_fee_minor>=0),
 currency_code CHAR(3) NOT NULL CHECK(currency_code ~ '^[A-Z]{3}$'),
 source_reference VARCHAR(180) NOT NULL CHECK(length(trim(source_reference))>=3),
 evidence_reference VARCHAR(240) NOT NULL CHECK(length(trim(evidence_reference))>=4),
 note VARCHAR(500) NOT NULL CHECK(length(trim(note))>=5),
 idempotency_key VARCHAR(160) NOT NULL,request_fingerprint CHAR(64) NOT NULL,
 status VARCHAR(16) NOT NULL DEFAULT 'pending_review' CHECK(status IN ('pending_review','approved','rejected')),
 requested_by UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 reviewed_by UUID REFERENCES identity.users(id) ON DELETE RESTRICT,reviewed_at TIMESTAMPTZ,review_note VARCHAR(500),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(id,tenant_id),UNIQUE(tenant_id,idempotency_key),
 CHECK(to_char(as_of_date,'YYYY-MM')=return_period),
 CHECK((balance_type='electronic_cash_ledger' AND interest_minor=0 AND late_fee_minor=0) OR balance_type='opening_tax_liability'),
 CHECK((igst_minor+cgst_minor+sgst_minor+cess_minor+interest_minor+late_fee_minor)>0),
 CHECK((status='pending_review' AND reviewed_by IS NULL AND reviewed_at IS NULL) OR (status IN ('approved','rejected') AND reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL)),
 CHECK(review_note IS NULL OR length(trim(review_note))>=5)
);
CREATE UNIQUE INDEX gst_return_opening_balance_one_approved_idx ON finance.gst_return_opening_balance_evidence(tenant_id,return_period,balance_type) WHERE status='approved';
CREATE TABLE finance.gst_return_opening_balance_events(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,evidence_id UUID NOT NULL,
 actor_user_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 event_type VARCHAR(16) NOT NULL CHECK(event_type IN ('created','approved','rejected')),
 metadata JSONB NOT NULL DEFAULT '{}'::jsonb CHECK(jsonb_typeof(metadata)='object'),created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(evidence_id,tenant_id) REFERENCES finance.gst_return_opening_balance_evidence(id,tenant_id) ON DELETE RESTRICT
);
CREATE INDEX gst_return_opening_balance_period_idx ON finance.gst_return_opening_balance_evidence(tenant_id,return_period,balance_type,status,created_at DESC);
ALTER TABLE finance.gst_return_opening_balance_evidence ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance.gst_return_opening_balance_evidence FORCE ROW LEVEL SECURITY;
CREATE POLICY gst_return_opening_balance_evidence_tenant ON finance.gst_return_opening_balance_evidence USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE finance.gst_return_opening_balance_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance.gst_return_opening_balance_events FORCE ROW LEVEL SECURITY;
CREATE POLICY gst_return_opening_balance_events_tenant ON finance.gst_return_opening_balance_events USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
CREATE FUNCTION finance.guard_gst_return_opening_balance_transition_p479() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF ROW(NEW.tenant_id,NEW.return_period,NEW.as_of_date,NEW.balance_type,NEW.igst_minor,NEW.cgst_minor,NEW.sgst_minor,NEW.cess_minor,NEW.interest_minor,NEW.late_fee_minor,NEW.currency_code,NEW.source_reference,NEW.evidence_reference,NEW.note,NEW.idempotency_key,NEW.request_fingerprint,NEW.requested_by,NEW.created_at)
  IS DISTINCT FROM ROW(OLD.tenant_id,OLD.return_period,OLD.as_of_date,OLD.balance_type,OLD.igst_minor,OLD.cgst_minor,OLD.sgst_minor,OLD.cess_minor,OLD.interest_minor,OLD.late_fee_minor,OLD.currency_code,OLD.source_reference,OLD.evidence_reference,OLD.note,OLD.idempotency_key,OLD.request_fingerprint,OLD.requested_by,OLD.created_at)
 THEN RAISE EXCEPTION 'GST_RETURN_OPENING_BALANCE_SCOPE_IMMUTABLE'; END IF;
 IF OLD.status<>'pending_review' OR NEW.status NOT IN ('approved','rejected') OR NEW.reviewed_by IS NULL OR NEW.reviewed_at IS NULL OR NEW.reviewed_by=OLD.requested_by
 THEN RAISE EXCEPTION 'GST_RETURN_OPENING_BALANCE_INVALID_TRANSITION'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER gst_return_opening_balance_transition_guard BEFORE UPDATE ON finance.gst_return_opening_balance_evidence FOR EACH ROW EXECUTE FUNCTION finance.guard_gst_return_opening_balance_transition_p479();
CREATE FUNCTION finance.reject_gst_return_opening_balance_event_mutation_p479() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'GST_RETURN_OPENING_BALANCE_EVENTS_APPEND_ONLY'; END $$;
CREATE TRIGGER gst_return_opening_balance_events_append_only BEFORE UPDATE OR DELETE ON finance.gst_return_opening_balance_events FOR EACH ROW EXECUTE FUNCTION finance.reject_gst_return_opening_balance_event_mutation_p479();
COMMIT;
