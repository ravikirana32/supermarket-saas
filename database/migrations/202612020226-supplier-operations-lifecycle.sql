BEGIN;
CREATE TABLE procurement.supplier_delivery_windows (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,supplier_id UUID NOT NULL,warehouse_id UUID NOT NULL,
 weekday SMALLINT NOT NULL CHECK(weekday BETWEEN 0 AND 6),start_time TIME NOT NULL,end_time TIME NOT NULL,
 capacity INTEGER NOT NULL DEFAULT 1 CHECK(capacity BETWEEN 1 AND 500),timezone VARCHAR(80) NOT NULL DEFAULT 'Asia/Kolkata',
 effective_from DATE NOT NULL DEFAULT CURRENT_DATE,effective_to DATE,enabled BOOLEAN NOT NULL DEFAULT true,
 created_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,created_at TIMESTAMPTZ NOT NULL DEFAULT now(),updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(supplier_id,tenant_id) REFERENCES procurement.suppliers(id,tenant_id) ON DELETE CASCADE,
 FOREIGN KEY(warehouse_id,tenant_id) REFERENCES store.warehouses(id,tenant_id) ON DELETE CASCADE,
 CHECK(end_time>start_time),CHECK(effective_to IS NULL OR effective_to>=effective_from),
 UNIQUE(tenant_id,supplier_id,warehouse_id,weekday,start_time),UNIQUE(id,tenant_id)
);
CREATE OR REPLACE FUNCTION procurement.guard_supplier_delivery_window_overlap_p287() RETURNS trigger
LANGUAGE plpgsql AS $
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended(NEW.tenant_id::text||':'||NEW.supplier_id::text||':'||NEW.warehouse_id::text||':'||NEW.weekday::text,0));
 IF EXISTS(SELECT 1 FROM procurement.supplier_delivery_windows w
  WHERE w.tenant_id=NEW.tenant_id AND w.supplier_id=NEW.supplier_id AND w.warehouse_id=NEW.warehouse_id
   AND w.weekday=NEW.weekday AND w.id IS DISTINCT FROM NEW.id
   AND NEW.start_time<w.end_time AND w.start_time<NEW.end_time
   AND daterange(w.effective_from,COALESCE(w.effective_to,'infinity'::date),'[]') &&
       daterange(NEW.effective_from,COALESCE(NEW.effective_to,'infinity'::date),'[]')) THEN
  RAISE EXCEPTION 'SUPPLIER_DELIVERY_WINDOW_OVERLAP' USING ERRCODE='23505';
 END IF;
 RETURN NEW;
END $;
CREATE TRIGGER supplier_delivery_window_overlap_p287
 BEFORE INSERT OR UPDATE ON procurement.supplier_delivery_windows
 FOR EACH ROW EXECUTE FUNCTION procurement.guard_supplier_delivery_window_overlap_p287();

