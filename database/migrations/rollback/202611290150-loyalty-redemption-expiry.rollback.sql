BEGIN;
DROP TABLE IF EXISTS commerce.loyalty_redemption_allocations;
DROP TABLE IF EXISTS commerce.loyalty_redemptions;
DROP TABLE IF EXISTS commerce.loyalty_point_lots;
ALTER TABLE commerce.loyalty_programs
 DROP COLUMN IF EXISTS points_expire_days,
 DROP COLUMN IF EXISTS redemption_value_minor_per_point;
COMMIT;
