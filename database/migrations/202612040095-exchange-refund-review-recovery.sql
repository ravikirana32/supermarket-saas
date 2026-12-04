BEGIN;
CREATE TABLE commerce.order_exchange_settlement_refund_review_events(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,refund_id UUID NOT NULL,
 action VARCHAR(40) NOT NULL CHECK(action IN ('reopen_for_reconciliation')),
 note TEXT NOT NULL CHECK(length(trim(note))>=8),prior_dispatch_attempts INTEGER NOT NULL CHECK(prior_dispatch_attempts>=0),
 actor_user_id UUID NOT NULL,occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(refund_id,tenant_id) REFERENCES commerce.order_exchange_settlement_refunds(id,tenant_id) ON DELETE RESTRICT
);
ALTER TABLE commerce.order_exchange_settlement_refund_review_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce.order_exchange_settlement_refund_review_events FORCE ROW LEVEL SECURITY;
CREATE POLICY order_exchange_settlement_refund_review_events_tenant_policy
 ON commerce.order_exchange_settlement_refund_review_events
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
CREATE FUNCTION commerce.reject_exchange_settlement_refund_review_event_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'EXCHANGE_SETTLEMENT_REFUND_REVIEW_EVENT_IMMUTABLE'; END $$;
CREATE TRIGGER order_exchange_settlement_refund_review_events_immutable BEFORE UPDATE OR DELETE ON commerce.order_exchange_settlement_refund_review_events
 FOR EACH ROW EXECUTE FUNCTION commerce.reject_exchange_settlement_refund_review_event_mutation();
COMMIT;