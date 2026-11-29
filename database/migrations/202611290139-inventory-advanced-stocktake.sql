BEGIN;
ALTER TABLE inventory_reporting.stocktakes
  ADD COLUMN blind_count BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN freeze_movements BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN snapshot_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ADD COLUMN notes VARCHAR(500),
  ADD COLUMN cancelled_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
  ADD COLUMN cancelled_at TIMESTAMPTZ,
  ADD COLUMN cancel_reason VARCHAR(500);

CREATE TABLE inventory_reporting.stocktake_batch_lines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  stocktake_id UUID NOT NULL,
  stocktake_line_id UUID NOT NULL,
  batch_id UUID NOT NULL,
  system_quantity NUMERIC(18,3) NOT NULL CHECK(system_quantity>=0),
  counted_quantity NUMERIC(18,3) CHECK(counted_quantity>=0),
  count_note VARCHAR(500),
  counted_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
  counted_at TIMESTAMPTZ,
  posted_movement_id UUID REFERENCES inventory.stock_movements(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY(stocktake_id,tenant_id) REFERENCES inventory_reporting.stocktakes(id,tenant_id) ON DELETE CASCADE,
  FOREIGN KEY(stocktake_line_id,tenant_id) REFERENCES inventory_reporting.stocktake_lines(id,tenant_id) ON DELETE CASCADE,
  FOREIGN KEY(batch_id,tenant_id) REFERENCES inventory.batches(id,tenant_id) ON DELETE RESTRICT,
  UNIQUE(tenant_id,stocktake_id,stocktake_line_id,batch_id),
  UNIQUE(id,tenant_id)
);
CREATE INDEX stocktake_batch_lines_lookup_idx
  ON inventory_reporting.stocktake_batch_lines(tenant_id,stocktake_id,stocktake_line_id);
ALTER TABLE inventory_reporting.stocktake_batch_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory_reporting.stocktake_batch_lines FORCE ROW LEVEL SECURITY;
CREATE POLICY stocktake_batch_lines_tenant_isolation ON inventory_reporting.stocktake_batch_lines
  USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
  WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);

CREATE OR REPLACE FUNCTION inventory_reporting.enforce_stocktake_movement_freeze()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.reference_type IS DISTINCT FROM 'stocktake' AND EXISTS (
    SELECT 1
    FROM inventory_reporting.stocktakes s
    JOIN inventory_reporting.stocktake_lines l
      ON l.stocktake_id=s.id AND l.tenant_id=s.tenant_id
    WHERE s.tenant_id=NEW.tenant_id
      AND s.warehouse_id=NEW.warehouse_id
      AND s.freeze_movements=true
      AND s.status IN ('draft','counting','submitted')
      AND l.location_id=NEW.location_id
      AND l.variant_id=NEW.variant_id
  ) THEN
    RAISE EXCEPTION 'STOCKTAKE_MOVEMENT_FROZEN' USING ERRCODE='55000';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER stocktake_movement_freeze_guard
  BEFORE INSERT ON inventory.stock_movements
  FOR EACH ROW EXECUTE FUNCTION inventory_reporting.enforce_stocktake_movement_freeze();
COMMIT;
