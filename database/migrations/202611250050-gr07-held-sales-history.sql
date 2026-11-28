BEGIN;
CREATE TABLE billing.held_sales (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id UUID NOT NULL, store_id UUID NOT NULL,
 terminal_id UUID NOT NULL, cashier_user_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 hold_number BIGINT GENERATED ALWAYS AS IDENTITY, status VARCHAR(12) NOT NULL DEFAULT 'held' CHECK(status IN ('held','resumed','voided')),
 customer_reference VARCHAR(120), cart_snapshot JSONB NOT NULL CHECK(jsonb_typeof(cart_snapshot)='object'),
 idempotency_key VARCHAR(120) NOT NULL, request_fingerprint CHAR(64) NOT NULL,
 held_at TIMESTAMPTZ NOT NULL DEFAULT now(), resumed_at TIMESTAMPTZ, voided_at TIMESTAMPTZ,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(store_id,tenant_id) REFERENCES store.stores(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(terminal_id,tenant_id) REFERENCES pos.terminals(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,idempotency_key), UNIQUE(id,tenant_id)
);
CREATE INDEX billing_held_sales_store_status_idx ON billing.held_sales(tenant_id,store_id,status,held_at DESC);
ALTER TABLE billing.held_sales ENABLE ROW LEVEL SECURITY;
ALTER TABLE billing.held_sales FORCE ROW LEVEL SECURITY;
CREATE POLICY held_sales_tenant_isolation ON billing.held_sales
 USING (tenant_id = NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id',true),'')::uuid);
CREATE OR REPLACE FUNCTION billing.guard_held_sale_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF OLD.tenant_id<>NEW.tenant_id OR OLD.store_id<>NEW.store_id OR OLD.terminal_id<>NEW.terminal_id OR
    OLD.cashier_user_id<>NEW.cashier_user_id OR OLD.cart_snapshot<>NEW.cart_snapshot OR OLD.idempotency_key<>NEW.idempotency_key OR
    OLD.request_fingerprint<>NEW.request_fingerprint OR OLD.held_at<>NEW.held_at THEN
  RAISE EXCEPTION 'held_sale_snapshot_is_immutable';
 END IF;
 IF OLD.status<>'held' OR NEW.status NOT IN ('resumed','voided') THEN RAISE EXCEPTION 'held_sale_transition_invalid'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER held_sale_update_guard BEFORE UPDATE ON billing.held_sales FOR EACH ROW EXECUTE FUNCTION billing.guard_held_sale_update();
COMMIT;
