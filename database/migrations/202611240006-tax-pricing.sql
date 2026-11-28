BEGIN;
CREATE SCHEMA IF NOT EXISTS pricing;

CREATE TABLE pricing.tax_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE CASCADE,
  code VARCHAR(32) NOT NULL,
  description VARCHAR(200) NOT NULL,
  hsn_sac_code VARCHAR(16),
  supply_type VARCHAR(12) NOT NULL CHECK (supply_type IN ('goods','services')),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(tenant_id, code),
  UNIQUE(id, tenant_id)
);
CREATE TABLE pricing.tax_rates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  tax_code_id UUID NOT NULL,
  state_code VARCHAR(3) NOT NULL,
  cgst_bps INTEGER NOT NULL DEFAULT 0 CHECK (cgst_bps BETWEEN 0 AND 10000),
  sgst_bps INTEGER NOT NULL DEFAULT 0 CHECK (sgst_bps BETWEEN 0 AND 10000),
  igst_bps INTEGER NOT NULL DEFAULT 0 CHECK (igst_bps BETWEEN 0 AND 10000),
  cess_bps INTEGER NOT NULL DEFAULT 0 CHECK (cess_bps BETWEEN 0 AND 10000),
  effective_from DATE NOT NULL,
  effective_to DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (tax_code_id, tenant_id) REFERENCES pricing.tax_codes(id, tenant_id) ON DELETE CASCADE,
  CHECK (effective_to IS NULL OR effective_to >= effective_from),
  CHECK (cgst_bps + sgst_bps <= 10000),
  CHECK (igst_bps + cess_bps <= 10000)
);
CREATE INDEX tax_rates_lookup_idx ON pricing.tax_rates(tenant_id,tax_code_id,state_code,effective_from DESC);

CREATE TABLE pricing.price_lists (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE CASCADE,
  code VARCHAR(60) NOT NULL,
  name VARCHAR(120) NOT NULL,
  channel VARCHAR(16) NOT NULL CHECK (channel IN ('pos','ecommerce','marketplace','all')),
  store_id UUID,
  currency_code CHAR(3) NOT NULL DEFAULT 'INR',
  valid_from DATE NOT NULL,
  valid_to DATE,
  status VARCHAR(12) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','active','inactive')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(tenant_id,code),
  UNIQUE(id,tenant_id),
  FOREIGN KEY (store_id,tenant_id) REFERENCES store.stores(id,tenant_id) ON DELETE RESTRICT,
  CHECK (valid_to IS NULL OR valid_to >= valid_from)
);
CREATE INDEX price_lists_resolve_idx ON pricing.price_lists(tenant_id,channel,status,valid_from DESC);

CREATE TABLE pricing.price_list_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  price_list_id UUID NOT NULL,
  variant_id UUID NOT NULL,
  mrp_minor BIGINT NOT NULL CHECK (mrp_minor >= 0),
  selling_price_minor BIGINT NOT NULL CHECK (selling_price_minor >= 0),
  purchase_cost_minor BIGINT CHECK (purchase_cost_minor IS NULL OR purchase_cost_minor >= 0),
  is_tax_inclusive BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (price_list_id,tenant_id) REFERENCES pricing.price_lists(id,tenant_id) ON DELETE CASCADE,
  FOREIGN KEY (variant_id,tenant_id) REFERENCES catalogue.product_variants(id,tenant_id) ON DELETE CASCADE,
  UNIQUE(price_list_id,variant_id),
  CHECK (selling_price_minor <= mrp_minor)
);
CREATE INDEX price_items_variant_idx ON pricing.price_list_items(tenant_id,variant_id);

