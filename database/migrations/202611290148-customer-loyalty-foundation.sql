BEGIN;
CREATE TABLE commerce.loyalty_programs(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 store_id UUID NOT NULL,
 name VARCHAR(120) NOT NULL,
 points_per_unit INTEGER NOT NULL CHECK(points_per_unit BETWEEN 1 AND 100000),
 spend_unit_minor BIGINT NOT NULL CHECK(spend_unit_minor>0),
 minimum_redemption_points INTEGER NOT NULL DEFAULT 100 CHECK(minimum_redemption_points BETWEEN 1 AND 100000000),
 maximum_redemption_points INTEGER NOT NULL DEFAULT 100000 CHECK(maximum_redemption_points BETWEEN 1 AND 100000000),
 active BOOLEAN NOT NULL DEFAULT false,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(store_id,tenant_id) REFERENCES store.stores(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,store_id),
 UNIQUE(id,tenant_id)
);
CREATE TABLE commerce.loyalty_accounts(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 store_id UUID NOT NULL,
 customer_id UUID NOT NULL,
 points_balance BIGINT NOT NULL DEFAULT 0 CHECK(points_balance>=0),
 lifetime_earned BIGINT NOT NULL DEFAULT 0 CHECK(lifetime_earned>=0),
 lifetime_redeemed BIGINT NOT NULL DEFAULT 0 CHECK(lifetime_redeemed>=0),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(store_id,tenant_id) REFERENCES store.stores(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(customer_id,tenant_id) REFERENCES commerce.customers(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,store_id,customer_id),
 UNIQUE(id,tenant_id)
);
CREATE TABLE commerce.loyalty_ledger(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 store_id UUID NOT NULL,
 account_id UUID NOT NULL,
 customer_id UUID NOT NULL,
 entry_type VARCHAR(20) NOT NULL CHECK(entry_type IN ('earn','redeem','adjustment','expire','referral')),
 points_delta BIGINT NOT NULL CHECK(points_delta<>0),
 reference_type VARCHAR(40) NOT NULL,
 reference_id UUID,
 idempotency_key VARCHAR(180) NOT NULL,
 note VARCHAR(500),
 actor_user_id UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(store_id,tenant_id) REFERENCES store.stores(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(account_id,tenant_id) REFERENCES commerce.loyalty_accounts(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(customer_id,tenant_id) REFERENCES commerce.customers(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,store_id,idempotency_key),
 UNIQUE(id,tenant_id)
);
CREATE INDEX loyalty_accounts_customer_idx ON commerce.loyalty_accounts(tenant_id,customer_id,store_id);
CREATE INDEX loyalty_ledger_customer_idx ON commerce.loyalty_ledger(tenant_id,customer_id,store_id,created_at DESC,id DESC);
CREATE INDEX loyalty_ledger_reference_idx ON commerce.loyalty_ledger(tenant_id,reference_type,reference_id);

CREATE FUNCTION commerce.reject_loyalty_ledger_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 RAISE EXCEPTION 'LOYALTY_LEDGER_IS_APPEND_ONLY';
END;
$$;
CREATE TRIGGER loyalty_ledger_append_only
 BEFORE UPDATE OR DELETE ON commerce.loyalty_ledger
 FOR EACH ROW EXECUTE FUNCTION commerce.reject_loyalty_ledger_mutation();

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
ALTER TABLE commerce.loyalty_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce.loyalty_ledger FORCE ROW LEVEL SECURITY;
CREATE POLICY loyalty_ledger_tenant_policy ON commerce.loyalty_ledger
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
COMMIT;
