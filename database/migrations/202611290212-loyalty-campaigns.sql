BEGIN;
CREATE TABLE commerce.loyalty_campaigns(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL, store_id UUID NOT NULL,
 name VARCHAR(120) NOT NULL, description VARCHAR(500),
 status VARCHAR(16) NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','active','paused','ended')),
 audience_segment VARCHAR(24) NOT NULL DEFAULT 'all' CHECK(audience_segment IN ('all','new_customer','repeat_customer','dormant_customer','high_value_customer')),
 starts_at TIMESTAMPTZ NOT NULL, ends_at TIMESTAMPTZ NOT NULL,
 minimum_order_minor BIGINT NOT NULL DEFAULT 0 CHECK(minimum_order_minor>=0),
 minimum_lifetime_spend_minor BIGINT NOT NULL DEFAULT 0 CHECK(minimum_lifetime_spend_minor>=0),
 inactivity_days INTEGER NOT NULL DEFAULT 90 CHECK(inactivity_days BETWEEN 1 AND 3650),
 points_multiplier_bps INTEGER NOT NULL DEFAULT 10000 CHECK(points_multiplier_bps BETWEEN 10000 AND 1000000),
 bonus_points BIGINT NOT NULL DEFAULT 0 CHECK(bonus_points BETWEEN 0 AND 1000000000),
 priority INTEGER NOT NULL DEFAULT 100 CHECK(priority BETWEEN 1 AND 10000),
 max_total_awards BIGINT CHECK(max_total_awards IS NULL OR max_total_awards>0),
 max_awards_per_customer INTEGER NOT NULL DEFAULT 1 CHECK(max_awards_per_customer BETWEEN 1 AND 100000),
 created_by UUID, created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(store_id,tenant_id) REFERENCES store.stores(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(id,tenant_id), CHECK(ends_at>starts_at)
);
CREATE INDEX loyalty_campaigns_active_idx ON commerce.loyalty_campaigns(tenant_id,store_id,priority,starts_at,ends_at) WHERE status='active';
CREATE TABLE commerce.loyalty_campaign_awards(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id UUID NOT NULL, store_id UUID NOT NULL,
 campaign_id UUID NOT NULL, customer_id UUID NOT NULL, ledger_id UUID NOT NULL,
 source_type VARCHAR(24) NOT NULL CHECK(source_type IN ('commerce_order','pos_bill')),
 source_id UUID NOT NULL, points_awarded BIGINT NOT NULL CHECK(points_awarded>0),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(campaign_id,tenant_id) REFERENCES commerce.loyalty_campaigns(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(store_id,tenant_id) REFERENCES store.stores(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(customer_id,tenant_id) REFERENCES commerce.customers(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(ledger_id,tenant_id) REFERENCES commerce.loyalty_ledger(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,campaign_id,source_type,source_id), UNIQUE(id,tenant_id)
);
CREATE INDEX loyalty_campaign_awards_customer_idx ON commerce.loyalty_campaign_awards(tenant_id,store_id,customer_id,created_at DESC);
ALTER TABLE commerce.loyalty_campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce.loyalty_campaigns FORCE ROW LEVEL SECURITY;
CREATE POLICY loyalty_campaigns_tenant_policy ON commerce.loyalty_campaigns USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE commerce.loyalty_campaign_awards ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce.loyalty_campaign_awards FORCE ROW LEVEL SECURITY;
CREATE POLICY loyalty_campaign_awards_tenant_policy ON commerce.loyalty_campaign_awards USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
COMMIT;