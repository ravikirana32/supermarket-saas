BEGIN;
DROP TABLE IF EXISTS commerce.loyalty_referral_reward_refund_reversals;
DROP TABLE IF EXISTS commerce.loyalty_referral_rewards;
ALTER TABLE commerce.loyalty_referrals DROP CONSTRAINT IF EXISTS loyalty_referrals_status_check;
ALTER TABLE commerce.loyalty_referrals DROP COLUMN IF EXISTS rejection_reason;
ALTER TABLE commerce.loyalty_referrals ADD CONSTRAINT loyalty_referrals_status_check CHECK(status IN ('pending','rewarded','rejected'));
ALTER TABLE commerce.loyalty_programs DROP COLUMN IF EXISTS referral_max_invites_per_customer,
 DROP COLUMN IF EXISTS referral_max_rewards_per_customer,DROP COLUMN IF EXISTS referral_minimum_order_minor;
COMMIT;