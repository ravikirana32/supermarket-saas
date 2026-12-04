BEGIN;
CREATE TABLE finance.supplier_invoice_rcm_payment_requests(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,
 challan_reference VARCHAR(120) NOT NULL,payment_reference VARCHAR(120) NOT NULL,
 payment_date DATE NOT NULL,bank_account_code VARCHAR(24) NOT NULL,
 currency_code CHAR(3) NOT NULL,amount_minor NUMERIC(20,0) NOT NULL CHECK(amount_minor>0),
 status VARCHAR(16) NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
 requested_by UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 reviewed_by UUID REFERENCES identity.users(id) ON DELETE RESTRICT,reviewed_at TIMESTAMPTZ,review_note VARCHAR(500),
 journal_entry_id UUID REFERENCES finance.journal_entries(id) ON DELETE RESTRICT,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 CHECK(length(trim(challan_reference))>=4 AND length(trim(payment_reference))>=4),
 CHECK((status='pending' AND reviewed_by IS NULL AND reviewed_at IS NULL AND journal_entry_id IS NULL) OR
       (status='approved' AND reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL AND journal_entry_id IS NOT NULL) OR
       (status='rejected' AND reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL AND journal_entry_id IS NULL)),
 UNIQUE(tenant_id,payment_reference),UNIQUE(tenant_id,challan_reference)
);
CREATE TABLE finance.supplier_invoice_rcm_payment_allocations(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,request_id UUID NOT NULL,
 liability_account_code VARCHAR(24) NOT NULL,amount_minor NUMERIC(20,0) NOT NULL CHECK(amount_minor>0),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(request_id) REFERENCES finance.supplier_invoice_rcm_payment_requests(id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,request_id,liability_account_code)
);
CREATE TABLE finance.supplier_invoice_rcm_payment_events(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,request_id UUID NOT NULL,
 actor_user_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 event_type VARCHAR(24) NOT NULL CHECK(event_type IN ('requested','approved','rejected')),
 metadata JSONB NOT NULL DEFAULT '{}'::jsonb CHECK(jsonb_typeof(metadata)='object'),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(request_id) REFERENCES finance.supplier_invoice_rcm_payment_requests(id) ON DELETE RESTRICT
);
CREATE INDEX supplier_invoice_rcm_payment_requests_tenant_idx ON finance.supplier_invoice_rcm_payment_requests(tenant_id,status,created_at DESC);
ALTER TABLE finance.supplier_invoice_rcm_payment_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance.supplier_invoice_rcm_payment_requests FORCE ROW LEVEL SECURITY;
CREATE POLICY supplier_invoice_rcm_payment_requests_tenant ON finance.supplier_invoice_rcm_payment_requests
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE finance.supplier_invoice_rcm_payment_allocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance.supplier_invoice_rcm_payment_allocations FORCE ROW LEVEL SECURITY;
CREATE POLICY supplier_invoice_rcm_payment_allocations_tenant ON finance.supplier_invoice_rcm_payment_allocations
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE finance.supplier_invoice_rcm_payment_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance.supplier_invoice_rcm_payment_events FORCE ROW LEVEL SECURITY;
CREATE POLICY supplier_invoice_rcm_payment_events_tenant ON finance.supplier_invoice_rcm_payment_events
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
CREATE FUNCTION finance.guard_supplier_invoice_rcm_payment_transition_p456() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF ROW(NEW.tenant_id,NEW.challan_reference,NEW.payment_reference,NEW.payment_date,NEW.bank_account_code,NEW.currency_code,NEW.amount_minor,NEW.requested_by,NEW.created_at)
  IS DISTINCT FROM ROW(OLD.tenant_id,OLD.challan_reference,OLD.payment_reference,OLD.payment_date,OLD.bank_account_code,OLD.currency_code,OLD.amount_minor,OLD.requested_by,OLD.created_at)
 THEN RAISE EXCEPTION 'SUPPLIER_INVOICE_RCM_PAYMENT_SCOPE_IMMUTABLE'; END IF;
 IF OLD.status<>'pending' OR NEW.status NOT IN ('approved','rejected') OR NEW.reviewed_by IS NULL OR NEW.reviewed_at IS NULL
 THEN RAISE EXCEPTION 'SUPPLIER_INVOICE_RCM_PAYMENT_INVALID_TRANSITION'; END IF;
 IF (NEW.status='approved' AND NEW.journal_entry_id IS NULL) OR (NEW.status='rejected' AND NEW.journal_entry_id IS NOT NULL)
 THEN RAISE EXCEPTION 'SUPPLIER_INVOICE_RCM_PAYMENT_JOURNAL_STATE_INVALID'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER supplier_invoice_rcm_payment_transition_guard BEFORE UPDATE ON finance.supplier_invoice_rcm_payment_requests
 FOR EACH ROW EXECUTE FUNCTION finance.guard_supplier_invoice_rcm_payment_transition_p456();
CREATE FUNCTION finance.reject_supplier_invoice_rcm_payment_allocation_mutation_p456() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'SUPPLIER_INVOICE_RCM_PAYMENT_ALLOCATIONS_IMMUTABLE'; END $$;
CREATE TRIGGER supplier_invoice_rcm_payment_allocations_immutable BEFORE UPDATE OR DELETE ON finance.supplier_invoice_rcm_payment_allocations
 FOR EACH ROW EXECUTE FUNCTION finance.reject_supplier_invoice_rcm_payment_allocation_mutation_p456();
CREATE FUNCTION finance.reject_supplier_invoice_rcm_payment_event_mutation_p456() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'SUPPLIER_INVOICE_RCM_PAYMENT_EVENTS_APPEND_ONLY'; END $$;
CREATE TRIGGER supplier_invoice_rcm_payment_events_append_only BEFORE UPDATE OR DELETE ON finance.supplier_invoice_rcm_payment_events
 FOR EACH ROW EXECUTE FUNCTION finance.reject_supplier_invoice_rcm_payment_event_mutation_p456();
COMMIT;
