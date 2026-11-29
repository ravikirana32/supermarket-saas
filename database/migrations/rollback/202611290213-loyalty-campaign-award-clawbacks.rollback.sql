BEGIN;
DROP TABLE IF EXISTS commerce.loyalty_campaign_award_refund_reversals;
ALTER TABLE commerce.loyalty_campaign_awards DROP COLUMN IF EXISTS points_reversed;
ALTER TABLE commerce.loyalty_accounts DROP COLUMN IF EXISTS campaign_clawback_debt_points;
COMMIT;
