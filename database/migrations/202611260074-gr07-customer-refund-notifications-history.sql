BEGIN;

-- Customer refund history filters bills by tenant and customer reference, then
-- follows adjustment -> refund intent. Keep both lookups bounded as history grows.
CREATE INDEX IF NOT EXISTS billing_bills_customer_refund_history_idx
 ON billing.bills(tenant_id,customer_reference,created_at DESC)
 WHERE customer_reference IS NOT NULL;

CREATE INDEX IF NOT EXISTS billing_refund_intents_adjustment_history_idx
 ON billing.refund_intents(tenant_id,adjustment_id,created_at DESC);

COMMIT;
