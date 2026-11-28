BEGIN;
CREATE SCHEMA IF NOT EXISTS catalogue;

CREATE TABLE catalogue.units_of_measure (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(24) NOT NULL UNIQUE,
  name VARCHAR(80) NOT NULL,
  symbol VARCHAR(16) NOT NULL,
  precision SMALLINT NOT NULL DEFAULT 0 CHECK (precision BETWEEN 0 AND 6),
  status VARCHAR(16) NOT NULL DEFAULT 'active' CHECK (status IN ('active','archived')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE catalogue.brands (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE CASCADE,
  code VARCHAR(60) NOT NULL,
  name VARCHAR(160) NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'active' CHECK (status IN ('active','archived')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(tenant_id, code),
  UNIQUE(id, tenant_id)
);
CREATE TABLE catalogue.product_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE CASCADE,
  parent_id UUID,
  code VARCHAR(60) NOT NULL,
  name VARCHAR(160) NOT NULL,
  description TEXT,
  status VARCHAR(16) NOT NULL DEFAULT 'active' CHECK (status IN ('active','archived')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(tenant_id, code),
  UNIQUE(id, tenant_id),
  FOREIGN KEY (parent_id, tenant_id) REFERENCES catalogue.product_categories(id, tenant_id) ON DELETE RESTRICT
);

CREATE TABLE catalogue.products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE CASCADE,
  category_id UUID,
  brand_id UUID,
  base_uom_id UUID NOT NULL REFERENCES catalogue.units_of_measure(id) ON DELETE RESTRICT,
  name VARCHAR(220) NOT NULL,
  description TEXT,
  product_type VARCHAR(16) NOT NULL CHECK (product_type IN ('standard','weighted','bundle','service')),
  status VARCHAR(16) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','active','archived')),
  tax_code VARCHAR(32),
  is_perishable BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (category_id, tenant_id) REFERENCES catalogue.product_categories(id, tenant_id) ON DELETE RESTRICT,
  FOREIGN KEY (brand_id, tenant_id) REFERENCES catalogue.brands(id, tenant_id) ON DELETE RESTRICT,
  UNIQUE(id, tenant_id)
);
CREATE INDEX products_tenant_name_idx ON catalogue.products(tenant_id, name);
CREATE INDEX products_tenant_status_idx ON catalogue.products(tenant_id, status);

CREATE TABLE catalogue.product_variants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  product_id UUID NOT NULL,
  sku VARCHAR(80) NOT NULL,
  barcode VARCHAR(80),
  variant_name VARCHAR(160),
  attributes JSONB NOT NULL DEFAULT '{}'::jsonb,
  uom_id UUID NOT NULL REFERENCES catalogue.units_of_measure(id) ON DELETE RESTRICT,
  status VARCHAR(16) NOT NULL DEFAULT 'active' CHECK (status IN ('active','archived')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (product_id, tenant_id) REFERENCES catalogue.products(id, tenant_id) ON DELETE CASCADE,
  UNIQUE(tenant_id, sku),
  UNIQUE(id, tenant_id)
);
CREATE UNIQUE INDEX product_variants_barcode_uq ON catalogue.product_variants(tenant_id, barcode) WHERE barcode IS NOT NULL;

CREATE TABLE catalogue.tenant_assortments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  product_id UUID NOT NULL,
  is_enabled BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (product_id, tenant_id) REFERENCES catalogue.products(id, tenant_id) ON DELETE CASCADE,
  UNIQUE(tenant_id, product_id)
);
CREATE TABLE catalogue.store_assortments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  store_id UUID NOT NULL,
  product_id UUID NOT NULL,
  is_enabled BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (store_id, tenant_id) REFERENCES store.stores(id, tenant_id) ON DELETE CASCADE,
  FOREIGN KEY (product_id, tenant_id) REFERENCES catalogue.products(id, tenant_id) ON DELETE CASCADE,
  FOREIGN KEY (tenant_id, product_id) REFERENCES catalogue.tenant_assortments(tenant_id, product_id) ON DELETE CASCADE,
  UNIQUE(store_id, product_id)
);
CREATE TABLE catalogue.product_media (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  product_id UUID NOT NULL,
  object_key VARCHAR(500) NOT NULL,
  mime_type VARCHAR(100) NOT NULL CHECK (mime_type IN ('image/jpeg','image/png','image/webp')),
  file_size_bytes BIGINT NOT NULL CHECK (file_size_bytes BETWEEN 1 AND 15728640),
  alt_text VARCHAR(240),
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (product_id, tenant_id) REFERENCES catalogue.products(id, tenant_id) ON DELETE CASCADE,
  UNIQUE(object_key)
);

-- Global UOM rows are shared reference data; tenant-owned catalogue rows are protected by RLS.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['brands','product_categories','products','product_variants','tenant_assortments','store_assortments','product_media']
  LOOP
    EXECUTE format('ALTER TABLE catalogue.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE catalogue.%I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY %I ON catalogue.%I USING (tenant_id = NULLIF(current_setting(''app.tenant_id'', true), '''')::uuid) WITH CHECK (tenant_id = NULLIF(current_setting(''app.tenant_id'', true), '''')::uuid)',
      t || '_tenant_isolation', t
    );
  END LOOP;
END $$;

INSERT INTO catalogue.units_of_measure(code,name,symbol,precision) VALUES
 ('EA','Each','ea',0), ('KG','Kilogram','kg',3), ('G','Gram','g',0),
 ('L','Litre','L',3), ('ML','Millilitre','ml',0), ('PK','Pack','pk',0)
ON CONFLICT (code) DO NOTHING;

INSERT INTO identity.permissions(code,description) VALUES
 ('catalogue.product.create','Create products and variants'),
 ('catalogue.product.read','Read tenant product catalogue'),
 ('catalogue.product.update','Update product catalogue and media'),
 ('catalogue.store_assortment.manage','Manage store product assortment')
ON CONFLICT (code) DO NOTHING;

COMMIT;
