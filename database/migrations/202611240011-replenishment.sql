BEGIN;
CREATE SCHEMA IF NOT EXISTS replenishment;
CREATE TABLE replenishment.policies (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id UUID NOT NULL,
 warehouse_id UUID NOT NULL, variant_id UUID NOT NULL,
 minimum_stock NUMERIC(18,3) NOT NULL DEFAULT 0 CHECK(minimum_stock>=0),
 maximum_stock NUMERIC(18,3) NOT NULL CHECK(maximum_stock>0),
 reorder_point NUMERIC(18,3) NOT NULL DEFAULT 0 CHECK(reorder_point>=0),
 safety_stock NUMERIC(18,3) NOT NULL DEFAULT 0 CHECK(safety_stock>=0),
 average_daily_demand NUMERIC(18,3) NOT NULL DEFAULT 0 CHECK(average_daily_demand>=0),
 review_period_days INTEGER NOT NULL DEFAULT 7 CHECK(review_period_days BETWEEN 1 AND 365),
 preferred_supplier_product_id UUID,
 enabled BOOLEAN NOT NULL DEFAULT true,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(warehouse_id,tenant_id) REFERENCES store.warehouses(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(variant_id,tenant_id) REFERENCES catalogue.product_variants(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(preferred_supplier_product_id,tenant_id) REFERENCES procurement.supplier_products(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,warehouse_id,variant_id),
 CHECK(maximum_stock>=minimum_stock),
 CHECK(reorder_point<=maximum_stock)
);
CREATE TABLE replenishment.runs (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id UUID NOT NULL,
 warehouse_id UUID NOT NULL, run_number VARCHAR(60) NOT NULL,
 status VARCHAR(16) NOT NULL DEFAULT 'proposed' CHECK(status IN ('proposed','approved','partially_converted','converted','cancelled')),
 source VARCHAR(16) NOT NULL DEFAULT 'manual' CHECK(source IN ('manual','scheduled')),
 as_of_date DATE NOT NULL DEFAULT CURRENT_DATE,
 created_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 approved_by UUID REFERENCES identity.users(id) ON DELETE SET NULL, approved_at TIMESTAMPTZ,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(warehouse_id,tenant_id) REFERENCES store.warehouses(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,run_number), UNIQUE(id,tenant_id)
);
CREATE TABLE replenishment.run_lines (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id UUID NOT NULL, run_id UUID NOT NULL,
 policy_id UUID NOT NULL, variant_id UUID NOT NULL, supplier_product_id UUID,
 supplier_id UUID, available_stock NUMERIC(18,3) NOT NULL,
 on_order_quantity NUMERIC(18,3) NOT NULL DEFAULT 0,
 average_daily_demand NUMERIC(18,3) NOT NULL,
 reorder_trigger NUMERIC(18,3) NOT NULL,
 target_stock NUMERIC(18,3) NOT NULL,
 suggested_quantity NUMERIC(18,3) NOT NULL CHECK(suggested_quantity>=0),
 ordered_quantity NUMERIC(18,3) NOT NULL DEFAULT 0 CHECK(ordered_quantity>=0),
 unit_price NUMERIC(18,4), currency_code CHAR(3),
 calculation JSONB NOT NULL DEFAULT '{}'::jsonb,
 status VARCHAR(12) NOT NULL DEFAULT 'suggested' CHECK(status IN ('suggested','approved','converted','skipped')),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(run_id,tenant_id) REFERENCES replenishment.runs(id,tenant_id) ON DELETE CASCADE,
 FOREIGN KEY(policy_id,tenant_id) REFERENCES replenishment.policies(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(variant_id,tenant_id) REFERENCES catalogue.product_variants(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(supplier_product_id,tenant_id) REFERENCES procurement.supplier_products(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(supplier_id,tenant_id) REFERENCES procurement.suppliers(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(id,tenant_id)
);
CREATE TABLE replenishment.conversions (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id UUID NOT NULL,
 run_id UUID NOT NULL, run_line_id UUID NOT NULL, purchase_order_id UUID NOT NULL,
 purchase_order_line_id UUID NOT NULL, quantity NUMERIC(18,3) NOT NULL CHECK(quantity>0),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(run_id,tenant_id) REFERENCES replenishment.runs(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(run_line_id,tenant_id) REFERENCES replenishment.run_lines(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(purchase_order_id,tenant_id) REFERENCES procurement.purchase_orders(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(purchase_order_line_id,tenant_id) REFERENCES procurement.purchase_order_lines(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,run_line_id)
);
CREATE INDEX replenishment_policy_idx ON replenishment.policies(tenant_id,warehouse_id,enabled);
CREATE INDEX replenishment_run_lines_idx ON replenishment.run_lines(tenant_id,run_id,status);
DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['policies','runs','run_lines','conversions']
 LOOP
  EXECUTE format('ALTER TABLE replenishment.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE replenishment.%I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('CREATE POLICY %I ON replenishment.%I USING (tenant_id = NULLIF(current_setting(''app.tenant_id'',true),'''')::uuid) WITH CHECK (tenant_id = NULLIF(current_setting(''app.tenant_id'',true),'''')::uuid)',t||'_tenant_isolation',t);
 END LOOP;
END $$;
INSERT INTO identity.permissions(code,description) VALUES
 ('replenishment.policy.read','Read replenishment policies'),
 ('replenishment.policy.manage','Create and manage replenishment policies'),
 ('replenishment.run.create','Create replenishment proposals'),
 ('replenishment.run.approve','Approve replenishment proposals'),
 ('replenishment.run.convert','Convert approved proposals into purchase orders'),
 ('replenishment.report.read','Read replenishment reports')
ON CONFLICT(code) DO NOTHING;
COMMIT;
