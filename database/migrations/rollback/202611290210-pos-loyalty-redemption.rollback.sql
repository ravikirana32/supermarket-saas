BEGIN;
DO $$
BEGIN
 IF EXISTS(SELECT 1 FROM commerce.loyalty_redemptions WHERE bill_id IS NOT NULL) THEN
  RAISE EXCEPTION 'Cannot roll back POS loyalty while bill-linked redemptions exist; reverse or migrate those records first';
 END IF;
END $$;
DROP INDEX IF EXISTS commerce.loyalty_redemptions_bill_unique;
ALTER TABLE commerce.loyalty_redemptions
 DROP CONSTRAINT IF EXISTS loyalty_redemptions_single_source_check,
 DROP CONSTRAINT IF EXISTS loyalty_redemptions_bill_fk,
 DROP COLUMN IF EXISTS bill_id,
 ALTER COLUMN order_id SET NOT NULL;
COMMIT;
