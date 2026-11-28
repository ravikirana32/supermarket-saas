BEGIN;
CREATE SCHEMA IF NOT EXISTS commerce;

CREATE TABLE commerce.customers(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 user_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 display_name VARCHAR(180) NOT NULL,
 email VARCHAR(320),
 phone VARCHAR(32),
 status VARCHAR(16) NOT NULL DEFAULT 'active' CHECK(status IN ('active','blocked')),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,user_id),
 UNIQUE(id,tenant_id)
);
CREATE TABLE commerce.customer_addresses(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 customer_id UUID NOT NULL,
 label VARCHAR(60) NOT NULL DEFAULT 'Home',
 recipient_name VARCHAR(180) NOT NULL,
 phone VARCHAR(32) NOT NULL,
 line1 VARCHAR(180) NOT NULL,
 line2 VARCHAR(180),
 locality VARCHAR(120),
 city VARCHAR(100) NOT NULL,
 district VARCHAR(100),
 state_code CHAR(2) NOT NULL,
 postal_code VARCHAR(12) NOT NULL,
 country_code CHAR(2) NOT NULL DEFAULT 'IN',
 is_default BOOLEAN NOT NULL DEFAULT false,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(customer_id,tenant_id) REFERENCES commerce.customers(id,tenant_id) ON DELETE CASCADE,
 UNIQUE(id,tenant_id)
);
CREATE INDEX customer_addresses_lookup_idx ON commerce.customer_addresses(tenant_id,customer_id,is_default);

