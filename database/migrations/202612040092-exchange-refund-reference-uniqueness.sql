BEGIN;
DO $$
BEGIN
 IF EXISTS(SELECT 1 FROM commerce.order_exchange_settlement_refunds
  WHERE provider_refund_reference IS NOT NULL
  GROUP BY tenant_id,provider_refund_reference HAVING count(*)>1) THEN
  RAISE EXCEPTION 'EXCHANGE_DUPLICATE_PROVIDER_REFUND_REFERENCES_REQUIRE_REVIEW';
 END IF;
END $$;
CREATE UNIQUE INDEX order_exchange_refund_provider_reference_uidx
 ON commerce.order_exchange_settlement_refunds(tenant_id,provider_refund_reference)
 WHERE provider_refund_reference IS NOT NULL;
COMMIT;