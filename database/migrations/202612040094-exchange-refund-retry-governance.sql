BEGIN;
ALTER TABLE commerce.order_exchange_settlement_refunds
 ADD COLUMN next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 ADD COLUMN last_attempt_at TIMESTAMPTZ,
 ADD COLUMN retry_policy_version VARCHAR(24) NOT NULL DEFAULT 'exp-backoff-v1';
CREATE INDEX order_exchange_refund_retry_due_idx
 ON commerce.order_exchange_settlement_refunds(tenant_id,next_attempt_at,updated_at,id)
 WHERE status IN ('pending_dispatch','submitted','outcome_unknown');
COMMIT;