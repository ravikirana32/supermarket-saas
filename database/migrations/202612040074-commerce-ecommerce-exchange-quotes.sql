BEGIN;
CREATE TABLE commerce.order_exchange_quotes(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 order_id UUID NOT NULL,
 store_id UUID NOT NULL,
 customer_id UUID NOT NULL,
 idempotency_key VARCHAR(120) NOT NULL,
 request_fingerprint CHAR(64) NOT NULL,
 currency_code CHAR(3) NOT NULL,
 returned_value_minor BIGINT NOT NULL CHECK(returned_value_minor>=0),
 replacement_value_minor BIGINT NOT NULL CHECK(replacement_value_minor>=0),
 difference_minor BIGINT NOT NULL,
 settlement_type VARCHAR(16) NOT NULL CHECK(settlement_type IN ('even','customer_due','customer_refund')),
 quote_snapshot JSONB NOT NULL,
 status VARCHAR(16) NOT NULL DEFAULT 'quoted' CHECK(status IN ('quoted','accepted','expired','cancelled','rejected','fulfilled')),
 expires_at TIMESTAMPTZ NOT NULL,
 accepted_at TIMESTAMPTZ,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,idempotency_key),
 UNIQUE(id,tenant_id),
 FOREIGN KEY(order_id,tenant_id) REFERENCES commerce.orders(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(store_id,tenant_id) REFERENCES store.stores(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(customer_id,tenant_id) REFERENCES commerce.customers(id,tenant_id) ON DELETE RESTRICT,
 CHECK(difference_minor=replacement_value_minor-returned_value_minor),
 CHECK((difference_minor=0 AND settlement_type='even') OR (difference_minor>0 AND settlement_type='customer_due') OR (difference_minor<0 AND settlement_type='customer_refund'))
);
CREATE INDEX order_exchange_quotes_order_idx ON commerce.order_exchange_quotes(tenant_id,order_id,created_at DESC);
CREATE INDEX order_exchange_quotes_expiry_idx ON commerce.order_exchange_quotes(tenant_id,status,expires_at);
CREATE TABLE commerce.order_exchange_quote_return_lines(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 quote_id UUID NOT NULL,
 order_line_id UUID NOT NULL REFERENCES commerce.order_lines(id) ON DELETE RESTRICT,
 quantity NUMERIC(18,3) NOT NULL CHECK(quantity>0),
 returned_value_minor BIGINT NOT NULL CHECK(returned_value_minor>=0),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,quote_id,order_line_id),
 FOREIGN KEY(quote_id,tenant_id) REFERENCES commerce.order_exchange_quotes(id,tenant_id) ON DELETE RESTRICT
);
CREATE TABLE commerce.order_exchange_quote_replacement_lines(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 quote_id UUID NOT NULL,
 variant_id UUID NOT NULL REFERENCES catalogue.product_variants(id) ON DELETE RESTRICT,
 quantity NUMERIC(18,3) NOT NULL CHECK(quantity>0),
 sku VARCHAR(80) NOT NULL,
 product_name VARCHAR(240) NOT NULL,
 unit_price_minor BIGINT NOT NULL CHECK(unit_price_minor>=0),
 taxable_minor BIGINT NOT NULL CHECK(taxable_minor>=0),
 tax_minor BIGINT NOT NULL CHECK(tax_minor>=0),
 total_minor BIGINT NOT NULL CHECK(total_minor=taxable_minor+tax_minor),
 currency_code CHAR(3) NOT NULL,
 tax_snapshot JSONB NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,quote_id,variant_id),
 FOREIGN KEY(quote_id,tenant_id) REFERENCES commerce.order_exchange_quotes(id,tenant_id) ON DELETE RESTRICT
);
CREATE TABLE commerce.order_exchange_quote_events(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 quote_id UUID NOT NULL,
 event_type VARCHAR(32) NOT NULL,
 actor_user_id UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
 occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(quote_id,tenant_id) REFERENCES commerce.order_exchange_quotes(id,tenant_id) ON DELETE RESTRICT
);
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['order_exchange_quotes','order_exchange_quote_return_lines','order_exchange_quote_replacement_lines','order_exchange_quote_events']
 LOOP
  EXECUTE format('ALTER TABLE commerce.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE commerce.%I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('CREATE POLICY %I ON commerce.%I USING(tenant_id=NULLIF(current_setting(''app.tenant_id'',true),'''')::uuid) WITH CHECK(tenant_id=NULLIF(current_setting(''app.tenant_id'',true),'''')::uuid)',t||'_tenant_policy',t);
 END LOOP;
END $$;
CREATE FUNCTION commerce.guard_order_exchange_quote_snapshot() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF (OLD.tenant_id,OLD.order_id,OLD.store_id,OLD.customer_id,OLD.idempotency_key,OLD.request_fingerprint,
     OLD.currency_code,OLD.returned_value_minor,OLD.replacement_value_minor,OLD.difference_minor,
     OLD.settlement_type,OLD.quote_snapshot,OLD.expires_at)
    IS DISTINCT FROM
    (NEW.tenant_id,NEW.order_id,NEW.store_id,NEW.customer_id,NEW.idempotency_key,NEW.request_fingerprint,
     NEW.currency_code,NEW.returned_value_minor,NEW.replacement_value_minor,NEW.difference_minor,
     NEW.settlement_type,NEW.quote_snapshot,NEW.expires_at)
 THEN RAISE EXCEPTION 'ORDER_EXCHANGE_QUOTE_SNAPSHOT_IMMUTABLE'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER order_exchange_quote_snapshot_immutable BEFORE UPDATE ON commerce.order_exchange_quotes
 FOR EACH ROW EXECUTE FUNCTION commerce.guard_order_exchange_quote_snapshot();
CREATE FUNCTION commerce.reject_order_exchange_quote_child_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'ORDER_EXCHANGE_QUOTE_EVIDENCE_IMMUTABLE'; END $$;
CREATE TRIGGER order_exchange_quote_return_lines_immutable BEFORE UPDATE OR DELETE ON commerce.order_exchange_quote_return_lines
 FOR EACH ROW EXECUTE FUNCTION commerce.reject_order_exchange_quote_child_mutation();
CREATE TRIGGER order_exchange_quote_replacement_lines_immutable BEFORE UPDATE OR DELETE ON commerce.order_exchange_quote_replacement_lines
 FOR EACH ROW EXECUTE FUNCTION commerce.reject_order_exchange_quote_child_mutation();
CREATE TRIGGER order_exchange_quote_events_immutable BEFORE UPDATE OR DELETE ON commerce.order_exchange_quote_events
 FOR EACH ROW EXECUTE FUNCTION commerce.reject_order_exchange_quote_child_mutation();
COMMIT;