BEGIN;

-- Normalize ISO-style state abbreviations to GST state codes for India. Existing
-- store/customer forms may carry KA/TN/etc.; GST rates and outward reports use numeric codes.
CREATE OR REPLACE FUNCTION pricing.normalize_gst_state_code(input_code TEXT) RETURNS CHAR(2)
LANGUAGE plpgsql IMMUTABLE STRICT AS $$
DECLARE code TEXT:=upper(trim(input_code)); normalized TEXT;
BEGIN
 IF code ~ '^[0-9]{2}$' THEN RETURN code::char(2); END IF;
 normalized:=CASE code
  WHEN 'JK' THEN '01' WHEN 'HP' THEN '02' WHEN 'PB' THEN '03' WHEN 'CH' THEN '04'
  WHEN 'UK' THEN '05' WHEN 'UT' THEN '05' WHEN 'UA' THEN '05' WHEN 'HR' THEN '06' WHEN 'DL' THEN '07' WHEN 'RJ' THEN '08'
  WHEN 'UP' THEN '09' WHEN 'BR' THEN '10' WHEN 'SK' THEN '11' WHEN 'AR' THEN '12'
  WHEN 'NL' THEN '13' WHEN 'MN' THEN '14' WHEN 'MZ' THEN '15' WHEN 'TR' THEN '16'
  WHEN 'ML' THEN '17' WHEN 'AS' THEN '18' WHEN 'WB' THEN '19' WHEN 'JH' THEN '20'
  WHEN 'OD' THEN '21' WHEN 'OR' THEN '21' WHEN 'CG' THEN '22' WHEN 'MP' THEN '23' WHEN 'GJ' THEN '24'
  WHEN 'DD' THEN '25' WHEN 'DN' THEN '26' WHEN 'DH' THEN '26' WHEN 'MH' THEN '27' WHEN 'KA' THEN '29'
  WHEN 'GA' THEN '30' WHEN 'LD' THEN '31' WHEN 'KL' THEN '32' WHEN 'TN' THEN '33'
  WHEN 'PY' THEN '34' WHEN 'AN' THEN '35' WHEN 'TS' THEN '36' WHEN 'TG' THEN '36' WHEN 'AP' THEN '37'
  WHEN 'LA' THEN '38' ELSE NULL END;
 IF normalized IS NULL THEN RAISE EXCEPTION 'unsupported_gst_state_code' USING ERRCODE='22023',DETAIL=code; END IF;
 RETURN normalized::char(2);
END $$;

CREATE OR REPLACE FUNCTION pricing.validate_tax_rate_version() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE conflicting_id UUID; treatment VARCHAR(16); normalized_state CHAR(2);
BEGIN
  normalized_state:=pricing.normalize_gst_state_code(NEW.state_code);
  SELECT tax_treatment INTO treatment FROM pricing.tax_codes WHERE id=NEW.tax_code_id AND tenant_id=NEW.tenant_id;
  PERFORM pg_advisory_xact_lock(hashtextextended(NEW.tenant_id::text || ':' || NEW.tax_code_id::text || ':' || normalized_state, 0));
  IF NEW.cgst_bps > 0 OR NEW.sgst_bps > 0 THEN
    IF NEW.cgst_bps <> NEW.sgst_bps OR NEW.igst_bps <> 0 THEN RAISE EXCEPTION 'invalid_intrastate_tax_components' USING ERRCODE='23514'; END IF;
  ELSIF NEW.igst_bps = 0 AND NEW.cess_bps = 0 AND treatment='taxable' THEN
    RAISE EXCEPTION 'tax_rate_components_required' USING ERRCODE='23514';
  END IF;
  SELECT r.id INTO conflicting_id FROM pricing.tax_rates r
   WHERE r.tenant_id=NEW.tenant_id AND r.tax_code_id=NEW.tax_code_id
     AND pricing.normalize_gst_state_code(r.state_code)=normalized_state AND r.is_active=true
     AND r.id IS DISTINCT FROM NEW.id
     AND daterange(r.effective_from,COALESCE(r.effective_to+1,'infinity'::date),'[)')
         && daterange(NEW.effective_from,COALESCE(NEW.effective_to+1,'infinity'::date),'[)')
   LIMIT 1;
  IF conflicting_id IS NOT NULL AND NEW.is_active THEN RAISE EXCEPTION 'tax_rate_effective_period_overlap' USING ERRCODE='23P01',DETAIL=conflicting_id::text; END IF;
  RETURN NEW;
