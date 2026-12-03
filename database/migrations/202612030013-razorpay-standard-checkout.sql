BEGIN;
CREATE INDEX order_payment_events_provider_reference_idx
 ON commerce.order_payment_events(tenant_id,payment_id,provider_code,provider_reference,event_type)
 WHERE provider_reference IS NOT NULL;
COMMIT;