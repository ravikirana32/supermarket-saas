BEGIN;
CREATE TABLE commerce.order_exchange_settlement_refund_review_requests(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,refund_id UUID NOT NULL,quote_id UUID NOT NULL,
 note TEXT NOT NULL CHECK(length(trim(note))>=8),prior_dispatch_attempts INTEGER NOT NULL CHECK(prior_dispatch_attempts>=0),
 requested_by UUID NOT NULL,created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(id,tenant_id),
 FOREIGN KEY(refund_id,tenant_id) REFERENCES commerce.order_exchange_settlement_refunds(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(quote_id,tenant_id) REFERENCES commerce.order_exchange_quotes(id,tenant_id) ON DELETE RESTRICT
);
CREATE TABLE commerce.order_exchange_settlement_refund_review_decisions(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,request_id UUID NOT NULL,
 decision VARCHAR(12) NOT NULL CHECK(decision IN ('approved','rejected')),
 note TEXT NOT NULL CHECK(length(trim(note))>=8),reviewed_by UUID NOT NULL,reviewed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(request_id),FOREIGN KEY(request_id,tenant_id) REFERENCES commerce.order_exchange_settlement_refund_review_requests(id,tenant_id) ON DELETE RESTRICT
);
ALTER TABLE commerce.order_exchange_settlement_refund_review_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce.order_exchange_settlement_refund_review_requests FORCE ROW LEVEL SECURITY;
CREATE POLICY exchange_refund_review_requests_tenant_policy ON commerce.order_exchange_settlement_refund_review_requests
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE commerce.order_exchange_settlement_refund_review_decisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce.order_exchange_settlement_refund_review_decisions FORCE ROW LEVEL SECURITY;
CREATE POLICY exchange_refund_review_decisions_tenant_policy ON commerce.order_exchange_settlement_refund_review_decisions
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
CREATE FUNCTION commerce.reject_exchange_refund_reopen_review_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'EXCHANGE_REFUND_REOPEN_REVIEW_EVIDENCE_IMMUTABLE'; END $$;
CREATE TRIGGER exchange_refund_review_requests_immutable BEFORE UPDATE OR DELETE ON commerce.order_exchange_settlement_refund_review_requests
 FOR EACH ROW EXECUTE FUNCTION commerce.reject_exchange_refund_reopen_review_mutation();
CREATE TRIGGER exchange_refund_review_decisions_immutable BEFORE UPDATE OR DELETE ON commerce.order_exchange_settlement_refund_review_decisions
 FOR EACH ROW EXECUTE FUNCTION commerce.reject_exchange_refund_reopen_review_mutation();
CREATE INDEX exchange_refund_review_requests_tenant_pending_idx ON commerce.order_exchange_settlement_refund_review_requests(tenant_id,refund_id,created_at DESC);
COMMIT;