END $$;

-- Price-list scope conflicts: global and store-specific lists may coexist; within
-- the same store scope, overlapping channel windows are prohibited.
ALTER TABLE pricing.price_lists
  ADD COLUMN IF NOT EXISTS priority INTEGER NOT NULL DEFAULT 100,
  ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES identity.users(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS price_lists_scope_effective_idx
  ON pricing.price_lists(tenant_id,store_id,channel,status,valid_from,valid_to);
CREATE OR REPLACE FUNCTION pricing.validate_price_list_scope() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE conflict_id UUID;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended(NEW.tenant_id::text || ':price-list:' || COALESCE(NEW.store_id::text,'global'),0));
  IF NEW.status='active' THEN
    SELECT p.id INTO conflict_id FROM pricing.price_lists p
     WHERE p.tenant_id=NEW.tenant_id AND p.id IS DISTINCT FROM NEW.id
       AND p.status='active' AND p.archived_at IS NULL
       AND p.store_id IS NOT DISTINCT FROM NEW.store_id
       AND (p.channel='all' OR NEW.channel='all' OR p.channel=NEW.channel)
       AND daterange(p.valid_from,COALESCE(p.valid_to+1,'infinity'::date),'[)')
           && daterange(NEW.valid_from,COALESCE(NEW.valid_to+1,'infinity'::date),'[)')
     LIMIT 1;
    IF conflict_id IS NOT NULL THEN
      RAISE EXCEPTION 'price_list_effective_scope_overlap' USING ERRCODE='23P01',DETAIL=conflict_id::text;
    END IF;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS price_list_scope_validate ON pricing.price_lists;
CREATE TRIGGER price_list_scope_validate BEFORE INSERT OR UPDATE ON pricing.price_lists
FOR EACH ROW EXECUTE FUNCTION pricing.validate_price_list_scope();

ALTER TABLE pricing.promotions
  ADD COLUMN IF NOT EXISTS coupon_code VARCHAR(60),
  ADD COLUMN IF NOT EXISTS priority INTEGER NOT NULL DEFAULT 100,
  ADD COLUMN IF NOT EXISTS stacking_mode VARCHAR(16) NOT NULL DEFAULT 'exclusive'
    CHECK (stacking_mode IN ('exclusive','stackable')),
  ADD COLUMN IF NOT EXISTS max_per_customer INTEGER CHECK (max_per_customer IS NULL OR max_per_customer>0),
  ADD COLUMN IF NOT EXISTS requires_approval BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS approved_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ;
CREATE UNIQUE INDEX IF NOT EXISTS promotions_coupon_code_uq
  ON pricing.promotions(tenant_id,upper(coupon_code)) WHERE coupon_code IS NOT NULL;
CREATE INDEX IF NOT EXISTS promotions_active_lookup_idx
  ON pricing.promotions(tenant_id,status,channel,valid_from,valid_to,priority);
CREATE OR REPLACE FUNCTION pricing.validate_promotion_codes() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE conflict_id UUID;
BEGIN
 SELECT p.id INTO conflict_id FROM pricing.promotions p
 WHERE p.tenant_id=NEW.tenant_id AND p.id IS DISTINCT FROM NEW.id
   AND (upper(p.code) IN (upper(NEW.code),upper(COALESCE(NEW.coupon_code,'')))
     OR (p.coupon_code IS NOT NULL AND upper(p.coupon_code) IN (upper(NEW.code),upper(COALESCE(NEW.coupon_code,'')))))
 LIMIT 1;
 IF conflict_id IS NOT NULL THEN RAISE EXCEPTION 'promotion_code_or_coupon_collision' USING ERRCODE='23505',DETAIL=conflict_id::text; END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS promotion_codes_validate ON pricing.promotions;
CREATE TRIGGER promotion_codes_validate BEFORE INSERT OR UPDATE OF code,coupon_code ON pricing.promotions
FOR EACH ROW EXECUTE FUNCTION pricing.validate_promotion_codes();

ALTER TABLE billing.promotion_redemptions DROP CONSTRAINT IF EXISTS promotion_redemptions_tenant_id_bill_id_key;

