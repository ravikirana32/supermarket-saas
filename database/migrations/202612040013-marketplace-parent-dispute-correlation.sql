BEGIN;
CREATE TABLE marketplace.parent_order_disputes(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),parent_order_id UUID NOT NULL,parent_child_id UUID NOT NULL,user_id UUID NOT NULL,
 tenant_id UUID NOT NULL,store_id UUID NOT NULL,order_id UUID NOT NULL,dispute_id UUID NOT NULL,
 provider_code VARCHAR(40) NOT NULL,provider_dispute_id VARCHAR(180) NOT NULL,
 amount_minor BIGINT NOT NULL CHECK(amount_minor>0),currency_code CHAR(3) NOT NULL,
 settlement_amount_minor BIGINT NOT NULL CHECK(settlement_amount_minor>=0),settlement_currency_code CHAR(3) NOT NULL,
 fx_rate NUMERIC(20,8) NOT NULL CHECK(fx_rate>0),status VARCHAR(24) NOT NULL,evidence_due_at TIMESTAMPTZ,
 last_provider_event_id VARCHAR(180) NOT NULL,payload_hash CHAR(64) NOT NULL,created_at TIMESTAMPTZ NOT NULL DEFAULT now(),updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(parent_order_id,user_id) REFERENCES marketplace.parent_orders(id,user_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,dispute_id),UNIQUE(tenant_id,provider_code,provider_dispute_id)
);
CREATE INDEX parent_order_disputes_order_idx ON marketplace.parent_order_disputes(user_id,parent_order_id,status,created_at);
CREATE TABLE marketplace.parent_order_dispute_events(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),parent_dispute_id UUID NOT NULL,parent_order_id UUID NOT NULL,parent_child_id UUID NOT NULL,
 user_id UUID NOT NULL,tenant_id UUID NOT NULL,dispute_id UUID NOT NULL,provider_code VARCHAR(40) NOT NULL,provider_event_id VARCHAR(180) NOT NULL,
 status VARCHAR(24) NOT NULL,payload_hash CHAR(64) NOT NULL,metadata JSONB NOT NULL DEFAULT '{}'::jsonb,created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(parent_dispute_id) REFERENCES marketplace.parent_order_disputes(id) ON DELETE RESTRICT,
 FOREIGN KEY(parent_order_id,user_id) REFERENCES marketplace.parent_orders(id,user_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,provider_code,provider_event_id)
);
CREATE INDEX parent_order_dispute_events_idx ON marketplace.parent_order_dispute_events(user_id,parent_order_id,created_at);
ALTER TABLE marketplace.parent_order_disputes ENABLE ROW LEVEL SECURITY;ALTER TABLE marketplace.parent_order_disputes FORCE ROW LEVEL SECURITY;
CREATE POLICY parent_order_disputes_user_policy ON marketplace.parent_order_disputes USING(user_id=NULLIF(current_setting('app.user_id',true),'')::uuid) WITH CHECK(user_id=NULLIF(current_setting('app.user_id',true),'')::uuid);
ALTER TABLE marketplace.parent_order_dispute_events ENABLE ROW LEVEL SECURITY;ALTER TABLE marketplace.parent_order_dispute_events FORCE ROW LEVEL SECURITY;
CREATE POLICY parent_order_dispute_events_user_policy ON marketplace.parent_order_dispute_events USING(user_id=NULLIF(current_setting('app.user_id',true),'')::uuid) WITH CHECK(user_id=NULLIF(current_setting('app.user_id',true),'')::uuid);
CREATE FUNCTION marketplace.reject_parent_order_dispute_event_mutation_p392() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'MARKETPLACE_PARENT_DISPUTE_EVENTS_APPEND_ONLY'; END $$;
CREATE TRIGGER parent_order_dispute_events_append_only BEFORE UPDATE OR DELETE ON marketplace.parent_order_dispute_events FOR EACH ROW EXECUTE FUNCTION marketplace.reject_parent_order_dispute_event_mutation_p392();
COMMIT;
