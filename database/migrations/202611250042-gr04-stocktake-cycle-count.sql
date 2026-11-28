BEGIN;
CREATE TABLE inventory.stocktakes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  warehouse_id UUID NOT NULL,
  stocktake_number VARCHAR(60) NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'counting'
    CHECK (status IN ('counting','completed','cancelled')),
  notes VARCHAR(500),
  created_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
  completed_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ,
  UNIQUE (id,tenant_id),
  UNIQUE (tenant_id,stocktake_number),
  FOREIGN KEY (warehouse_id,tenant_id) REFERENCES store.warehouses(id,tenant_id) ON DELETE RESTRICT
);
CREATE TABLE inventory.stocktake_lines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  stocktake_id UUID NOT NULL,
  location_id UUID NOT NULL,
  variant_id UUID NOT NULL,
  expected_quantity NUMERIC(18,3) NOT NULL CHECK (expected_quantity >= 0),
  counted_quantity NUMERIC(18,3) CHECK (counted_quantity >= 0),
  variance_quantity NUMERIC(18,3),
  counted_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
  counted_at TIMESTAMPTZ,
  UNIQUE (tenant_id,stocktake_id,location_id,variant_id),
  FOREIGN KEY (stocktake_id,tenant_id) REFERENCES inventory.stocktakes(id,tenant_id) ON DELETE CASCADE,
  FOREIGN KEY (location_id,tenant_id) REFERENCES inventory.stock_locations(id,tenant_id) ON DELETE RESTRICT,
  FOREIGN KEY (variant_id,tenant_id) REFERENCES catalogue.product_variants(id,tenant_id) ON DELETE RESTRICT
);
CREATE INDEX stocktakes_warehouse_status_idx ON inventory.stocktakes(tenant_id,warehouse_id,status,created_at DESC);
CREATE INDEX stocktake_lines_count_idx ON inventory.stocktake_lines(tenant_id,stocktake_id,counted_at);
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['stocktakes','stocktake_lines']
  LOOP
    EXECUTE format('ALTER TABLE inventory.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE inventory.%I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY %I ON inventory.%I USING (tenant_id = NULLIF(current_setting(''app.tenant_id'', true), '''')::uuid) WITH CHECK (tenant_id = NULLIF(current_setting(''app.tenant_id'', true), '''')::uuid)',
      t || '_tenant_isolation', t
    );
  END LOOP;
END $$;
INSERT INTO identity.permissions(code,description) VALUES
 ('inventory.stocktake.manage','Create, count and finalize warehouse stocktakes')
ON CONFLICT (code) DO NOTHING;
COMMIT;
