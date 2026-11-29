BEGIN;
DROP TABLE IF EXISTS commerce.loyalty_referrals;
DROP TABLE IF EXISTS commerce.loyalty_referral_codes;
ALTER TABLE commerce.loyalty_programs
 DROP COLUMN IF EXISTS referral_bonus_points,
 DROP COLUMN IF EXISTS referral_active;
COMMIT;
