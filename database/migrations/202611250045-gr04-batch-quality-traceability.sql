BEGIN;
ALTER TABLE inventory.batch_stock_balances
  ADD COLUMN IF NOT EXISTS damaged NUMERIC(18,3) NOT NULL DEFAULT 0 CHECK(damaged>=0),
  ADD COLUMN IF NOT EXISTS quarantined NUMERIC(18,3) NOT NULL DEFAULT 0 CHECK(quarantined>=0);
ALTER TABLE inventory.batch_stock_balances
  DROP CONSTRAINT IF EXISTS batch_stock_balances_reserved_check;
ALTER TABLE inventory.batch_stock_balances
  ADD CONSTRAINT batch_stock_available_components_check
  CHECK(reserved+damaged+quarantined<=on_hand);

ALTER TABLE warehouse_ops.transfer_orders
  ADD COLUMN IF NOT EXISTS batch_id UUID;
ALTER TABLE warehouse_ops.transfer_orders
  ADD CONSTRAINT transfer_orders_batch_fk
  FOREIGN KEY(batch_id,tenant_id) REFERENCES inventory.batches(id,tenant_id) ON DELETE RESTRICT;

ALTER TABLE warehouse_ops.receipt_lines
  ADD COLUMN IF NOT EXISTS quality_required BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS inspected_quantity NUMERIC(18,3) NOT NULL DEFAULT 0 CHECK(inspected_quantity>=0),
  ADD COLUMN IF NOT EXISTS accepted_quantity NUMERIC(18,3) NOT NULL DEFAULT 0 CHECK(accepted_quantity>=0),
  ADD COLUMN IF NOT EXISTS rejected_quantity NUMERIC(18,3) NOT NULL DEFAULT 0 CHECK(rejected_quantity>=0),
  ADD COLUMN IF NOT EXISTS inspection_status VARCHAR(16) NOT NULL DEFAULT 'pending'
    CHECK(inspection_status IN ('pending','partial','passed','failed','waived'));
ALTER TABLE warehouse_ops.receipt_lines
  ADD CONSTRAINT receipt_inspection_quantities_check
  CHECK(inspected_quantity<=received_quantity AND accepted_quantity+rejected_quantity=inspected_quantity);

CREATE TABLE warehouse_ops.receipt_inspections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  receipt_line_id UUID NOT NULL,
  accepted_quantity NUMERIC(18,3) NOT NULL DEFAULT 0 CHECK(accepted_quantity>=0),
  rejected_quantity NUMERIC(18,3) NOT NULL DEFAULT 0 CHECK(rejected_quantity>=0),
  reason_code VARCHAR(40),
  notes VARCHAR(500),
  idempotency_key VARCHAR(120) NOT NULL,
  request_fingerprint CHAR(64) NOT NULL,
  inspected_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
  inspected_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY(receipt_line_id,tenant_id) REFERENCES warehouse_ops.receipt_lines(id,tenant_id) ON DELETE RESTRICT,
  UNIQUE(tenant_id,idempotency_key)
);
CREATE INDEX receipt_inspections_line_idx ON warehouse_ops.receipt_inspections(tenant_id,receipt_line_id,inspected_at);
CREATE OR REPLACE FUNCTION warehouse_ops.reject_receipt_inspection_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'receipt inspections are append-only'; END $$;
CREATE TRIGGER receipt_inspections_append_only
BEFORE UPDATE OR DELETE ON warehouse_ops.receipt_inspections
FOR EACH ROW EXECUTE FUNCTION warehouse_ops.reject_receipt_inspection_mutation();
ALTER TABLE warehouse_ops.receipt_inspections ENABLE ROW LEVEL SECURITY;
ALTER TABLE warehouse_ops.receipt_inspections FORCE ROW LEVEL SECURITY;
CREATE POLICY receipt_inspections_tenant_isolation ON warehouse_ops.receipt_inspections
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);

INSERT INTO identity.permissions(code,description) VALUES
 ('warehouse.receipt.inspect','Inspect received goods and record accepted/rejected quantities')
ON CONFLICT(code) DO NOTHING;
COMMIT;
