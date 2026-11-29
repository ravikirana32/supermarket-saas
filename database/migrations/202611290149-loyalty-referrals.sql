BEGIN;
ALTER TABLE commerce.loyalty_programs
 ADD COLUMN referral_active BOOLEAN NOT NULL DEFAULT false,
 ADD COLUMN referral_bonus_points INTEGER NOT NULL DEFAULT 100
  CHECK(referral_bonus_points BETWEEN 1 AND 1000000);

CREATE TABLE commerce.loyalty_referral_codes(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 store_id UUID NOT NULL,
 referrer_customer_id UUID NOT NULL,
 code VARCHAR(24) NOT NULL,
 active BOOLEAN NOT NULL DEFAULT true,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(store_id,tenant_id) REFERENCES store.stores(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(referrer_customer_id,tenant_id) REFERENCES commerce.customers(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,store_id,code),
 UNIQUE(tenant_id,store_id,referrer_customer_id),
 UNIQUE(id,tenant_id)
);
CREATE TABLE commerce.loyalty_referrals(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 store_id UUID NOT NULL,
 referral_code_id UUID NOT NULL,
 referrer_customer_id UUID NOT NULL,
 referred_customer_id UUID NOT NULL,
 status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','rewarded','rejected')),
 qualifying_order_id UUID,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 qualified_at TIMESTAMPTZ,
 FOREIGN KEY(store_id,tenant_id) REFERENCES store.stores(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(referral_code_id,tenant_id) REFERENCES commerce.loyalty_referral_codes(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(referrer_customer_id,tenant_id) REFERENCES commerce.customers(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(referred_customer_id,tenant_id) REFERENCES commerce.customers(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(qualifying_order_id,tenant_id) REFERENCES commerce.orders(id,tenant_id) ON DELETE RESTRICT,
 CHECK(referrer_customer_id<>referred_customer_id),
 UNIQUE(tenant_id,store_id,referred_customer_id),
 UNIQUE(id,tenant_id)
);
CREATE INDEX loyalty_referrals_referrer_idx ON commerce.loyalty_referrals(tenant_id,store_id,referrer_customer_id,created_at DESC);
CREATE INDEX loyalty_referrals_pending_idx ON commerce.loyalty_referrals(tenant_id,store_id,referred_customer_id) WHERE status='pending';

ALTER TABLE commerce.loyalty_referral_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce.loyalty_referral_codes FORCE ROW LEVEL SECURITY;
CREATE POLICY loyalty_referral_codes_tenant_policy ON commerce.loyalty_referral_codes
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE commerce.loyalty_referrals ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce.loyalty_referrals FORCE ROW LEVEL SECURITY;
CREATE POLICY loyalty_referrals_tenant_policy ON commerce.loyalty_referrals
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
COMMIT;