CREATE TABLE procurement.supplier_delivery_bookings (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,supplier_id UUID NOT NULL,warehouse_id UUID NOT NULL,
 purchase_order_id UUID NOT NULL,delivery_window_id UUID NOT NULL,scheduled_start TIMESTAMPTZ NOT NULL,scheduled_end TIMESTAMPTZ NOT NULL,
 status VARCHAR(16) NOT NULL DEFAULT 'booked' CHECK(status IN ('booked','confirmed','arrived','received','cancelled')),
 idempotency_key VARCHAR(120) NOT NULL,request_fingerprint CHAR(64) NOT NULL,reference VARCHAR(120),notes VARCHAR(500),
 created_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,created_at TIMESTAMPTZ NOT NULL DEFAULT now(),updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(supplier_id,tenant_id) REFERENCES procurement.suppliers(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(warehouse_id,tenant_id) REFERENCES store.warehouses(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(purchase_order_id,tenant_id) REFERENCES procurement.purchase_orders(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(delivery_window_id,tenant_id) REFERENCES procurement.supplier_delivery_windows(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,idempotency_key),CHECK(scheduled_end>scheduled_start)
);
CREATE INDEX supplier_delivery_booking_slot_idx ON procurement.supplier_delivery_bookings(tenant_id,delivery_window_id,scheduled_start) WHERE status<>'cancelled';

CREATE TABLE procurement.supplier_rebate_agreements (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,supplier_id UUID NOT NULL,agreement_code VARCHAR(60) NOT NULL,
 rebate_type VARCHAR(16) NOT NULL CHECK(rebate_type IN ('percent','per_unit')),
 rebate_value NUMERIC(18,4) NOT NULL CHECK(rebate_value>0),minimum_purchase_minor BIGINT NOT NULL DEFAULT 0 CHECK(minimum_purchase_minor>=0),
 maximum_rebate_minor BIGINT,currency_code CHAR(3) NOT NULL DEFAULT 'INR',effective_from DATE NOT NULL,effective_to DATE,
 status VARCHAR(12) NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','active','expired','closed')),
 notes VARCHAR(500),created_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,created_at TIMESTAMPTZ NOT NULL DEFAULT now(),updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(supplier_id,tenant_id) REFERENCES procurement.suppliers(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,supplier_id,agreement_code),UNIQUE(id,tenant_id),CHECK(effective_to IS NULL OR effective_to>=effective_from),
 CHECK(maximum_rebate_minor IS NULL OR maximum_rebate_minor>=0)
);
CREATE TABLE procurement.supplier_rebate_accruals (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,agreement_id UUID NOT NULL,supplier_invoice_id UUID NOT NULL,
 eligible_base_minor BIGINT NOT NULL CHECK(eligible_base_minor>=0),eligible_quantity NUMERIC(18,3) NOT NULL CHECK(eligible_quantity>=0),
 rebate_minor BIGINT NOT NULL CHECK(rebate_minor>=0),currency_code CHAR(3) NOT NULL,status VARCHAR(12) NOT NULL DEFAULT 'accrued'
 CHECK(status IN ('accrued','settled','reversed')),idempotency_key VARCHAR(140) NOT NULL,settlement_reference VARCHAR(120),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(agreement_id,tenant_id) REFERENCES procurement.supplier_rebate_agreements(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(supplier_invoice_id,tenant_id) REFERENCES finance.supplier_invoices(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,idempotency_key),UNIQUE(tenant_id,agreement_id,supplier_invoice_id)
);
ALTER TABLE finance.supplier_invoice_lines ADD COLUMN invoice_quantity NUMERIC(18,3),ADD COLUMN three_way_status VARCHAR(20) NOT NULL DEFAULT 'not_matched'
 CHECK(three_way_status IN ('not_matched','matched','price_discrepancy','quantity_discrepancy'));
ALTER TABLE finance.supplier_invoice_lines ADD CONSTRAINT supplier_invoice_line_invoice_quantity_ck CHECK(invoice_quantity IS NULL OR invoice_quantity>0);
CREATE UNIQUE INDEX finance_supplier_invoice_line_id_tenant_uq ON finance.supplier_invoice_lines(id,tenant_id);
CREATE UNIQUE INDEX supplier_documents_id_tenant_uq ON procurement.supplier_documents(id,tenant_id);
CREATE TABLE procurement.supplier_invoice_receipt_matches (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,invoice_line_id UUID NOT NULL,receipt_line_id UUID NOT NULL,po_line_id UUID NOT NULL,
 matched_quantity NUMERIC(18,3) NOT NULL CHECK(matched_quantity>0),po_unit_price_minor BIGINT NOT NULL CHECK(po_unit_price_minor>=0),
 invoice_unit_price_minor BIGINT NOT NULL CHECK(invoice_unit_price_minor>=0),variance_minor BIGINT NOT NULL,
 status VARCHAR(16) NOT NULL CHECK(status IN ('matched','price_discrepancy')),
 idempotency_key VARCHAR(120) NOT NULL,request_fingerprint CHAR(64) NOT NULL,created_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(invoice_line_id,tenant_id) REFERENCES finance.supplier_invoice_lines(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(receipt_line_id,tenant_id) REFERENCES warehouse_ops.receipt_lines(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(po_line_id,tenant_id) REFERENCES procurement.purchase_order_lines(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,idempotency_key),UNIQUE(tenant_id,invoice_line_id,receipt_line_id)
);
CREATE TABLE procurement.supplier_document_expiry_notices (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,document_id UUID NOT NULL,
 notice_code VARCHAR(16) NOT NULL CHECK(notice_code IN ('due_30','due_7','due_1','due_today','expired')),
 recipient_count INTEGER NOT NULL DEFAULT 0 CHECK(recipient_count>=0),created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(document_id,tenant_id) REFERENCES procurement.supplier_documents(id,tenant_id) ON DELETE CASCADE,
 UNIQUE(tenant_id,document_id,notice_code)
);
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['supplier_delivery_windows','supplier_delivery_bookings','supplier_rebate_agreements','supplier_rebate_accruals','supplier_invoice_receipt_matches','supplier_document_expiry_notices'] LOOP
  EXECUTE format('ALTER TABLE procurement.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE procurement.%I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('CREATE POLICY %I ON procurement.%I USING(tenant_id=NULLIF(current_setting(''app.tenant_id'',true),'''')::uuid) WITH CHECK(tenant_id=NULLIF(current_setting(''app.tenant_id'',true),'''')::uuid)',t||'_tenant_isolation',t);
 END LOOP;
END $$;
COMMIT;
