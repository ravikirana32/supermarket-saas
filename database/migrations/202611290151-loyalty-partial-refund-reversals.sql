BEGIN;
ALTER TABLE commerce.loyalty_redemptions DROP CONSTRAINT IF EXISTS loyalty_redemptions_status_check;
ALTER TABLE commerce.loyalty_redemptions ALTER COLUMN status TYPE VARCHAR(24),
 ADD COLUMN points_reversed BIGINT NOT NULL DEFAULT 0 CHECK(points_reversed>=0 AND points_reversed<=points_redeemed),
 ADD COLUMN discount_minor_reversed BIGINT NOT NULL DEFAULT 0 CHECK(discount_minor_reversed>=0 AND discount_minor_reversed<=discount_minor),
 ADD CONSTRAINT loyalty_redemptions_status_check CHECK(status IN ('applied','partially_reversed','reversed'));
UPDATE commerce.loyalty_redemptions SET points_reversed=points_redeemed,discount_minor_reversed=discount_minor WHERE status='reversed';
CREATE TABLE commerce.loyalty_redemption_refund_reversals(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,redemption_id UUID NOT NULL,refund_id UUID NOT NULL,
 refund_amount_minor BIGINT NOT NULL CHECK(refund_amount_minor>0),cumulative_refund_minor BIGINT NOT NULL CHECK(cumulative_refund_minor>0),
 points_reversed BIGINT NOT NULL CHECK(points_reversed>=0),discount_minor_reversed BIGINT NOT NULL CHECK(discount_minor_reversed>=0),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(redemption_id,tenant_id) REFERENCES commerce.loyalty_redemptions(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(refund_id,tenant_id) REFERENCES commerce.order_refunds(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,refund_id),UNIQUE(id,tenant_id));
CREATE INDEX loyalty_redemption_refund_reversals_redemption_idx ON commerce.loyalty_redemption_refund_reversals(tenant_id,redemption_id,created_at);
ALTER TABLE commerce.loyalty_redemption_refund_reversals ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce.loyalty_redemption_refund_reversals FORCE ROW LEVEL SECURITY;
CREATE POLICY loyalty_redemption_refund_reversals_tenant_policy ON commerce.loyalty_redemption_refund_reversals
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
COMMIT;