BEGIN;
ALTER TABLE commerce.orders
 ADD COLUMN loyalty_points_redeemed INTEGER NOT NULL DEFAULT 0 CHECK(loyalty_points_redeemed>=0),
 ADD COLUMN loyalty_discount_minor BIGINT NOT NULL DEFAULT 0 CHECK(loyalty_discount_minor>=0);

CREATE TABLE commerce.loyalty_programs(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 store_id UUID NOT NULL,
 enabled BOOLEAN NOT NULL DEFAULT false,
 earn_points_per_10000_minor INTEGER NOT NULL DEFAULT 1 CHECK(earn_points_per_10000_minor BETWEEN 0 AND 1000),
 point_value_minor INTEGER NOT NULL DEFAULT 1 CHECK(point_value_minor BETWEEN 1 AND 10000),
 min_redeem_points INTEGER NOT NULL DEFAULT 100 CHECK(min_redeem_points>=1),
 max_redemption_bps INTEGER NOT NULL DEFAULT 2000 CHECK(max_redemption_bps BETWEEN 1 AND 10000),
 expiry_days INTEGER NOT NULL DEFAULT 365 CHECK(expiry_days BETWEEN 1 AND 3650),
 updated_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(store_id,tenant_id) REFERENCES store.stores(id,tenant_id) ON DELETE CASCADE,
 UNIQUE(tenant_id,store_id),
 UNIQUE(id,tenant_id)
);

CREATE TABLE commerce.loyalty_accounts(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 store_id UUID NOT NULL,
 customer_id UUID NOT NULL,
 balance_points BIGINT NOT NULL DEFAULT 0 CHECK(balance_points>=0),
 lifetime_earned_points BIGINT NOT NULL DEFAULT 0 CHECK(lifetime_earned_points>=0),
 tier_code VARCHAR(16) NOT NULL DEFAULT 'bronze' CHECK(tier_code IN ('bronze','silver','gold','platinum')),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(store_id,tenant_id) REFERENCES store.stores(id,tenant_id) ON DELETE CASCADE,
 FOREIGN KEY(customer_id,tenant_id) REFERENCES commerce.customers(id,tenant_id) ON DELETE CASCADE,
 UNIQUE(tenant_id,store_id,customer_id),
 UNIQUE(id,tenant_id)
);

CREATE TABLE commerce.loyalty_transactions(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 account_id UUID NOT NULL,
 store_id UUID NOT NULL,
 customer_id UUID NOT NULL,
 order_id UUID,
 transaction_type VARCHAR(20) NOT NULL CHECK(transaction_type IN
  ('earn','redeem','expire','refund_restore','refund_reversal','adjustment')),
 points_delta BIGINT NOT NULL CHECK(points_delta<>0),
 amount_minor BIGINT NOT NULL DEFAULT 0 CHECK(amount_minor>=0),
 idempotency_key VARCHAR(180) NOT NULL,
 note VARCHAR(500),
 created_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(account_id,tenant_id) REFERENCES commerce.loyalty_accounts(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(store_id,tenant_id) REFERENCES store.stores(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(customer_id,tenant_id) REFERENCES commerce.customers(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(order_id,tenant_id) REFERENCES commerce.orders(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,idempotency_key),
 UNIQUE(id,tenant_id)
);

CREATE TABLE commerce.loyalty_point_lots(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 account_id UUID NOT NULL,
 source_transaction_id UUID NOT NULL,
 original_points BIGINT NOT NULL CHECK(original_points>0),
 remaining_points BIGINT NOT NULL CHECK(remaining_points>=0 AND remaining_points<=original_points),
 expires_at TIMESTAMPTZ NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(account_id,tenant_id) REFERENCES commerce.loyalty_accounts(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(source_transaction_id,tenant_id) REFERENCES commerce.loyalty_transactions(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,source_transaction_id)
);

CREATE FUNCTION commerce.reject_loyalty_transaction_mutation() RETURNS trigger
 LANGUAGE plpgsql AS $
 BEGIN
  RAISE EXCEPTION 'LOYALTY_LEDGER_IS_IMMUTABLE' USING ERRCODE='55000';
 END;
 $;
CREATE TRIGGER loyalty_transactions_immutable
 BEFORE UPDATE OR DELETE ON commerce.loyalty_transactions
 FOR EACH ROW EXECUTE FUNCTION commerce.reject_loyalty_transaction_mutation();

CREATE INDEX loyalty_accounts_customer_idx ON commerce.loyalty_accounts(tenant_id,customer_id,store_id);
CREATE INDEX loyalty_transactions_account_idx ON commerce.loyalty_transactions(tenant_id,account_id,created_at DESC);
CREATE INDEX loyalty_point_lots_expiry_idx ON commerce.loyalty_point_lots(expires_at,tenant_id,account_id)
 WHERE remaining_points>0;

ALTER TABLE commerce.loyalty_programs ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce.loyalty_programs FORCE ROW LEVEL SECURITY;
CREATE POLICY loyalty_programs_tenant_policy ON commerce.loyalty_programs
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE commerce.loyalty_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce.loyalty_accounts FORCE ROW LEVEL SECURITY;
CREATE POLICY loyalty_accounts_tenant_policy ON commerce.loyalty_accounts
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE commerce.loyalty_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce.loyalty_transactions FORCE ROW LEVEL SECURITY;
CREATE POLICY loyalty_transactions_tenant_policy ON commerce.loyalty_transactions
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE commerce.loyalty_point_lots ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce.loyalty_point_lots FORCE ROW LEVEL SECURITY;
CREATE POLICY loyalty_point_lots_tenant_policy ON commerce.loyalty_point_lots
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
COMMIT;
