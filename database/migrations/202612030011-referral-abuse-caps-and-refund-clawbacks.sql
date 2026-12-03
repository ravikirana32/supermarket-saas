BEGIN;
ALTER TABLE commerce.loyalty_programs
 ADD COLUMN referral_max_invites_per_customer INTEGER NOT NULL DEFAULT 25 CHECK(referral_max_invites_per_customer BETWEEN 1 AND 1000),
 ADD COLUMN referral_max_rewards_per_customer INTEGER NOT NULL DEFAULT 10 CHECK(referral_max_rewards_per_customer BETWEEN 1 AND 1000),
 ADD COLUMN referral_minimum_order_minor BIGINT NOT NULL DEFAULT 0 CHECK(referral_minimum_order_minor>=0);
ALTER TABLE commerce.loyalty_referrals
 DROP CONSTRAINT IF EXISTS loyalty_referrals_status_check,
 ADD CONSTRAINT loyalty_referrals_status_check CHECK(status IN ('pending','rewarded','rejected','partially_reversed','reversed')),
 ADD COLUMN rejection_reason VARCHAR(80);
CREATE TABLE commerce.loyalty_referral_rewards(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,store_id UUID NOT NULL,
 referral_id UUID NOT NULL,recipient_customer_id UUID NOT NULL,ledger_id UUID NOT NULL,point_lot_id UUID NOT NULL,
 points_awarded BIGINT NOT NULL CHECK(points_awarded>0),
 points_reversed BIGINT NOT NULL DEFAULT 0 CHECK(points_reversed>=0 AND points_reversed<=points_awarded),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(store_id,tenant_id) REFERENCES store.stores(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(referral_id,tenant_id) REFERENCES commerce.loyalty_referrals(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(recipient_customer_id,tenant_id) REFERENCES commerce.customers(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(ledger_id,tenant_id) REFERENCES commerce.loyalty_ledger(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(point_lot_id,tenant_id) REFERENCES commerce.loyalty_point_lots(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,referral_id,recipient_customer_id),UNIQUE(id,tenant_id)
);
CREATE INDEX loyalty_referral_rewards_store_idx ON commerce.loyalty_referral_rewards(tenant_id,store_id,created_at DESC);
CREATE TABLE commerce.loyalty_referral_reward_refund_reversals(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,referral_reward_id UUID NOT NULL,
 refund_id UUID NOT NULL,points_reversed BIGINT NOT NULL CHECK(points_reversed>0),
 points_recovered BIGINT NOT NULL CHECK(points_recovered>=0),points_debt_created BIGINT NOT NULL CHECK(points_debt_created>=0),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(referral_reward_id,tenant_id) REFERENCES commerce.loyalty_referral_rewards(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(refund_id,tenant_id) REFERENCES commerce.order_refunds(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,referral_reward_id,refund_id)
);
CREATE INDEX loyalty_referral_reward_refund_idx ON commerce.loyalty_referral_reward_refund_reversals(tenant_id,refund_id);
ALTER TABLE commerce.loyalty_referral_rewards ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce.loyalty_referral_rewards FORCE ROW LEVEL SECURITY;
CREATE POLICY loyalty_referral_rewards_tenant_policy ON commerce.loyalty_referral_rewards
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE commerce.loyalty_referral_reward_refund_reversals ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce.loyalty_referral_reward_refund_reversals FORCE ROW LEVEL SECURITY;
CREATE POLICY loyalty_referral_reward_refund_reversals_tenant_policy ON commerce.loyalty_referral_reward_refund_reversals
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
COMMIT;