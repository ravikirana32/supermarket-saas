BEGIN;
ALTER TABLE commerce.loyalty_accounts ADD COLUMN campaign_clawback_debt_points BIGINT NOT NULL DEFAULT 0 CHECK(campaign_clawback_debt_points>=0);
ALTER TABLE commerce.loyalty_campaign_awards ADD COLUMN points_reversed BIGINT NOT NULL DEFAULT 0 CHECK(points_reversed>=0 AND points_reversed<=points_awarded);
CREATE TABLE commerce.loyalty_campaign_award_refund_reversals(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,store_id UUID NOT NULL,campaign_award_id UUID NOT NULL,
 refund_source_type VARCHAR(32) NOT NULL CHECK(refund_source_type IN ('commerce_order_refund','pos_refund_intent')),
 refund_source_id UUID NOT NULL,source_total_minor BIGINT NOT NULL CHECK(source_total_minor>0),
 cumulative_refund_minor BIGINT NOT NULL CHECK(cumulative_refund_minor>0 AND cumulative_refund_minor<=source_total_minor),
 points_reversed BIGINT NOT NULL CHECK(points_reversed>=0),
 points_recovered BIGINT NOT NULL CHECK(points_recovered>=0 AND points_recovered<=points_reversed),
 points_offset_applied BIGINT NOT NULL CHECK(points_offset_applied>=0),
 points_recovered_from_lot BIGINT NOT NULL CHECK(points_recovered_from_lot>=0),
 points_debt_created BIGINT NOT NULL CHECK(points_debt_created>=0),
 points_expired_waived BIGINT NOT NULL CHECK(points_expired_waived>=0 AND points_expired_waived<=points_reversed),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(campaign_award_id,tenant_id) REFERENCES commerce.loyalty_campaign_awards(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(store_id,tenant_id) REFERENCES store.stores(id,tenant_id) ON DELETE RESTRICT,
 CHECK(points_recovered=points_offset_applied+points_recovered_from_lot),
 CHECK(points_reversed=points_offset_applied+points_recovered_from_lot+points_debt_created+points_expired_waived),
 UNIQUE(tenant_id,refund_source_type,refund_source_id,campaign_award_id),UNIQUE(id,tenant_id)
);
CREATE INDEX loyalty_campaign_award_refund_reversals_award_idx ON commerce.loyalty_campaign_award_refund_reversals(tenant_id,campaign_award_id,created_at DESC);
ALTER TABLE commerce.loyalty_campaign_award_refund_reversals ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce.loyalty_campaign_award_refund_reversals FORCE ROW LEVEL SECURITY;
CREATE POLICY loyalty_campaign_award_refund_reversals_tenant_policy ON commerce.loyalty_campaign_award_refund_reversals
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
COMMIT;
