BEGIN;
CREATE SCHEMA IF NOT EXISTS inventory_reporting;

CREATE TABLE inventory_reporting.stocktakes (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id UUID NOT NULL,
 warehouse_id UUID NOT NULL, stocktake_number VARCHAR(60) NOT NULL,
 status VARCHAR(16) NOT NULL DEFAULT 'draft'
   CHECK(status IN ('draft','counting','submitted','posted','cancelled')),
 scope JSONB NOT NULL DEFAULT '{}'::jsonb,
 created_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 submitted_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 submitted_at TIMESTAMPTZ, posted_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 posted_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(warehouse_id,tenant_id) REFERENCES store.warehouses(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,stocktake_number), UNIQUE(id,tenant_id)
);
CREATE TABLE inventory_reporting.stocktake_lines (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id UUID NOT NULL,
 stocktake_id UUID NOT NULL, location_id UUID NOT NULL, variant_id UUID NOT NULL,
 system_quantity NUMERIC(18,3) NOT NULL CHECK(system_quantity>=0),
 counted_quantity NUMERIC(18,3) CHECK(counted_quantity>=0),
 count_note VARCHAR(500), counted_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 counted_at TIMESTAMPTZ, posted_movement_id UUID REFERENCES inventory.stock_movements(id) ON DELETE RESTRICT,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(stocktake_id,tenant_id) REFERENCES inventory_reporting.stocktakes(id,tenant_id) ON DELETE CASCADE,
 FOREIGN KEY(location_id,tenant_id) REFERENCES inventory.stock_locations(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(variant_id,tenant_id) REFERENCES catalogue.product_variants(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,stocktake_id,location_id,variant_id), UNIQUE(id,tenant_id)
);
CREATE INDEX stocktakes_status_idx ON inventory_reporting.stocktakes(tenant_id,warehouse_id,status,created_at DESC);
CREATE INDEX stocktake_lines_idx ON inventory_reporting.stocktake_lines(tenant_id,stocktake_id);
DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['stocktakes','stocktake_lines']
 LOOP
  EXECUTE format('ALTER TABLE inventory_reporting.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE inventory_reporting.%I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('CREATE POLICY %I ON inventory_reporting.%I USING (tenant_id = NULLIF(current_setting(''app.tenant_id'',true),'''')::uuid) WITH CHECK (tenant_id = NULLIF(current_setting(''app.tenant_id'',true),'''')::uuid)',t||'_tenant_isolation',t);
 END LOOP;
END $$;
INSERT INTO identity.permissions(code,description) VALUES
 ('inventory.reporting.read','Read inventory reports and exports'),
 ('inventory.stocktake.manage','Create and count stocktakes'),
 ('inventory.stocktake.post','Post submitted stocktake variances')
ON CONFLICT(code) DO NOTHING;
COMMIT;