CREATE TABLE IF NOT EXISTS pricing.promotion_customer_redemptions (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id UUID NOT NULL,
 promotion_id UUID NOT NULL, customer_id UUID NOT NULL, bill_id UUID,
 order_id UUID, discount_minor BIGINT NOT NULL CHECK(discount_minor>=0),
 redeemed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(promotion_id,tenant_id) REFERENCES pricing.promotions(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(customer_id,tenant_id) REFERENCES commerce.customers(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(order_id,tenant_id) REFERENCES commerce.orders(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(bill_id,tenant_id) REFERENCES billing.bills(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,promotion_id,order_id),
 CHECK ((bill_id IS NOT NULL AND order_id IS NULL) OR (bill_id IS NULL AND order_id IS NOT NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS promotion_customer_bill_redemption_uq ON pricing.promotion_customer_redemptions(tenant_id,promotion_id,bill_id) WHERE bill_id IS NOT NULL;
ALTER TABLE pricing.promotion_customer_redemptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE pricing.promotion_customer_redemptions FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS promotion_customer_redemptions_tenant_isolation ON pricing.promotion_customer_redemptions;
CREATE POLICY promotion_customer_redemptions_tenant_isolation ON pricing.promotion_customer_redemptions
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);

-- Persist the tax classification and place-of-supply context on commerce documents.
ALTER TABLE commerce.orders
  ADD COLUMN IF NOT EXISTS promotion_id UUID,
  ADD COLUMN IF NOT EXISTS promotion_code VARCHAR(60),
  ADD COLUMN IF NOT EXISTS supplier_state_code CHAR(2),
  ADD COLUMN IF NOT EXISTS place_of_supply_state_code CHAR(2),
  ADD COLUMN IF NOT EXISTS tax_snapshot_version SMALLINT NOT NULL DEFAULT 1;
ALTER TABLE commerce.orders
  ADD CONSTRAINT commerce_orders_promotion_fk FOREIGN KEY(promotion_id,tenant_id)
  REFERENCES pricing.promotions(id,tenant_id) ON DELETE RESTRICT;
ALTER TABLE commerce.order_lines
  ADD COLUMN IF NOT EXISTS discount_minor BIGINT NOT NULL DEFAULT 0 CHECK(discount_minor>=0),
  ADD COLUMN IF NOT EXISTS tax_code_snapshot VARCHAR(32),
  ADD COLUMN IF NOT EXISTS hsn_sac_snapshot VARCHAR(16),
  ADD COLUMN IF NOT EXISTS tax_treatment_snapshot VARCHAR(16),
  ADD COLUMN IF NOT EXISTS reverse_charge_snapshot BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS tax_snapshot_version SMALLINT NOT NULL DEFAULT 1;

CREATE OR REPLACE FUNCTION commerce.snapshot_order_tax_classification() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE classification RECORD;
BEGIN
 SELECT p.tax_code,tc.hsn_sac_code,tc.tax_treatment,tc.reverse_charge INTO classification
 FROM catalogue.product_variants v JOIN catalogue.products p ON p.id=v.product_id AND p.tenant_id=v.tenant_id
 LEFT JOIN pricing.tax_codes tc ON tc.tenant_id=p.tenant_id AND tc.code=p.tax_code
 WHERE v.id=NEW.variant_id AND v.tenant_id=NEW.tenant_id;
 NEW.tax_code_snapshot:=classification.tax_code;
 NEW.hsn_sac_snapshot:=classification.hsn_sac_code;
 NEW.tax_treatment_snapshot:=COALESCE(classification.tax_treatment,'unclassified');
 NEW.reverse_charge_snapshot:=COALESCE(classification.reverse_charge,false);
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS order_line_tax_classification_snapshot ON commerce.order_lines;
CREATE TRIGGER order_line_tax_classification_snapshot BEFORE INSERT ON commerce.order_lines
FOR EACH ROW EXECUTE FUNCTION commerce.snapshot_order_tax_classification();

CREATE OR REPLACE FUNCTION commerce.snapshot_order_supply_states() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE origin_state CHAR(2);
BEGIN
 SELECT pricing.normalize_gst_state_code(a.state_code) INTO origin_state FROM store.store_addresses a
  WHERE a.tenant_id=NEW.tenant_id AND a.store_id=NEW.store_id AND a.address_type='registered'
  ORDER BY a.created_at LIMIT 1;
 NEW.supplier_state_code:=origin_state;
 IF NEW.fulfilment_method='delivery' AND NEW.address_snapshot IS NOT NULL THEN
   NEW.place_of_supply_state_code:=pricing.normalize_gst_state_code(NULLIF(NEW.address_snapshot->>'stateCode',''));
 ELSE NEW.place_of_supply_state_code:=origin_state; END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS order_supply_state_snapshot ON commerce.orders;
CREATE TRIGGER order_supply_state_snapshot BEFORE INSERT ON commerce.orders
FOR EACH ROW EXECUTE FUNCTION commerce.snapshot_order_supply_states();

ALTER TABLE billing.bills
  ADD COLUMN IF NOT EXISTS supplier_state_code CHAR(2),
  ADD COLUMN IF NOT EXISTS place_of_supply_state_code CHAR(2),
  ADD COLUMN IF NOT EXISTS tax_snapshot_version SMALLINT NOT NULL DEFAULT 1;
ALTER TABLE billing.bill_lines
  ADD COLUMN IF NOT EXISTS tax_code_snapshot VARCHAR(32),
  ADD COLUMN IF NOT EXISTS hsn_sac_snapshot VARCHAR(16),
  ADD COLUMN IF NOT EXISTS tax_treatment_snapshot VARCHAR(16),
  ADD COLUMN IF NOT EXISTS reverse_charge_snapshot BOOLEAN NOT NULL DEFAULT false;
CREATE OR REPLACE FUNCTION billing.snapshot_bill_tax_classification() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE classification RECORD;
BEGIN
 SELECT p.tax_code,tc.hsn_sac_code,tc.tax_treatment,tc.reverse_charge INTO classification
 FROM catalogue.product_variants v JOIN catalogue.products p ON p.id=v.product_id AND p.tenant_id=v.tenant_id
 LEFT JOIN pricing.tax_codes tc ON tc.tenant_id=p.tenant_id AND tc.code=p.tax_code
 WHERE v.id=NEW.variant_id AND v.tenant_id=NEW.tenant_id;
 NEW.tax_code_snapshot:=classification.tax_code;
 NEW.hsn_sac_snapshot:=classification.hsn_sac_code;
 NEW.tax_treatment_snapshot:=COALESCE(classification.tax_treatment,'unclassified');
 NEW.reverse_charge_snapshot:=COALESCE(classification.reverse_charge,false);
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS bill_line_tax_classification_snapshot ON billing.bill_lines;
CREATE TRIGGER bill_line_tax_classification_snapshot BEFORE INSERT ON billing.bill_lines
FOR EACH ROW EXECUTE FUNCTION billing.snapshot_bill_tax_classification();
CREATE OR REPLACE FUNCTION billing.snapshot_bill_supply_states() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE origin_state CHAR(2);
BEGIN
 SELECT pricing.normalize_gst_state_code(a.state_code) INTO origin_state FROM store.store_addresses a
  WHERE a.tenant_id=NEW.tenant_id AND a.store_id=NEW.store_id AND a.address_type='registered'
  ORDER BY a.created_at LIMIT 1;
 NEW.supplier_state_code:=origin_state;
 NEW.place_of_supply_state_code:=origin_state;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS bill_supply_state_snapshot ON billing.bills;
CREATE TRIGGER bill_supply_state_snapshot BEFORE INSERT ON billing.bills
FOR EACH ROW EXECUTE FUNCTION billing.snapshot_bill_supply_states();

CREATE OR REPLACE FUNCTION pricing.capture_price_history_actor() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP='INSERT' OR (OLD.mrp_minor,OLD.selling_price_minor,OLD.purchase_cost_minor,OLD.is_tax_inclusive)
    IS DISTINCT FROM (NEW.mrp_minor,NEW.selling_price_minor,NEW.purchase_cost_minor,NEW.is_tax_inclusive) THEN
    INSERT INTO pricing.price_history(tenant_id,price_list_id,variant_id,mrp_minor,selling_price_minor,purchase_cost_minor,is_tax_inclusive,changed_by)
    VALUES(NEW.tenant_id,NEW.price_list_id,NEW.variant_id,NEW.mrp_minor,NEW.selling_price_minor,NEW.purchase_cost_minor,NEW.is_tax_inclusive,
      NULLIF(current_setting('app.actor_user_id',true),'')::uuid);
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS price_history_capture ON pricing.price_list_items;
CREATE TRIGGER price_history_capture AFTER INSERT OR UPDATE ON pricing.price_list_items
FOR EACH ROW EXECUTE FUNCTION pricing.capture_price_history_actor();

CREATE OR REPLACE VIEW billing.gst_outward_supply_summary WITH (security_invoker=true) AS
SELECT b.tenant_id,b.store_id,b.channel,b.currency_code,
       date_trunc('month',b.posted_at AT TIME ZONE s.timezone)::date AS period_month,
       b.supplier_state_code,b.place_of_supply_state_code,
       l.tax_code_snapshot AS tax_code,l.hsn_sac_snapshot AS hsn_sac_code,
       l.tax_treatment_snapshot AS tax_treatment,l.reverse_charge_snapshot AS reverse_charge,
       l.cgst_bps,l.sgst_bps,l.igst_bps,l.cess_bps,
       SUM(l.taxable_minor)::bigint AS taxable_minor,
       SUM(l.cgst_minor)::bigint AS cgst_minor,SUM(l.sgst_minor)::bigint AS sgst_minor,
       SUM(l.igst_minor)::bigint AS igst_minor,SUM(l.cess_minor)::bigint AS cess_minor,
       SUM(l.tax_minor)::bigint AS tax_minor,SUM(l.total_minor)::bigint AS total_minor,
       COUNT(DISTINCT b.id)::bigint AS document_count
FROM billing.bills b JOIN store.stores s ON s.id=b.store_id AND s.tenant_id=b.tenant_id JOIN billing.bill_lines l ON l.bill_id=b.id AND l.tenant_id=b.tenant_id
WHERE b.status IN ('posted','partially_refunded','refunded') AND b.posted_at IS NOT NULL
GROUP BY b.tenant_id,b.store_id,b.channel,b.currency_code,date_trunc('month',b.posted_at AT TIME ZONE s.timezone)::date,
         b.supplier_state_code,b.place_of_supply_state_code,l.tax_code_snapshot,l.hsn_sac_snapshot,l.tax_treatment_snapshot,l.reverse_charge_snapshot,l.cgst_bps,l.sgst_bps,l.igst_bps,l.cess_bps
UNION ALL
SELECT o.tenant_id,o.store_id,o.channel,o.currency_code,
       date_trunc('month',o.placed_at AT TIME ZONE s.timezone)::date AS period_month,
       o.supplier_state_code,o.place_of_supply_state_code,
       l.tax_code_snapshot AS tax_code,l.hsn_sac_snapshot AS hsn_sac_code,
       l.tax_treatment_snapshot AS tax_treatment,l.reverse_charge_snapshot AS reverse_charge,
       l.cgst_bps,l.sgst_bps,l.igst_bps,l.cess_bps,
       SUM(l.taxable_minor)::bigint AS taxable_minor,
       SUM(l.cgst_minor)::bigint AS cgst_minor,SUM(l.sgst_minor)::bigint AS sgst_minor,
       SUM(l.igst_minor)::bigint AS igst_minor,SUM(l.cess_minor)::bigint AS cess_minor,
       SUM(l.tax_minor)::bigint AS tax_minor,SUM(l.total_minor)::bigint AS total_minor,
       COUNT(DISTINCT o.id)::bigint AS document_count
FROM commerce.orders o JOIN store.stores s ON s.id=o.store_id AND s.tenant_id=o.tenant_id JOIN commerce.order_lines l ON l.order_id=o.id AND l.tenant_id=o.tenant_id
WHERE o.status IN ('confirmed','processing','ready_for_pickup','out_for_delivery','completed')
GROUP BY o.tenant_id,o.store_id,o.channel,o.currency_code,date_trunc('month',o.placed_at AT TIME ZONE s.timezone)::date,
         o.supplier_state_code,o.place_of_supply_state_code,l.tax_code_snapshot,l.hsn_sac_snapshot,l.tax_treatment_snapshot,l.reverse_charge_snapshot,l.cgst_bps,l.sgst_bps,l.igst_bps,l.cess_bps;

INSERT INTO identity.permissions(code,description) VALUES
 ('pricing.promotion.manage','Manage promotions, coupons and redemption policy'),
 ('pricing.tax.report.read','Read GST and HSN tax reports')
ON CONFLICT(code) DO NOTHING;
INSERT INTO identity.role_permissions(role_id,permission_id)
 SELECT r.id,p.id FROM identity.roles r CROSS JOIN identity.permissions p
 WHERE r.code='tenant-owner' AND p.code IN ('pricing.promotion.manage','pricing.tax.report.read','pricing.tax.manage','pricing.price_list.manage','pricing.quote','pricing.price_history.read','billing.promotion.manage')
ON CONFLICT(role_id,permission_id) DO NOTHING;

COMMIT;
