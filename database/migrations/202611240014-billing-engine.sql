BEGIN;
CREATE SCHEMA IF NOT EXISTS billing;
CREATE UNIQUE INDEX IF NOT EXISTS promotions_id_tenant_uq ON pricing.promotions(id,tenant_id);
CREATE UNIQUE INDEX IF NOT EXISTS warehouses_id_tenant_store_uq ON store.warehouses(id,tenant_id,store_id);
CREATE UNIQUE INDEX IF NOT EXISTS stock_locations_id_tenant_warehouse_uq ON inventory.stock_locations(id,tenant_id,warehouse_id);
CREATE UNIQUE INDEX IF NOT EXISTS stock_reservations_bill_variant_uq
 ON inventory.stock_reservations(tenant_id,reference_id,location_id,variant_id)
 WHERE reference_type='bill' AND status='active';

CREATE TABLE billing.bill_sequences (
 tenant_id UUID NOT NULL,
 store_id UUID NOT NULL,
 business_date DATE NOT NULL,
 last_value BIGINT NOT NULL DEFAULT 0 CHECK(last_value>=0),
 PRIMARY KEY(tenant_id,store_id,business_date),
 FOREIGN KEY(store_id,tenant_id) REFERENCES store.stores(id,tenant_id) ON DELETE RESTRICT
);

