BEGIN;
CREATE TABLE finance.gst_return_adjustments(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,
 adjustment_type VARCHAR(32) NOT NULL CHECK(adjustment_type IN ('customer_credit_note','customer_debit_note','supplier_credit_note','supplier_debit_note','prior_period_correction','advance_adjustment','other')),
 direction VARCHAR(12) NOT NULL CHECK(direction IN ('increase','decrease')),
 adjustment_date DATE NOT NULL,return_period CHAR(7) NOT NULL CHECK(return_period ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
 original_return_period CHAR(7) CHECK(original_return_period IS NULL OR original_return_period ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
 currency_code CHAR(3) NOT NULL CHECK(currency_code ~ '^[A-Z]{3}$'),
 taxable_minor NUMERIC(20,0) NOT NULL CHECK(taxable_minor>=0),
 cgst_minor NUMERIC(20,0) NOT NULL DEFAULT 0 CHECK(cgst_minor>=0),
 sgst_minor NUMERIC(20,0) NOT NULL DEFAULT 0 CHECK(sgst_minor>=0),
 igst_minor NUMERIC(20,0) NOT NULL DEFAULT 0 CHECK(igst_minor>=0),
 cess_minor NUMERIC(20,0) NOT NULL DEFAULT 0 CHECK(cess_minor>=0),
 tax_minor NUMERIC(20,0) NOT NULL CHECK(tax_minor=cgst_minor+sgst_minor+igst_minor+cess_minor),
 hsn_sac_code VARCHAR(8) CHECK(hsn_sac_code IS NULL OR hsn_sac_code ~ '^[0-9]{4}([0-9]{2}([0-9]{2})?)?$'),
 source_reference VARCHAR(180) NOT NULL CHECK(length(trim(source_reference))>=2),
 evidence_reference VARCHAR(240) NOT NULL CHECK(length(trim(evidence_reference))>=4),
 note VARCHAR(500) NOT NULL CHECK(length(trim(note))>=5),
 status VARCHAR(16) NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
 idempotency_key VARCHAR(160) NOT NULL,request_fingerprint CHAR(64) NOT NULL,
 requested_by UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 reviewed_by UUID REFERENCES identity.users(id) ON DELETE RESTRICT,reviewed_at TIMESTAMPTZ,review_note VARCHAR(500),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,idempotency_key),UNIQUE(id,tenant_id),
 CHECK(taxable_minor+tax_minor>0),CHECK(to_char(adjustment_date,'YYYY-MM')=return_period),
 CHECK(review_note IS NULL OR length(trim(review_note))>=5),
 CHECK((status='pending' AND reviewed_by IS NULL AND reviewed_at IS NULL) OR (status IN ('approved','rejected') AND reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL))
);
CREATE TABLE finance.gst_return_adjustment_events(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,adjustment_id UUID NOT NULL,
 actor_user_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 event_type VARCHAR(16) NOT NULL CHECK(event_type IN ('created','approved','rejected')),
 metadata JSONB NOT NULL DEFAULT '{}'::jsonb CHECK(jsonb_typeof(metadata)='object'),created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(adjustment_id,tenant_id) REFERENCES finance.gst_return_adjustments(id,tenant_id) ON DELETE RESTRICT
);
CREATE INDEX gst_return_adjustments_tenant_period_idx ON finance.gst_return_adjustments(tenant_id,return_period,status,adjustment_date DESC);
ALTER TABLE finance.gst_return_adjustments ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance.gst_return_adjustments FORCE ROW LEVEL SECURITY;
CREATE POLICY gst_return_adjustments_tenant ON finance.gst_return_adjustments USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE finance.gst_return_adjustment_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance.gst_return_adjustment_events FORCE ROW LEVEL SECURITY;
CREATE POLICY gst_return_adjustment_events_tenant ON finance.gst_return_adjustment_events USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
CREATE FUNCTION finance.guard_gst_return_adjustment_transition_p468() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF ROW(NEW.tenant_id,NEW.adjustment_type,NEW.direction,NEW.adjustment_date,NEW.return_period,NEW.original_return_period,NEW.currency_code,NEW.taxable_minor,NEW.cgst_minor,NEW.sgst_minor,NEW.igst_minor,NEW.cess_minor,NEW.tax_minor,NEW.hsn_sac_code,NEW.source_reference,NEW.evidence_reference,NEW.note,NEW.idempotency_key,NEW.request_fingerprint,NEW.requested_by,NEW.created_at)
  IS DISTINCT FROM ROW(OLD.tenant_id,OLD.adjustment_type,OLD.direction,OLD.adjustment_date,OLD.return_period,OLD.original_return_period,OLD.currency_code,OLD.taxable_minor,OLD.cgst_minor,OLD.sgst_minor,OLD.igst_minor,OLD.cess_minor,OLD.tax_minor,OLD.hsn_sac_code,OLD.source_reference,OLD.evidence_reference,OLD.note,OLD.idempotency_key,OLD.request_fingerprint,OLD.requested_by,OLD.created_at)
 THEN RAISE EXCEPTION 'GST_RETURN_ADJUSTMENT_SCOPE_IMMUTABLE'; END IF;
 IF OLD.status<>'pending' OR NEW.status NOT IN ('approved','rejected') OR NEW.reviewed_by IS NULL OR NEW.reviewed_at IS NULL OR NEW.reviewed_by=OLD.requested_by
 THEN RAISE EXCEPTION 'GST_RETURN_ADJUSTMENT_INVALID_TRANSITION'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER gst_return_adjustment_transition_guard BEFORE UPDATE ON finance.gst_return_adjustments FOR EACH ROW EXECUTE FUNCTION finance.guard_gst_return_adjustment_transition_p468();
CREATE FUNCTION finance.reject_gst_return_adjustment_event_mutation_p468() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'GST_RETURN_ADJUSTMENT_EVENTS_APPEND_ONLY'; END $$;
CREATE TRIGGER gst_return_adjustment_events_append_only BEFORE UPDATE OR DELETE ON finance.gst_return_adjustment_events FOR EACH ROW EXECUTE FUNCTION finance.reject_gst_return_adjustment_event_mutation_p468();
COMMIT;
