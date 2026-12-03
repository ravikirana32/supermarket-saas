BEGIN;
CREATE TABLE marketplace.parent_payment_transfer_reversals(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 parent_order_id UUID NOT NULL,
 user_id UUID NOT NULL,
 refund_id UUID NOT NULL REFERENCES marketplace.parent_payment_refunds(id) ON DELETE RESTRICT,
 transfer_row_id UUID NOT NULL REFERENCES marketplace.parent_payment_transfers(id) ON DELETE RESTRICT,
 idempotency_key VARCHAR(160) NOT NULL UNIQUE,
 provider_reversal_id VARCHAR(120) UNIQUE,
 amount_minor BIGINT NOT NULL CHECK(amount_minor>0),
 transfer_reversed_before_minor BIGINT NOT NULL DEFAULT 0 CHECK(transfer_reversed_before_minor>=0),
 status VARCHAR(24) NOT NULL CHECK(status IN ('creating','outcome_unknown','pending','confirmed','failed','attention_required')),
 provider_response JSONB NOT NULL DEFAULT '{}'::jsonb,
 failure_code VARCHAR(100),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(parent_order_id,user_id) REFERENCES marketplace.parent_orders(id,user_id) ON DELETE RESTRICT,
 UNIQUE(refund_id,transfer_row_id)
);
CREATE INDEX marketplace_transfer_reversal_parent_status_idx ON marketplace.parent_payment_transfer_reversals(parent_order_id,status);
ALTER TABLE marketplace.parent_payment_transfer_reversals ENABLE ROW LEVEL SECURITY;
ALTER TABLE marketplace.parent_payment_transfer_reversals FORCE ROW LEVEL SECURITY;
CREATE POLICY marketplace_transfer_reversal_user_isolation ON marketplace.parent_payment_transfer_reversals
 USING(user_id=NULLIF(current_setting('app.user_id',true),'')::uuid)
 WITH CHECK(user_id=NULLIF(current_setting('app.user_id',true),'')::uuid);
COMMIT;
