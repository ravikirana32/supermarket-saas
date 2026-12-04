BEGIN;
DO $$
BEGIN
 IF EXISTS(SELECT 1 FROM commerce.order_exchange_settlement_payment_attempts
  WHERE status='confirmed' AND provider_reference IS NOT NULL
  GROUP BY tenant_id,provider_reference HAVING count(*)>1) THEN
  RAISE EXCEPTION 'EXCHANGE_DUPLICATE_CONFIRMED_PROVIDER_PAYMENT_REFERENCES_REQUIRE_REVIEW';
 END IF;
 IF EXISTS(SELECT 1 FROM commerce.order_exchange_settlement_payment_attempts
  WHERE status='confirmed' GROUP BY tenant_id,settlement_id HAVING count(*)>1) THEN
  RAISE EXCEPTION 'EXCHANGE_MULTIPLE_CONFIRMED_ATTEMPTS_REQUIRE_REVIEW';
 END IF;
END $$;
CREATE UNIQUE INDEX order_exchange_payment_confirmed_provider_reference_uidx
 ON commerce.order_exchange_settlement_payment_attempts(tenant_id,provider_reference)
 WHERE status='confirmed' AND provider_reference IS NOT NULL;
CREATE UNIQUE INDEX order_exchange_payment_one_confirmed_attempt_uidx
 ON commerce.order_exchange_settlement_payment_attempts(tenant_id,settlement_id)
 WHERE status='confirmed';
COMMIT;