CREATE TABLE billing.bills (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 store_id UUID NOT NULL,
 warehouse_id UUID NOT NULL,
 stock_location_id UUID NOT NULL,
 bill_number VARCHAR(80) NOT NULL,
 idempotency_key VARCHAR(120) NOT NULL,
 channel VARCHAR(16) NOT NULL DEFAULT 'pos' CHECK(channel IN ('pos','ecommerce','marketplace')),
 status VARCHAR(20) NOT NULL CHECK(status IN ('pending_payment','posted','cancelled','partially_refunded','refunded')),
 currency_code CHAR(3) NOT NULL,
 subtotal_minor BIGINT NOT NULL CHECK(subtotal_minor>=0),
 discount_minor BIGINT NOT NULL DEFAULT 0 CHECK(discount_minor>=0),
 taxable_minor BIGINT NOT NULL CHECK(taxable_minor>=0),
 tax_minor BIGINT NOT NULL CHECK(tax_minor>=0),
 total_minor BIGINT NOT NULL CHECK(total_minor>=0),
 paid_minor BIGINT NOT NULL DEFAULT 0 CHECK(paid_minor>=0),
 balance_minor BIGINT NOT NULL CHECK(balance_minor>=0),
 promotion_id UUID,
 customer_reference VARCHAR(120),
 cashier_user_id UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 terminal_id UUID,
 posted_at TIMESTAMPTZ,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(store_id,tenant_id) REFERENCES store.stores(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(warehouse_id,tenant_id,store_id) REFERENCES store.warehouses(id,tenant_id,store_id) ON DELETE RESTRICT,
 FOREIGN KEY(stock_location_id,tenant_id,warehouse_id) REFERENCES inventory.stock_locations(id,tenant_id,warehouse_id) ON DELETE RESTRICT,
 FOREIGN KEY(terminal_id,tenant_id) REFERENCES pos.terminals(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(promotion_id,tenant_id) REFERENCES pricing.promotions(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,bill_number),
 UNIQUE(tenant_id,idempotency_key),
 UNIQUE(id,tenant_id),
 CHECK(total_minor=taxable_minor+tax_minor),
 CHECK(discount_minor<=subtotal_minor),
 CHECK(paid_minor<=total_minor),
 CHECK(balance_minor=total_minor-paid_minor),
 CHECK(status<>'posted' OR (paid_minor=total_minor AND balance_minor=0 AND posted_at IS NOT NULL))
);
CREATE INDEX billing_bills_store_date_idx ON billing.bills(tenant_id,store_id,created_at DESC);
CREATE INDEX billing_bills_status_idx ON billing.bills(tenant_id,status,created_at DESC);

CREATE TABLE billing.bill_lines (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 bill_id UUID NOT NULL,
 line_number INTEGER NOT NULL CHECK(line_number>0),
 variant_id UUID NOT NULL,
 sku VARCHAR(100) NOT NULL,
 product_name VARCHAR(240) NOT NULL,
 quantity NUMERIC(18,3) NOT NULL CHECK(quantity>0),
 mrp_minor BIGINT NOT NULL CHECK(mrp_minor>=0),
 unit_price_minor BIGINT NOT NULL CHECK(unit_price_minor>=0),
 is_tax_inclusive BOOLEAN NOT NULL,
 discount_minor BIGINT NOT NULL DEFAULT 0 CHECK(discount_minor>=0),
 taxable_minor BIGINT NOT NULL CHECK(taxable_minor>=0),
 cgst_bps INTEGER NOT NULL DEFAULT 0,
 sgst_bps INTEGER NOT NULL DEFAULT 0,
 igst_bps INTEGER NOT NULL DEFAULT 0,
 cess_bps INTEGER NOT NULL DEFAULT 0,
 cgst_minor BIGINT NOT NULL DEFAULT 0,
 sgst_minor BIGINT NOT NULL DEFAULT 0,
 igst_minor BIGINT NOT NULL DEFAULT 0,
 cess_minor BIGINT NOT NULL DEFAULT 0,
 tax_minor BIGINT NOT NULL DEFAULT 0,
 total_minor BIGINT NOT NULL CHECK(total_minor>=0),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(bill_id,tenant_id) REFERENCES billing.bills(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(variant_id,tenant_id) REFERENCES catalogue.product_variants(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(bill_id,line_number),
 CHECK(tax_minor=cgst_minor+sgst_minor+igst_minor+cess_minor),
 CHECK(total_minor=taxable_minor+tax_minor)
);
CREATE INDEX billing_bill_lines_variant_idx ON billing.bill_lines(tenant_id,variant_id);

CREATE TABLE billing.tenders (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 bill_id UUID NOT NULL,
 tender_number INTEGER NOT NULL CHECK(tender_number>0),
 method VARCHAR(16) NOT NULL CHECK(method IN ('cash','upi','card','external')),
 status VARCHAR(16) NOT NULL CHECK(status IN ('pending','confirmed','failed','refunded')),
 amount_minor BIGINT NOT NULL CHECK(amount_minor>0),
 currency_code CHAR(3) NOT NULL,
 provider_code VARCHAR(60),
 provider_reference VARCHAR(160),
 idempotency_key VARCHAR(120) NOT NULL,
 confirmed_at TIMESTAMPTZ,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(bill_id,tenant_id) REFERENCES billing.bills(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,idempotency_key),
 UNIQUE(bill_id,tender_number),
 UNIQUE(id,tenant_id)
);
CREATE INDEX billing_tenders_bill_idx ON billing.tenders(tenant_id,bill_id,status);

CREATE TABLE billing.payment_events (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 tender_id UUID NOT NULL,
 provider_code VARCHAR(60) NOT NULL,
 provider_event_id VARCHAR(160) NOT NULL,
 provider_reference VARCHAR(160) NOT NULL,
 event_type VARCHAR(24) NOT NULL CHECK(event_type IN ('payment_confirmed')),
 payload_hash CHAR(64) NOT NULL,
 occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(tender_id,tenant_id) REFERENCES billing.tenders(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,provider_code,provider_event_id)
);

CREATE TABLE billing.promotion_redemptions (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 promotion_id UUID NOT NULL,
 bill_id UUID NOT NULL,
 discount_minor BIGINT NOT NULL CHECK(discount_minor>=0),
 redeemed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(promotion_id,tenant_id) REFERENCES pricing.promotions(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(bill_id,tenant_id) REFERENCES billing.bills(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,bill_id),
 UNIQUE(tenant_id,promotion_id,bill_id)
);

CREATE OR REPLACE FUNCTION billing.reject_posted_bill_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
 IF OLD.status IN ('posted','cancelled','partially_refunded','refunded') THEN
  RAISE EXCEPTION 'posted_bill_is_immutable';
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
END $$;
CREATE TRIGGER bills_posted_immutable
BEFORE UPDATE OR DELETE ON billing.bills
FOR EACH ROW EXECUTE FUNCTION billing.reject_posted_bill_mutation();

CREATE OR REPLACE FUNCTION billing.reject_bill_line_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE current_status text;
BEGIN
 IF TG_OP='DELETE' THEN
  SELECT status INTO current_status FROM billing.bills WHERE id=OLD.bill_id AND tenant_id=OLD.tenant_id;
 ELSE
  SELECT status INTO current_status FROM billing.bills WHERE id=NEW.bill_id AND tenant_id=NEW.tenant_id;
 END IF;
 IF current_status IN ('posted','cancelled','partially_refunded','refunded') THEN
  RAISE EXCEPTION 'posted_bill_lines_are_immutable';
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
END $$;
CREATE TRIGGER bill_lines_immutable_after_post
BEFORE INSERT OR UPDATE OR DELETE ON billing.bill_lines
FOR EACH ROW EXECUTE FUNCTION billing.reject_bill_line_mutation();

CREATE OR REPLACE FUNCTION billing.guard_tender_transition() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
 IF OLD.status<>NEW.status AND NOT (
   (OLD.status='pending' AND NEW.status IN ('confirmed','failed')) OR
   (OLD.status='confirmed' AND NEW.status='refunded')
 ) THEN RAISE EXCEPTION 'invalid_tender_state_transition'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER tenders_state_transition
BEFORE UPDATE OF status ON billing.tenders
FOR EACH ROW EXECUTE FUNCTION billing.guard_tender_transition();

CREATE OR REPLACE FUNCTION billing.reject_payment_event_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'payment_events_are_append_only'; END $$;
CREATE TRIGGER payment_events_no_update_delete
BEFORE UPDATE OR DELETE ON billing.payment_events
FOR EACH ROW EXECUTE FUNCTION billing.reject_payment_event_mutation();

DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['bill_sequences','bills','bill_lines','tenders','payment_events','promotion_redemptions']
 LOOP
  EXECUTE format('ALTER TABLE billing.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE billing.%I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('CREATE POLICY %I ON billing.%I USING (tenant_id = NULLIF(current_setting(''app.tenant_id'',true),'''')::uuid) WITH CHECK (tenant_id = NULLIF(current_setting(''app.tenant_id'',true),'''')::uuid)',t||'_tenant_isolation',t);
 END LOOP;
END $$;

INSERT INTO identity.permissions(code,description) VALUES
 ('billing.checkout.create','Create POS checkout bills'),
 ('billing.bill.read','Read posted and pending bills and receipts'),
 ('billing.payment.confirm','Confirm payments through a trusted payment adapter'),
 ('billing.promotion.manage','Manage tenant checkout promotions')
ON CONFLICT(code) DO NOTHING;
COMMIT;
