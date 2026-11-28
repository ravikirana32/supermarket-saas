BEGIN;
CREATE SCHEMA IF NOT EXISTS marketplace;

CREATE TABLE marketplace.parent_orders(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 order_number VARCHAR(100) NOT NULL UNIQUE,
 status VARCHAR(20) NOT NULL DEFAULT 'preparing'
  CHECK(status IN ('preparing','placed','failed')),
 payment_method VARCHAR(20) NOT NULL CHECK(payment_method IN ('cash_on_delivery')),
 fulfilment_method VARCHAR(20) NOT NULL CHECK(fulfilment_method IN ('delivery')),
 currency_code CHAR(3) NOT NULL,
 total_minor BIGINT NOT NULL DEFAULT 0 CHECK(total_minor>=0),
 child_count INTEGER NOT NULL DEFAULT 0 CHECK(child_count BETWEEN 0 AND 10),
 idempotency_key VARCHAR(120) NOT NULL,
 failure_code VARCHAR(80),
 compensation_required BOOLEAN NOT NULL DEFAULT false,
 placed_at TIMESTAMPTZ,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(user_id,idempotency_key),
 UNIQUE(id,user_id)
);
CREATE INDEX marketplace_parent_orders_user_idx
 ON marketplace.parent_orders(user_id,created_at DESC);

CREATE TABLE marketplace.parent_order_children(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 parent_order_id UUID NOT NULL,
 user_id UUID NOT NULL,
 tenant_id UUID NOT NULL,
 store_id UUID NOT NULL,
 order_id UUID NOT NULL,
 tenant_slug VARCHAR(80) NOT NULL,
 store_name VARCHAR(180) NOT NULL,
 amount_minor BIGINT NOT NULL CHECK(amount_minor>=0),
 currency_code CHAR(3) NOT NULL,
 sequence_number INTEGER NOT NULL CHECK(sequence_number BETWEEN 1 AND 10),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(parent_order_id,user_id) REFERENCES marketplace.parent_orders(id,user_id) ON DELETE RESTRICT,
 FOREIGN KEY(order_id,tenant_id) REFERENCES commerce.orders(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(store_id,tenant_id) REFERENCES store.stores(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(parent_order_id,tenant_id,store_id),
 UNIQUE(tenant_id,order_id),
 UNIQUE(parent_order_id,sequence_number)
);
CREATE INDEX marketplace_parent_children_parent_idx
 ON marketplace.parent_order_children(parent_order_id,sequence_number);

CREATE TABLE marketplace.parent_order_events(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 parent_order_id UUID NOT NULL,
 user_id UUID NOT NULL,
 event_type VARCHAR(40) NOT NULL,
 metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
 occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(parent_order_id,user_id) REFERENCES marketplace.parent_orders(id,user_id) ON DELETE RESTRICT
);
CREATE INDEX marketplace_parent_events_idx
 ON marketplace.parent_order_events(parent_order_id,occurred_at);

ALTER TABLE marketplace.parent_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE marketplace.parent_orders FORCE ROW LEVEL SECURITY;
CREATE POLICY marketplace_parent_user_isolation ON marketplace.parent_orders
 USING(user_id=NULLIF(current_setting('app.user_id',true),'')::uuid)
 WITH CHECK(user_id=NULLIF(current_setting('app.user_id',true),'')::uuid);

ALTER TABLE marketplace.parent_order_children ENABLE ROW LEVEL SECURITY;
ALTER TABLE marketplace.parent_order_children FORCE ROW LEVEL SECURITY;
CREATE POLICY marketplace_children_user_isolation ON marketplace.parent_order_children
 USING(user_id=NULLIF(current_setting('app.user_id',true),'')::uuid)
 WITH CHECK(user_id=NULLIF(current_setting('app.user_id',true),'')::uuid);

ALTER TABLE marketplace.parent_order_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE marketplace.parent_order_events FORCE ROW LEVEL SECURITY;
CREATE POLICY marketplace_events_user_isolation ON marketplace.parent_order_events
 USING(user_id=NULLIF(current_setting('app.user_id',true),'')::uuid)
 WITH CHECK(user_id=NULLIF(current_setting('app.user_id',true),'')::uuid);

CREATE OR REPLACE FUNCTION marketplace.reject_parent_event_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'marketplace_parent_events_are_append_only'; END $$;
CREATE TRIGGER marketplace_parent_events_no_update_delete
 BEFORE UPDATE OR DELETE ON marketplace.parent_order_events
 FOR EACH ROW EXECUTE FUNCTION marketplace.reject_parent_event_mutation();

COMMIT;
