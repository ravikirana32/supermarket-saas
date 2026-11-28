BEGIN;
CREATE SCHEMA IF NOT EXISTS inventory;

CREATE TABLE inventory.variant_batch_policies (
  tenant_id UUID NOT NULL,
  variant_id UUID NOT NULL,
  batch_tracking BOOLEAN NOT NULL DEFAULT false,
  require_expiry BOOLEAN NOT NULL DEFAULT false,
  expiry_alert_days INTEGER NOT NULL DEFAULT 30 CHECK (expiry_alert_days BETWEEN 0 AND 3650),
  allow_expired_issue BOOLEAN NOT NULL DEFAULT false CHECK (allow_expired_issue = false),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id,variant_id),
  FOREIGN KEY (variant_id,tenant_id) REFERENCES catalogue.product_variants(id,tenant_id) ON DELETE CASCADE
);

CREATE TABLE inventory.batches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  variant_id UUID NOT NULL,
  batch_code VARCHAR(100) NOT NULL,
  supplier_reference VARCHAR(120),
  manufacture_date DATE,
  received_date DATE NOT NULL DEFAULT CURRENT_DATE,
  expiry_date DATE,
  best_before_date DATE,
  status VARCHAR(16) NOT NULL DEFAULT 'active'
    CHECK (status IN ('active','quarantined','blocked','recalled','expired','closed')),
  status_reason VARCHAR(500),
  created_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (variant_id,tenant_id) REFERENCES catalogue.product_variants(id,tenant_id) ON DELETE RESTRICT,
  UNIQUE (tenant_id,variant_id,batch_code),
  UNIQUE (id,tenant_id),
  CHECK (expiry_date IS NULL OR manufacture_date IS NULL OR expiry_date >= manufacture_date),
  CHECK (best_before_date IS NULL OR manufacture_date IS NULL OR best_before_date >= manufacture_date)
);
CREATE INDEX batches_expiry_idx ON inventory.batches(tenant_id,expiry_date,variant_id)
  WHERE status='active' AND expiry_date IS NOT NULL;

CREATE TABLE inventory.batch_stock_balances (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  batch_id UUID NOT NULL,
  warehouse_id UUID NOT NULL,
  location_id UUID NOT NULL,
  variant_id UUID NOT NULL,
  on_hand NUMERIC(18,3) NOT NULL DEFAULT 0 CHECK (on_hand >= 0),
  reserved NUMERIC(18,3) NOT NULL DEFAULT 0 CHECK (reserved >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (batch_id,tenant_id) REFERENCES inventory.batches(id,tenant_id) ON DELETE RESTRICT,
  FOREIGN KEY (warehouse_id,tenant_id) REFERENCES store.warehouses(id,tenant_id) ON DELETE RESTRICT,
  FOREIGN KEY (location_id,tenant_id) REFERENCES inventory.stock_locations(id,tenant_id) ON DELETE RESTRICT,
  FOREIGN KEY (variant_id,tenant_id) REFERENCES catalogue.product_variants(id,tenant_id) ON DELETE RESTRICT,
  UNIQUE (tenant_id,batch_id,location_id),
  CHECK (reserved <= on_hand)
);
CREATE INDEX batch_stock_fefo_idx ON inventory.batch_stock_balances(tenant_id,variant_id,location_id,on_hand);

ALTER TABLE inventory.stock_movements ADD COLUMN batch_id UUID;
ALTER TABLE inventory.stock_movements ADD CONSTRAINT stock_movements_batch_fk
  FOREIGN KEY (batch_id,tenant_id) REFERENCES inventory.batches(id,tenant_id) ON DELETE RESTRICT;
ALTER TABLE warehouse_ops.receipt_lines ADD COLUMN batch_id UUID;
ALTER TABLE warehouse_ops.receipt_lines ADD CONSTRAINT receipt_lines_batch_fk
  FOREIGN KEY (batch_id,tenant_id) REFERENCES inventory.batches(id,tenant_id) ON DELETE RESTRICT;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['variant_batch_policies','batches','batch_stock_balances']
  LOOP
    EXECUTE format('ALTER TABLE inventory.%I ENABLE ROW LEVEL SECURITY',t);
    EXECUTE format('ALTER TABLE inventory.%I FORCE ROW LEVEL SECURITY',t);
    EXECUTE format(
      'CREATE POLICY %I ON inventory.%I USING (tenant_id = NULLIF(current_setting(''app.tenant_id'', true), '''')::uuid) WITH CHECK (tenant_id = NULLIF(current_setting(''app.tenant_id'', true), '''')::uuid)',
      t || '_tenant_isolation',t);
  END LOOP;
END $$;

INSERT INTO identity.permissions(code,description) VALUES
 ('inventory.batch.read','Read batch, expiry and traceability information'),
 ('inventory.batch.manage','Create batches and manage batch tracking policies'),
 ('inventory.batch.quarantine','Quarantine, block, recall and release batches'),
 ('inventory.expiry.report','Read near-expiry and expired stock reports')
ON CONFLICT(code) DO NOTHING;
COMMIT;
