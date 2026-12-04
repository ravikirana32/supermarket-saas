BEGIN;
CREATE TABLE commerce.order_exchange_settlements(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 quote_id UUID NOT NULL,
 settlement_type VARCHAR(16) NOT NULL CHECK(settlement_type IN ('even','customer_due','customer_refund')),
 amount_minor BIGINT NOT NULL CHECK(amount_minor>=0),
 currency_code CHAR(3) NOT NULL,
 status VARCHAR(20) NOT NULL CHECK(status IN ('settled','payment_due','refund_due','payment_pending','refund_pending','outcome_unknown','manual_review','failed','cancelled')),
 provider_code VARCHAR(40),
 provider_reference VARCHAR(180),
 idempotency_key VARCHAR(140) NOT NULL,
 last_error VARCHAR(240),
 settled_at TIMESTAMPTZ,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,quote_id),
 UNIQUE(tenant_id,idempotency_key),
 UNIQUE(id,tenant_id),
 FOREIGN KEY(quote_id,tenant_id) REFERENCES commerce.order_exchange_quotes(id,tenant_id) ON DELETE RESTRICT,
 CHECK((settlement_type='even' AND amount_minor=0 AND status='settled') OR (settlement_type<>'even' AND amount_minor>0))
);
CREATE INDEX order_exchange_settlements_status_idx ON commerce.order_exchange_settlements(tenant_id,status,created_at);
CREATE TABLE commerce.order_exchange_settlement_events(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 settlement_id UUID NOT NULL,
 event_type VARCHAR(32) NOT NULL,
 actor_user_id UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
 occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(settlement_id,tenant_id) REFERENCES commerce.order_exchange_settlements(id,tenant_id) ON DELETE RESTRICT
);
ALTER TABLE commerce.order_exchange_settlements ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce.order_exchange_settlements FORCE ROW LEVEL SECURITY;
CREATE POLICY order_exchange_settlements_tenant_policy ON commerce.order_exchange_settlements
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE commerce.order_exchange_settlement_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce.order_exchange_settlement_events FORCE ROW LEVEL SECURITY;
CREATE POLICY order_exchange_settlement_events_tenant_policy ON commerce.order_exchange_settlement_events
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
CREATE FUNCTION commerce.guard_order_exchange_settlement_identity() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF (OLD.tenant_id,OLD.quote_id,OLD.settlement_type,OLD.amount_minor,OLD.currency_code,OLD.idempotency_key)
    IS DISTINCT FROM
    (NEW.tenant_id,NEW.quote_id,NEW.settlement_type,NEW.amount_minor,NEW.currency_code,NEW.idempotency_key)
 THEN RAISE EXCEPTION 'ORDER_EXCHANGE_SETTLEMENT_IDENTITY_IMMUTABLE'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER order_exchange_settlement_identity_immutable BEFORE UPDATE ON commerce.order_exchange_settlements
 FOR EACH ROW EXECUTE FUNCTION commerce.guard_order_exchange_settlement_identity();
CREATE FUNCTION commerce.reject_order_exchange_settlement_event_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'ORDER_EXCHANGE_SETTLEMENT_EVENT_IMMUTABLE'; END $$;
CREATE TRIGGER order_exchange_settlement_events_immutable BEFORE UPDATE OR DELETE ON commerce.order_exchange_settlement_events
 FOR EACH ROW EXECUTE FUNCTION commerce.reject_order_exchange_settlement_event_mutation();
-- Backfill accepted quotes created before durable settlement intents were introduced.
INSERT INTO commerce.order_exchange_settlements
 (tenant_id,quote_id,settlement_type,amount_minor,currency_code,status,idempotency_key,settled_at)
SELECT q.tenant_id,q.id,q.settlement_type,abs(q.difference_minor),q.currency_code,
 CASE WHEN q.settlement_type='even' THEN 'settled'
      WHEN q.settlement_type='customer_due' THEN 'payment_due'
      ELSE 'refund_due' END,
 'exchange-settlement:'||q.id::text,
 CASE WHEN q.settlement_type='even' THEN q.accepted_at ELSE NULL END
FROM commerce.order_exchange_quotes q
WHERE q.status='accepted'
ON CONFLICT(tenant_id,quote_id) DO NOTHING;
INSERT INTO commerce.order_exchange_settlement_events(tenant_id,settlement_id,event_type,metadata)
SELECT s.tenant_id,s.id,'settlement_backfilled',jsonb_build_object('quoteId',s.quote_id)
FROM commerce.order_exchange_settlements s
JOIN commerce.order_exchange_quotes q ON q.id=s.quote_id AND q.tenant_id=s.tenant_id
WHERE q.status='accepted'
 AND NOT EXISTS(SELECT 1 FROM commerce.order_exchange_settlement_events e WHERE e.tenant_id=s.tenant_id AND e.settlement_id=s.id);
COMMIT;