BEGIN;
DO $$
BEGIN
 IF EXISTS(SELECT 1 FROM commerce.loyalty_campaign_awards) THEN
  RAISE EXCEPTION 'Cannot roll back loyalty campaigns while campaign awards exist';
 END IF;
END $$;
DROP TABLE IF EXISTS commerce.loyalty_campaign_awards;
DROP TABLE IF EXISTS commerce.loyalty_campaigns;
COMMIT;
