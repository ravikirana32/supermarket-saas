BEGIN;
ALTER TABLE commerce.loyalty_programs
 ADD COLUMN redemption_value_minor_per_point BIGINT NOT NULL DEFAULT 1 CHECK(redemption_value_minor_per_point>0),
 ADD COLUMN points_expire_days INTEGER DEFAULT 365 CHECK(points_expire_days IS NULL OR points_expire_days BETWEEN 1 AND 3650);

CREATE TABLE commerce.loyalty_point_lots(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 store_id UUID NOT NULL,
 account_id UUID NOT NULL,
 customer_id UUID NOT NULL,
 source_ledger_id UUID NOT NULL,
 original_points BIGINT NOT NULL CHECK(original_points>0),
 remaining_points BIGINT NOT NULL CHECK(remaining_points>=0 AND remaining_points<=original_points),
 expires_at TIMESTAMPTZ,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(store_id,tenant_id) REFERENCES store.stores(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(account_id,tenant_id) REFERENCES commerce.loyalty_accounts(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(customer_id,tenant_id) REFERENCES commerce.customers(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(source_ledger_id,tenant_id) REFERENCES commerce.loyalty_ledger(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,source_ledger_id),
 UNIQUE(id,tenant_id)
);
CREATE INDEX loyalty_point_lots_available_idx ON commerce.loyalty_point_lots(tenant_id,account_id,expires_at,created_at)
 WHERE remaining_points>0;

CREATE TABLE commerce.loyalty_redemptions(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 store_id UUID NOT NULL,
 account_id UUID NOT NULL,
 customer_id UUID NOT NULL,
 order_id UUID NOT NULL,
 points_redeemed BIGINT NOT NULL CHECK(points_redeemed>0),
 discount_minor BIGINT NOT NULL CHECK(discount_minor>0),
 status VARCHAR(16) NOT NULL DEFAULT 'applied' CHECK(status IN ('applied','reversed')),
 idempotency_key VARCHAR(180) NOT NULL,
 reversed_at TIMESTAMPTZ,
 reversal_reason VARCHAR(240),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(store_id,tenant_id) REFERENCES store.stores(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(account_id,tenant_id) REFERENCES commerce.loyalty_accounts(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(customer_id,tenant_id) REFERENCES commerce.customers(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(order_id,tenant_id) REFERENCES commerce.orders(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,store_id,idempotency_key),
 UNIQUE(tenant_id,order_id),
 UNIQUE(id,tenant_id)
);
CREATE TABLE commerce.loyalty_redemption_allocations(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 redemption_id UUID NOT NULL,
 point_lot_id UUID NOT NULL,
 points_allocated BIGINT NOT NULL CHECK(points_allocated>0),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(redemption_id,tenant_id) REFERENCES commerce.loyalty_redemptions(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(point_lot_id,tenant_id) REFERENCES commerce.loyalty_point_lots(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,redemption_id,point_lot_id)
);

INSERT INTO commerce.loyalty_point_lots(tenant_id,store_id,account_id,customer_id,source_ledger_id,original_points,remaining_points,expires_at,created_at)
SELECT l.tenant_id,l.store_id,l.account_id,l.customer_id,l.id,l.points_delta,l.points_delta,
 CASE WHEN p.points_expire_days IS NULL THEN NULL ELSE l.created_at+(p.points_expire_days*interval '1 day') END,l.created_at
FROM commerce.loyalty_ledger l
JOIN commerce.loyalty_programs p ON p.tenant_id=l.tenant_id AND p.store_id=l.store_id
WHERE l.points_delta>0 AND l.entry_type IN ('earn','referral','adjustment')
ON CONFLICT(tenant_id,source_ledger_id) DO NOTHING;

DO $
DECLARE adjustment RECORD;
DECLARE lot RECORD;
DECLARE remaining BIGINT;
DECLARE take_points BIGINT;
BEGIN
 FOR adjustment IN
  SELECT tenant_id,store_id,account_id,customer_id,id,created_at,(-points_delta)::bigint AS points
  FROM commerce.loyalty_ledger
  WHERE entry_type='adjustment' AND points_delta<0
  ORDER BY created_at,id
 LOOP
  remaining:=adjustment.points;
  FOR lot IN
   SELECT id,remaining_points FROM commerce.loyalty_point_lots
   WHERE tenant_id=adjustment.tenant_id AND account_id=adjustment.account_id
    AND created_at<=adjustment.created_at AND remaining_points>0
   ORDER BY created_at,id FOR UPDATE
  LOOP
   EXIT WHEN remaining<=0;
   take_points:=LEAST(lot.remaining_points,remaining);
   UPDATE commerce.loyalty_point_lots SET remaining_points=remaining_points-take_points
    WHERE tenant_id=adjustment.tenant_id AND id=lot.id;
   remaining:=remaining-take_points;
  END LOOP;
  IF remaining>0 THEN
   RAISE EXCEPTION 'LOYALTY_POINT_LOT_BACKFILL_UNDERFLOW for account % adjustment %',adjustment.account_id,adjustment.id;
  END IF;
 END LOOP;
END $;

ALTER TABLE commerce.loyalty_point_lots ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce.loyalty_point_lots FORCE ROW LEVEL SECURITY;
CREATE POLICY loyalty_point_lots_tenant_policy ON commerce.loyalty_point_lots
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE commerce.loyalty_redemptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce.loyalty_redemptions FORCE ROW LEVEL SECURITY;
CREATE POLICY loyalty_redemptions_tenant_policy ON commerce.loyalty_redemptions
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE commerce.loyalty_redemption_allocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce.loyalty_redemption_allocations FORCE ROW LEVEL SECURITY;
CREATE POLICY loyalty_redemption_allocations_tenant_policy ON commerce.loyalty_redemption_allocations
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
COMMIT;
