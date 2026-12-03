BEGIN;
CREATE TABLE marketplace.parent_order_saga_context(
 parent_order_id UUID NOT NULL,user_id UUID NOT NULL,payment_method VARCHAR(24) NOT NULL CHECK(payment_method IN ('cash_on_delivery','online')),
 fulfilment_method VARCHAR(24) NOT NULL CHECK(fulfilment_method IN ('delivery','pickup')),currency_code CHAR(3) NOT NULL,
 address JSONB,profile JSONB NOT NULL,provider_code VARCHAR(60),created_at TIMESTAMPTZ NOT NULL DEFAULT now(),updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 PRIMARY KEY(parent_order_id,user_id),
 FOREIGN KEY(parent_order_id,user_id) REFERENCES marketplace.parent_orders(id,user_id) ON DELETE RESTRICT
);
CREATE TABLE marketplace.parent_order_saga_steps(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),parent_order_id UUID NOT NULL,user_id UUID NOT NULL,tenant_id UUID NOT NULL,store_id UUID NOT NULL,
 sequence_number INTEGER NOT NULL CHECK(sequence_number BETWEEN 1 AND 10),tenant_slug VARCHAR(80) NOT NULL,store_name VARCHAR(180) NOT NULL,
 cart_id UUID NOT NULL,customer_note VARCHAR(500),delivery_slot_id UUID,local_currency_code CHAR(3) NOT NULL,
 settlement_currency_code CHAR(3) NOT NULL,fx_rate NUMERIC(20,8) NOT NULL CHECK(fx_rate>0),fx_source VARCHAR(80) NOT NULL,
 status VARCHAR(24) NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','creating','created','failed','compensation_pending','compensated','manual_review')),
 order_id UUID,amount_minor BIGINT CHECK(amount_minor>=0),settlement_amount_minor BIGINT CHECK(settlement_amount_minor>=0),
 attempts INTEGER NOT NULL DEFAULT 0 CHECK(attempts>=0),lease_expires_at TIMESTAMPTZ,next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT now(),last_error VARCHAR(240),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(parent_order_id,user_id) REFERENCES marketplace.parent_orders(id,user_id) ON DELETE RESTRICT,
 FOREIGN KEY(store_id,tenant_id) REFERENCES store.stores(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(order_id,tenant_id) REFERENCES commerce.orders(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(parent_order_id,sequence_number),UNIQUE(tenant_id,order_id)
);
CREATE INDEX marketplace_saga_steps_recovery_idx ON marketplace.parent_order_saga_steps(status,next_attempt_at,lease_expires_at,updated_at);
CREATE INDEX marketplace_saga_steps_parent_idx ON marketplace.parent_order_saga_steps(parent_order_id,sequence_number);
ALTER TABLE marketplace.parent_order_saga_context ENABLE ROW LEVEL SECURITY;
ALTER TABLE marketplace.parent_order_saga_context FORCE ROW LEVEL SECURITY;
CREATE POLICY marketplace_saga_context_user_isolation ON marketplace.parent_order_saga_context
 USING(user_id=NULLIF(current_setting('app.user_id',true),'')::uuid)
 WITH CHECK(user_id=NULLIF(current_setting('app.user_id',true),'')::uuid);
ALTER TABLE marketplace.parent_order_saga_steps ENABLE ROW LEVEL SECURITY;
ALTER TABLE marketplace.parent_order_saga_steps FORCE ROW LEVEL SECURITY;
CREATE POLICY marketplace_saga_steps_user_isolation ON marketplace.parent_order_saga_steps
 USING(user_id=NULLIF(current_setting('app.user_id',true),'')::uuid)
 WITH CHECK(user_id=NULLIF(current_setting('app.user_id',true),'')::uuid);
COMMIT;