CREATE TABLE commerce.carts(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 customer_id UUID NOT NULL,
 store_id UUID NOT NULL,
 status VARCHAR(16) NOT NULL DEFAULT 'active' CHECK(status IN ('active','converted','abandoned')),
 currency_code CHAR(3) NOT NULL,
 version BIGINT NOT NULL DEFAULT 1,
 expires_at TIMESTAMPTZ,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(customer_id,tenant_id) REFERENCES commerce.customers(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(store_id,tenant_id) REFERENCES store.stores(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(id,tenant_id)
);
CREATE UNIQUE INDEX commerce_one_active_cart_uq ON commerce.carts(tenant_id,customer_id,store_id) WHERE status='active';
CREATE TABLE commerce.cart_lines(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 cart_id UUID NOT NULL,
 variant_id UUID NOT NULL,
 quantity NUMERIC(18,3) NOT NULL CHECK(quantity>0),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(cart_id,tenant_id) REFERENCES commerce.carts(id,tenant_id) ON DELETE CASCADE,
 FOREIGN KEY(variant_id,tenant_id) REFERENCES catalogue.product_variants(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(cart_id,variant_id)
);

CREATE TABLE commerce.orders(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 order_number VARCHAR(80) NOT NULL,
 customer_id UUID NOT NULL,
 store_id UUID NOT NULL,
 warehouse_id UUID NOT NULL,
 stock_location_id UUID NOT NULL,
 cart_id UUID,
 channel VARCHAR(16) NOT NULL DEFAULT 'ecommerce' CHECK(channel IN ('ecommerce','marketplace')),
 fulfilment_method VARCHAR(12) NOT NULL CHECK(fulfilment_method IN ('pickup','delivery')),
 status VARCHAR(24) NOT NULL CHECK(status IN ('awaiting_payment','confirmed','processing','ready_for_pickup','out_for_delivery','completed','cancelled','payment_failed')),
 payment_status VARCHAR(16) NOT NULL CHECK(payment_status IN ('pending','pending_cod','paid','failed','refunded')),
 payment_method VARCHAR(16) NOT NULL CHECK(payment_method IN ('online','cash_on_delivery')),
 currency_code CHAR(3) NOT NULL,
 subtotal_minor BIGINT NOT NULL CHECK(subtotal_minor>=0),
 discount_minor BIGINT NOT NULL DEFAULT 0 CHECK(discount_minor>=0),
 tax_minor BIGINT NOT NULL CHECK(tax_minor>=0),
 delivery_fee_minor BIGINT NOT NULL DEFAULT 0 CHECK(delivery_fee_minor>=0),
 total_minor BIGINT NOT NULL CHECK(total_minor>=0),
 customer_note VARCHAR(500),
 address_snapshot JSONB,
 idempotency_key VARCHAR(120) NOT NULL,
 expires_at TIMESTAMPTZ,
 placed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(customer_id,tenant_id) REFERENCES commerce.customers(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(store_id,tenant_id) REFERENCES store.stores(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(warehouse_id,tenant_id,store_id) REFERENCES store.warehouses(id,tenant_id,store_id) ON DELETE RESTRICT,
 FOREIGN KEY(stock_location_id,tenant_id,warehouse_id) REFERENCES inventory.stock_locations(id,tenant_id,warehouse_id) ON DELETE RESTRICT,
 FOREIGN KEY(cart_id,tenant_id) REFERENCES commerce.carts(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,order_number),
 UNIQUE(tenant_id,idempotency_key),
 UNIQUE(id,tenant_id)
);
CREATE INDEX commerce_orders_customer_idx ON commerce.orders(tenant_id,customer_id,placed_at DESC);
CREATE INDEX commerce_orders_store_status_idx ON commerce.orders(tenant_id,store_id,status,placed_at DESC);

CREATE TABLE commerce.order_lines(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 order_id UUID NOT NULL,
 line_number INTEGER NOT NULL CHECK(line_number>0),
 variant_id UUID NOT NULL,
 sku VARCHAR(100) NOT NULL,
 product_name VARCHAR(240) NOT NULL,
 quantity NUMERIC(18,3) NOT NULL CHECK(quantity>0),
 unit_price_minor BIGINT NOT NULL CHECK(unit_price_minor>=0),
 taxable_minor BIGINT NOT NULL CHECK(taxable_minor>=0),
 cgst_bps INTEGER NOT NULL DEFAULT 0,
 sgst_bps INTEGER NOT NULL DEFAULT 0,
 igst_bps INTEGER NOT NULL DEFAULT 0,
 cess_bps INTEGER NOT NULL DEFAULT 0,
 cgst_minor BIGINT NOT NULL DEFAULT 0,
 sgst_minor BIGINT NOT NULL DEFAULT 0,
 igst_minor BIGINT NOT NULL DEFAULT 0,
 cess_minor BIGINT NOT NULL DEFAULT 0,
 tax_minor BIGINT NOT NULL CHECK(tax_minor>=0),
 total_minor BIGINT NOT NULL CHECK(total_minor>=0),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(order_id,tenant_id) REFERENCES commerce.orders(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(variant_id,tenant_id) REFERENCES catalogue.product_variants(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(order_id,line_number)
);
CREATE TABLE commerce.order_reservations(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 order_id UUID NOT NULL,
 warehouse_id UUID NOT NULL,
 location_id UUID NOT NULL,
 variant_id UUID NOT NULL,
 quantity NUMERIC(18,3) NOT NULL CHECK(quantity>0),
 status VARCHAR(12) NOT NULL DEFAULT 'active' CHECK(status IN ('active','released','fulfilled','expired')),
 expires_at TIMESTAMPTZ,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(order_id,tenant_id) REFERENCES commerce.orders(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(warehouse_id,tenant_id) REFERENCES store.warehouses(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(location_id,tenant_id) REFERENCES inventory.stock_locations(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(variant_id,tenant_id) REFERENCES catalogue.product_variants(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,order_id,location_id,variant_id)
);
CREATE TABLE commerce.order_payments(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 order_id UUID NOT NULL,
 provider_code VARCHAR(60) NOT NULL,
 provider_reference VARCHAR(160),
 amount_minor BIGINT NOT NULL CHECK(amount_minor>0),
 currency_code CHAR(3) NOT NULL,
 status VARCHAR(16) NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','confirmed','failed','refunded')),
 idempotency_key VARCHAR(120) NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(order_id,tenant_id) REFERENCES commerce.orders(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,idempotency_key),
 UNIQUE(id,tenant_id)
);
CREATE TABLE commerce.order_payment_events(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 payment_id UUID NOT NULL,
 provider_code VARCHAR(60) NOT NULL,
 provider_event_id VARCHAR(160) NOT NULL,
 provider_reference VARCHAR(160) NOT NULL,
 event_type VARCHAR(24) NOT NULL CHECK(event_type IN ('payment_confirmed','payment_failed')),
 payload_hash CHAR(64) NOT NULL,
 occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(payment_id,tenant_id) REFERENCES commerce.order_payments(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,provider_code,provider_event_id)
);
CREATE TABLE commerce.order_events(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 order_id UUID NOT NULL,
 event_type VARCHAR(40) NOT NULL,
 from_status VARCHAR(24),
 to_status VARCHAR(24),
 actor_user_id UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
 occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(order_id,tenant_id) REFERENCES commerce.orders(id,tenant_id) ON DELETE RESTRICT
);
CREATE INDEX commerce_order_events_idx ON commerce.order_events(tenant_id,order_id,occurred_at);
CREATE OR REPLACE FUNCTION commerce.reject_order_line_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'order_lines_are_immutable_snapshots'; END $$;
CREATE TRIGGER order_lines_no_update_delete BEFORE UPDATE OR DELETE ON commerce.order_lines
FOR EACH ROW EXECUTE FUNCTION commerce.reject_order_line_mutation();

CREATE OR REPLACE FUNCTION commerce.guard_order_status_transition() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
 IF OLD.status IS DISTINCT FROM NEW.status AND NOT (
  (OLD.status='awaiting_payment' AND NEW.status IN ('confirmed','payment_failed','cancelled')) OR
  (OLD.status='confirmed' AND NEW.status IN ('processing','cancelled')) OR
  (OLD.status='processing' AND NEW.status IN ('ready_for_pickup','out_for_delivery','cancelled')) OR
  (OLD.status IN ('ready_for_pickup','out_for_delivery') AND NEW.status IN ('completed','cancelled'))
 ) THEN RAISE EXCEPTION 'invalid_commerce_order_status_transition'; END IF;
 IF OLD.payment_status IS DISTINCT FROM NEW.payment_status AND NOT (
  (OLD.payment_status='pending' AND NEW.payment_status IN ('paid','failed')) OR
  (OLD.payment_status='failed' AND NEW.payment_status='paid') OR
  (OLD.payment_status='pending_cod' AND NEW.payment_status='paid')
 ) THEN RAISE EXCEPTION 'invalid_commerce_payment_status_transition'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER commerce_order_status_guard BEFORE UPDATE OF status,payment_status ON commerce.orders
FOR EACH ROW EXECUTE FUNCTION commerce.guard_order_status_transition();

CREATE OR REPLACE FUNCTION commerce.guard_order_payment_transition() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
 IF OLD.status IS DISTINCT FROM NEW.status AND NOT (
  OLD.status='pending' AND NEW.status IN ('confirmed','failed') OR
  (OLD.status='failed' AND NEW.status='confirmed')
 ) THEN RAISE EXCEPTION 'invalid_commerce_payment_transition'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER commerce_payment_status_guard BEFORE UPDATE OF status ON commerce.order_payments
FOR EACH ROW EXECUTE FUNCTION commerce.guard_order_payment_transition();

CREATE OR REPLACE FUNCTION commerce.reject_order_event_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'order_events_are_append_only'; END $$;
CREATE TRIGGER order_events_no_update_delete BEFORE UPDATE OR DELETE ON commerce.order_events
FOR EACH ROW EXECUTE FUNCTION commerce.reject_order_event_mutation();
CREATE OR REPLACE FUNCTION commerce.reject_payment_event_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'order_payment_events_are_append_only'; END $$;
CREATE TRIGGER order_payment_events_no_update_delete BEFORE UPDATE OR DELETE ON commerce.order_payment_events
FOR EACH ROW EXECUTE FUNCTION commerce.reject_payment_event_mutation();

DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['customers','customer_addresses','carts','cart_lines','orders','order_lines',
  'order_reservations','order_payments','order_payment_events','order_events']
 LOOP
  EXECUTE format('ALTER TABLE commerce.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE commerce.%I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('CREATE POLICY %I ON commerce.%I USING (tenant_id=NULLIF(current_setting(''app.tenant_id'',true),'''')::uuid) WITH CHECK (tenant_id=NULLIF(current_setting(''app.tenant_id'',true),'''')::uuid)',t||'_tenant_isolation',t);
 END LOOP;
END $$;
INSERT INTO identity.permissions(code,description) VALUES
 ('commerce.cart.manage','Manage customer ecommerce carts'),
 ('commerce.order.read','Read customer ecommerce orders'),
 ('commerce.order.manage','Manage store ecommerce order fulfilment')
ON CONFLICT(code) DO NOTHING;
COMMIT;
