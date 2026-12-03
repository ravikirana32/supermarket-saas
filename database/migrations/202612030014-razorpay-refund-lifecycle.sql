BEGIN;
CREATE INDEX order_refunds_provider_reference_idx
 ON commerce.order_refunds(tenant_id,provider_code,provider_refund_reference)
 WHERE provider_refund_reference IS NOT NULL;
COMMIT;