CREATE TABLE pricing.promotions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE CASCADE,
  code VARCHAR(60) NOT NULL,
  name VARCHAR(120) NOT NULL,
  discount_type VARCHAR(12) NOT NULL CHECK (discount_type IN ('percent','fixed')),
  discount_value BIGINT NOT NULL CHECK (discount_value > 0),
  max_discount_minor BIGINT CHECK (max_discount_minor IS NULL OR max_discount_minor >= 0),
  min_subtotal_minor BIGINT NOT NULL DEFAULT 0 CHECK (min_subtotal_minor >= 0),
  channel VARCHAR(16) NOT NULL DEFAULT 'all' CHECK (channel IN ('pos','ecommerce','marketplace','all')),
  valid_from TIMESTAMPTZ NOT NULL,
  valid_to TIMESTAMPTZ,
  usage_limit INTEGER CHECK (usage_limit IS NULL OR usage_limit > 0),
  status VARCHAR(12) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','active','inactive')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(tenant_id,code),
  CHECK (valid_to IS NULL OR valid_to > valid_from),
  CHECK (discount_type <> 'percent' OR discount_value <= 10000)
);
CREATE TABLE pricing.promotion_products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  promotion_id UUID NOT NULL,
  product_id UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (promotion_id,tenant_id) REFERENCES pricing.promotions(id,tenant_id) ON DELETE CASCADE,
  FOREIGN KEY (product_id,tenant_id) REFERENCES catalogue.products(id,tenant_id) ON DELETE CASCADE,
  UNIQUE(promotion_id,product_id)
);

CREATE TABLE pricing.price_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  price_list_id UUID NOT NULL,
  variant_id UUID NOT NULL,
  mrp_minor BIGINT NOT NULL,
  selling_price_minor BIGINT NOT NULL,
  purchase_cost_minor BIGINT,
  is_tax_inclusive BOOLEAN NOT NULL,
  changed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  changed_by UUID REFERENCES identity.users(id) ON DELETE SET NULL
);
CREATE INDEX price_history_variant_idx ON pricing.price_history(tenant_id,variant_id,changed_at DESC);

CREATE OR REPLACE FUNCTION pricing.capture_price_history() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' OR
     (OLD.mrp_minor, OLD.selling_price_minor, OLD.purchase_cost_minor, OLD.is_tax_inclusive)
       IS DISTINCT FROM
     (NEW.mrp_minor, NEW.selling_price_minor, NEW.purchase_cost_minor, NEW.is_tax_inclusive) THEN
    INSERT INTO pricing.price_history
      (tenant_id,price_list_id,variant_id,mrp_minor,selling_price_minor,purchase_cost_minor,is_tax_inclusive)
    VALUES (NEW.tenant_id,NEW.price_list_id,NEW.variant_id,NEW.mrp_minor,NEW.selling_price_minor,NEW.purchase_cost_minor,NEW.is_tax_inclusive);
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER price_history_capture
AFTER INSERT OR UPDATE ON pricing.price_list_items
FOR EACH ROW EXECUTE FUNCTION pricing.capture_price_history();

CREATE OR REPLACE FUNCTION pricing.reject_price_history_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'price_history_is_append_only';
END $$;
CREATE TRIGGER price_history_no_update_delete
BEFORE UPDATE OR DELETE ON pricing.price_history
FOR EACH ROW EXECUTE FUNCTION pricing.reject_price_history_mutation();

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['tax_codes','tax_rates','price_lists','price_list_items','promotions','promotion_products','price_history']
  LOOP
    EXECUTE format('ALTER TABLE pricing.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE pricing.%I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY %I ON pricing.%I USING (tenant_id = NULLIF(current_setting(''app.tenant_id'', true), '''')::uuid) WITH CHECK (tenant_id = NULLIF(current_setting(''app.tenant_id'', true), '''')::uuid)',
      t || '_tenant_isolation', t
    );
  END LOOP;
END $$;

INSERT INTO identity.permissions(code,description) VALUES
 ('pricing.tax.manage','Manage tenant GST tax codes and rates'),
 ('pricing.price_list.manage','Manage tenant price lists and prices'),
 ('pricing.quote','Calculate authoritative tenant product price and tax quotes'),
 ('pricing.price_history.read','Read immutable price history')
ON CONFLICT (code) DO NOTHING;

COMMIT;
