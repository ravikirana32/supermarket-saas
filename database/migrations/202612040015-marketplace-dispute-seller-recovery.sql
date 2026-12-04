BEGIN;
CREATE TABLE marketplace.parent_order_dispute_recoveries(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),parent_dispute_id UUID NOT NULL,parent_order_id UUID NOT NULL,user_id UUID NOT NULL,
 parent_child_id UUID NOT NULL,transfer_row_id UUID,tenant_id UUID NOT NULL,store_id UUID NOT NULL,
 dispute_amount_minor BIGINT NOT NULL CHECK(dispute_amount_minor>0),reversal_amount_minor BIGINT NOT NULL DEFAULT 0 CHECK(reversal_amount_minor>=0),
 shortfall_amount_minor BIGINT NOT NULL DEFAULT 0 CHECK(shortfall_amount_minor>=0),currency_code CHAR(3) NOT NULL,
 transfer_reversed_before_minor BIGINT NOT NULL DEFAULT 0 CHECK(transfer_reversed_before_minor>=0),
 provider_reversal_id VARCHAR(120),status VARCHAR(24) NOT NULL CHECK(status IN ('creating','outcome_unknown','pending','confirmed','seller_receivable','attention_required','resolved')),
 idempotency_key VARCHAR(180) NOT NULL UNIQUE,provider_response JSONB NOT NULL DEFAULT '{}'::jsonb,failure_code VARCHAR(100),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(parent_dispute_id) REFERENCES marketplace.parent_order_disputes(id) ON DELETE RESTRICT,
 FOREIGN KEY(parent_order_id,user_id) REFERENCES marketplace.parent_orders(id,user_id) ON DELETE RESTRICT,
 FOREIGN KEY(transfer_row_id) REFERENCES marketplace.parent_payment_transfers(id) ON DELETE RESTRICT
);
CREATE UNIQUE INDEX parent_dispute_recovery_transfer_uq ON marketplace.parent_order_dispute_recoveries(parent_dispute_id,transfer_row_id) WHERE transfer_row_id IS NOT NULL;
CREATE UNIQUE INDEX parent_dispute_recovery_shortfall_uq ON marketplace.parent_order_dispute_recoveries(parent_dispute_id) WHERE transfer_row_id IS NULL;
CREATE INDEX parent_dispute_recovery_queue_idx ON marketplace.parent_order_dispute_recoveries(user_id,status,created_at);
CREATE TABLE marketplace.parent_order_dispute_recovery_events(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),recovery_id UUID NOT NULL,parent_dispute_id UUID NOT NULL,parent_order_id UUID NOT NULL,
 user_id UUID NOT NULL,tenant_id UUID NOT NULL,event_key VARCHAR(220) NOT NULL,event_type VARCHAR(24) NOT NULL,
 metadata JSONB NOT NULL DEFAULT '{}'::jsonb,created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(recovery_id) REFERENCES marketplace.parent_order_dispute_recoveries(id) ON DELETE RESTRICT,
 FOREIGN KEY(parent_dispute_id) REFERENCES marketplace.parent_order_disputes(id) ON DELETE RESTRICT,
 FOREIGN KEY(parent_order_id,user_id) REFERENCES marketplace.parent_orders(id,user_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,event_key)
);
ALTER TABLE marketplace.parent_order_dispute_recoveries ENABLE ROW LEVEL SECURITY;ALTER TABLE marketplace.parent_order_dispute_recoveries FORCE ROW LEVEL SECURITY;
CREATE POLICY parent_order_dispute_recoveries_user_policy ON marketplace.parent_order_dispute_recoveries USING(user_id=NULLIF(current_setting('app.user_id',true),'')::uuid) WITH CHECK(user_id=NULLIF(current_setting('app.user_id',true),'')::uuid);
ALTER TABLE marketplace.parent_order_dispute_recovery_events ENABLE ROW LEVEL SECURITY;ALTER TABLE marketplace.parent_order_dispute_recovery_events FORCE ROW LEVEL SECURITY;
CREATE POLICY parent_order_dispute_recovery_events_user_policy ON marketplace.parent_order_dispute_recovery_events USING(user_id=NULLIF(current_setting('app.user_id',true),'')::uuid) WITH CHECK(user_id=NULLIF(current_setting('app.user_id',true),'')::uuid);
CREATE FUNCTION marketplace.reject_parent_dispute_recovery_event_mutation_p393() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'MARKETPLACE_PARENT_DISPUTE_RECOVERY_EVENTS_APPEND_ONLY'; END $$;
CREATE TRIGGER parent_order_dispute_recovery_events_append_only BEFORE UPDATE OR DELETE ON marketplace.parent_order_dispute_recovery_events FOR EACH ROW EXECUTE FUNCTION marketplace.reject_parent_dispute_recovery_event_mutation_p393();
COMMIT;
