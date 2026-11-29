BEGIN;
DO $$
BEGIN
 IF EXISTS(SELECT 1 FROM commerce.loyalty_bill_redemption_refund_reversals) THEN
  RAISE EXCEPTION 'Cannot roll back POS loyalty refund reversals while records exist';
 END IF;
END $$;
DROP TABLE IF EXISTS commerce.loyalty_bill_redemption_refund_reversals;
COMMIT;
