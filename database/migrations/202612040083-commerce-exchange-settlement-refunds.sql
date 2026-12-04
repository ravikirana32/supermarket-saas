BEGIN;
CREATE TABLE commerce.order_exchange_settlement_refunds(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,settlement_id UUID NOT NULL,order_id UUID NOT NULL,
 original_payment_reference VARCHAR(180) NOT NULL,amount_minor BIGINT NOT NULL CHECK(amount_minor>0),currency_code CHAR(3) NOT NULL,
 idempotency_key VARCHAR(160) NOT NULL,status VARCHAR(20) NOT NULL CHECK(status IN ('pending_dispatch','submitted','outcome_unknown','failed','manual_review','confirmed')),
 provider_refund_reference VARCHAR(180),payload_hash CHAR(64),dispatch_attempts INTEGER NOT NULL DEFAULT 0 CHECK(dispatch_attempts>=0),
 last_error VARCHAR(180),confirmed_at TIMESTAMPTZ,created_at TIMESTAMPTZ NOT NULL DEFAULT now(),updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,settlement_id),UNIQUE(tenant_id,idempotency_key),UNIQUE(id,tenant_id),
 FOREIGN KEY(settlement_id,tenant_id) REFERENCES commerce.order_exchange_settlements(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(order_id,tenant_id) REFERENCES commerce.orders(id,tenant_id) ON DELETE RESTRICT
);
CREATE TABLE commerce.order_exchange_settlement_refund_events(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,refund_id UUID NOT NULL,
 provider_event_id VARCHAR(180) NOT NULL,provider_reference VARCHAR(180) NOT NULL,payload_hash CHAR(64) NOT NULL,
 event_type VARCHAR(20) NOT NULL CHECK(event_type IN ('refund_confirmed','refund_failed')),occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,provider_event_id),
 FOREIGN KEY(refund_id,tenant_id) REFERENCES commerce.order_exchange_settlement_refunds(id,tenant_id) ON DELETE RESTRICT
);
ALTER TABLE commerce.order_exchange_settlement_refunds ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce.order_exchange_settlement_refunds FORCE ROW LEVEL SECURITY;
CREATE POLICY order_exchange_settlement_refunds_tenant_policy ON commerce.order_exchange_settlement_refunds
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE commerce.order_exchange_settlement_refund_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce.order_exchange_settlement_refund_events FORCE ROW LEVEL SECURITY;
CREATE POLICY order_exchange_settlement_refund_events_tenant_policy ON commerce.order_exchange_settlement_refund_events
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
CREATE FUNCTION commerce.reject_exchange_settlement_refund_event_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'EXCHANGE_SETTLEMENT_REFUND_EVENT_IMMUTABLE'; END $$;
CREATE TRIGGER order_exchange_settlement_refund_events_immutable BEFORE UPDATE OR DELETE ON commerce.order_exchange_settlement_refund_events
 FOR EACH ROW EXECUTE FUNCTION commerce.reject_exchange_settlement_refund_event_mutation();
COMMIT;