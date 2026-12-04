BEGIN;
CREATE TABLE commerce.order_exchange_settlement_payment_attempts(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,settlement_id UUID NOT NULL,
 attempt_number INTEGER NOT NULL CHECK(attempt_number>0),provider_code VARCHAR(40) NOT NULL,
 reference_id VARCHAR(40) NOT NULL,provider_session_id VARCHAR(100),checkout_url TEXT,
 amount_minor BIGINT NOT NULL CHECK(amount_minor>0),currency_code CHAR(3) NOT NULL,
 idempotency_key VARCHAR(160) NOT NULL,status VARCHAR(16) NOT NULL CHECK(status IN ('requesting','ready','unknown','confirmed','failed','expired')),
 provider_reference VARCHAR(180),payload_hash CHAR(64),last_error VARCHAR(180),expires_at TIMESTAMPTZ,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,settlement_id,attempt_number),UNIQUE(tenant_id,idempotency_key),UNIQUE(tenant_id,provider_session_id),
 FOREIGN KEY(settlement_id,tenant_id) REFERENCES commerce.order_exchange_settlements(id,tenant_id) ON DELETE RESTRICT
);
CREATE TABLE commerce.order_exchange_settlement_payment_events(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,settlement_id UUID NOT NULL,
 provider_event_id VARCHAR(180) NOT NULL,provider_reference VARCHAR(180) NOT NULL,payload_hash CHAR(64) NOT NULL,
 event_type VARCHAR(32) NOT NULL,occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,provider_event_id),
 FOREIGN KEY(settlement_id,tenant_id) REFERENCES commerce.order_exchange_settlements(id,tenant_id) ON DELETE RESTRICT
);
ALTER TABLE commerce.order_exchange_settlement_payment_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce.order_exchange_settlement_payment_attempts FORCE ROW LEVEL SECURITY;
CREATE POLICY order_exchange_settlement_payment_attempts_tenant_policy ON commerce.order_exchange_settlement_payment_attempts
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE commerce.order_exchange_settlement_payment_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce.order_exchange_settlement_payment_events FORCE ROW LEVEL SECURITY;
CREATE POLICY order_exchange_settlement_payment_events_tenant_policy ON commerce.order_exchange_settlement_payment_events
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
CREATE FUNCTION commerce.reject_exchange_settlement_payment_event_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'EXCHANGE_SETTLEMENT_PAYMENT_EVENT_IMMUTABLE'; END $$;
CREATE TRIGGER order_exchange_settlement_payment_events_immutable BEFORE UPDATE OR DELETE ON commerce.order_exchange_settlement_payment_events
 FOR EACH ROW EXECUTE FUNCTION commerce.reject_exchange_settlement_payment_event_mutation();
COMMIT;