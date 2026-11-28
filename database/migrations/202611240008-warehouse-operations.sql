BEGIN;
CREATE SCHEMA IF NOT EXISTS warehouse_ops;

CREATE TABLE warehouse_ops.zones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  warehouse_id UUID NOT NULL,
  code VARCHAR(40) NOT NULL,
  name VARCHAR(120) NOT NULL,
  zone_type VARCHAR(16) NOT NULL DEFAULT 'storage'
    CHECK (zone_type IN ('receiving','storage','picking','dispatch','returns','quarantine')),
  status VARCHAR(12) NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (warehouse_id,tenant_id) REFERENCES store.warehouses(id,tenant_id) ON DELETE CASCADE,
  UNIQUE(tenant_id,warehouse_id,code),
  UNIQUE(id,tenant_id)
);

CREATE TABLE warehouse_ops.bins (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  warehouse_id UUID NOT NULL,
  zone_id UUID NOT NULL,
  stock_location_id UUID NOT NULL,
  code VARCHAR(40) NOT NULL,
  capacity_quantity NUMERIC(18,3),
  status VARCHAR(12) NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive','blocked')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (warehouse_id,tenant_id) REFERENCES store.warehouses(id,tenant_id) ON DELETE CASCADE,
  FOREIGN KEY (zone_id,tenant_id) REFERENCES warehouse_ops.zones(id,tenant_id) ON DELETE CASCADE,
  FOREIGN KEY (stock_location_id,tenant_id) REFERENCES inventory.stock_locations(id,tenant_id) ON DELETE RESTRICT,
  UNIQUE(tenant_id,warehouse_id,code),
  UNIQUE(id,tenant_id)
);

CREATE TABLE warehouse_ops.receipts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  warehouse_id UUID NOT NULL,
  receipt_number VARCHAR(60) NOT NULL,
  supplier_reference VARCHAR(100),
  status VARCHAR(16) NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft','submitted','receiving','received','cancelled')),
  notes VARCHAR(500),
  created_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
  received_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
  received_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (warehouse_id,tenant_id) REFERENCES store.warehouses(id,tenant_id) ON DELETE RESTRICT,
  UNIQUE(tenant_id,receipt_number),
  UNIQUE(id,tenant_id)
);
CREATE TABLE warehouse_ops.receipt_lines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  receipt_id UUID NOT NULL,
  variant_id UUID NOT NULL,
  receiving_location_id UUID NOT NULL,
  expected_quantity NUMERIC(18,3) NOT NULL DEFAULT 0 CHECK (expected_quantity >= 0),
  received_quantity NUMERIC(18,3) NOT NULL DEFAULT 0 CHECK (received_quantity >= 0),
  putaway_quantity NUMERIC(18,3) NOT NULL DEFAULT 0 CHECK (putaway_quantity >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (receipt_id,tenant_id) REFERENCES warehouse_ops.receipts(id,tenant_id) ON DELETE CASCADE,
  FOREIGN KEY (variant_id,tenant_id) REFERENCES catalogue.product_variants(id,tenant_id) ON DELETE RESTRICT,
  FOREIGN KEY (receiving_location_id,tenant_id) REFERENCES inventory.stock_locations(id,tenant_id) ON DELETE RESTRICT,
  UNIQUE(id,tenant_id),
  CHECK (putaway_quantity <= received_quantity)
);

CREATE TABLE warehouse_ops.receipt_postings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  receipt_line_id UUID NOT NULL,
  idempotency_key VARCHAR(120) NOT NULL,
  quantity NUMERIC(18,3) NOT NULL CHECK (quantity > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (receipt_line_id,tenant_id) REFERENCES warehouse_ops.receipt_lines(id,tenant_id) ON DELETE CASCADE,
  UNIQUE(tenant_id,idempotency_key)
);

CREATE TABLE warehouse_ops.putaway_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  receipt_line_id UUID NOT NULL,
  source_location_id UUID NOT NULL,
  destination_location_id UUID NOT NULL,
  quantity NUMERIC(18,3) NOT NULL CHECK (quantity > 0),
  status VARCHAR(12) NOT NULL DEFAULT 'open' CHECK (status IN ('open','assigned','completed','cancelled')),
  assigned_to UUID REFERENCES identity.users(id) ON DELETE SET NULL,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (receipt_line_id,tenant_id) REFERENCES warehouse_ops.receipt_lines(id,tenant_id) ON DELETE CASCADE,
  FOREIGN KEY (source_location_id,tenant_id) REFERENCES inventory.stock_locations(id,tenant_id) ON DELETE RESTRICT,
  FOREIGN KEY (destination_location_id,tenant_id) REFERENCES inventory.stock_locations(id,tenant_id) ON DELETE RESTRICT
);

CREATE TABLE warehouse_ops.pick_waves (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  warehouse_id UUID NOT NULL,
  wave_number VARCHAR(60) NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft','released','picking','picked','dispatched','cancelled')),
  created_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
  released_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (warehouse_id,tenant_id) REFERENCES store.warehouses(id,tenant_id) ON DELETE RESTRICT,
  UNIQUE(tenant_id,wave_number),
  UNIQUE(id,tenant_id)
);
CREATE TABLE warehouse_ops.pick_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  wave_id UUID NOT NULL,
  warehouse_id UUID NOT NULL,
  location_id UUID NOT NULL,
  variant_id UUID NOT NULL,
  requested_quantity NUMERIC(18,3) NOT NULL CHECK (requested_quantity > 0),
  picked_quantity NUMERIC(18,3) NOT NULL DEFAULT 0 CHECK (picked_quantity >= 0),
  status VARCHAR(12) NOT NULL DEFAULT 'open' CHECK (status IN ('open','assigned','picked','short','cancelled')),
  picked_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
  picked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (wave_id,tenant_id) REFERENCES warehouse_ops.pick_waves(id,tenant_id) ON DELETE CASCADE,
  FOREIGN KEY (warehouse_id,tenant_id) REFERENCES store.warehouses(id,tenant_id) ON DELETE RESTRICT,
  FOREIGN KEY (location_id,tenant_id) REFERENCES inventory.stock_locations(id,tenant_id) ON DELETE RESTRICT,
  FOREIGN KEY (variant_id,tenant_id) REFERENCES catalogue.product_variants(id,tenant_id) ON DELETE RESTRICT
);

CREATE TABLE warehouse_ops.transfer_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  transfer_number VARCHAR(60) NOT NULL,
  from_warehouse_id UUID NOT NULL,
  from_location_id UUID NOT NULL,
  to_warehouse_id UUID NOT NULL,
  to_location_id UUID NOT NULL,
  variant_id UUID NOT NULL,
  quantity NUMERIC(18,3) NOT NULL CHECK (quantity > 0),
  status VARCHAR(16) NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft','approved','in_transit','received','cancelled')),
  idempotency_key VARCHAR(120) NOT NULL,
  created_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
  approved_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
  dispatched_at TIMESTAMPTZ,
  received_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (from_warehouse_id,tenant_id) REFERENCES store.warehouses(id,tenant_id) ON DELETE RESTRICT,
  FOREIGN KEY (to_warehouse_id,tenant_id) REFERENCES store.warehouses(id,tenant_id) ON DELETE RESTRICT,
  FOREIGN KEY (from_location_id,tenant_id) REFERENCES inventory.stock_locations(id,tenant_id) ON DELETE RESTRICT,
  FOREIGN KEY (to_location_id,tenant_id) REFERENCES inventory.stock_locations(id,tenant_id) ON DELETE RESTRICT,
  FOREIGN KEY (variant_id,tenant_id) REFERENCES catalogue.product_variants(id,tenant_id) ON DELETE RESTRICT,
  UNIQUE(tenant_id,transfer_number),
  UNIQUE(tenant_id,idempotency_key),
  UNIQUE(id,tenant_id),
  CHECK (from_location_id <> to_location_id)
);

CREATE TABLE warehouse_ops.dispatches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  wave_id UUID NOT NULL,
  dispatch_number VARCHAR(60) NOT NULL,
  status VARCHAR(12) NOT NULL DEFAULT 'prepared' CHECK (status IN ('prepared','dispatched','cancelled')),
  dispatched_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
  dispatched_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (wave_id,tenant_id) REFERENCES warehouse_ops.pick_waves(id,tenant_id) ON DELETE RESTRICT,
  UNIQUE(tenant_id,dispatch_number)
);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['zones','bins','receipts','receipt_lines','receipt_postings','putaway_tasks','pick_waves','pick_tasks','transfer_orders','dispatches']
  LOOP
    EXECUTE format('ALTER TABLE warehouse_ops.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE warehouse_ops.%I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY %I ON warehouse_ops.%I USING (tenant_id = NULLIF(current_setting(''app.tenant_id'', true), '''')::uuid) WITH CHECK (tenant_id = NULLIF(current_setting(''app.tenant_id'', true), '''')::uuid)',
      t || '_tenant_isolation', t
    );
  END LOOP;
END $$;

INSERT INTO identity.permissions(code,description) VALUES
 ('warehouse.zone.manage','Manage warehouse zones and bins'),
 ('warehouse.receipt.manage','Manage inbound receiving and goods received notes'),
 ('warehouse.putaway.manage','Manage and complete put-away tasks'),
 ('warehouse.picking.manage','Manage pick waves and confirm picks'),
 ('warehouse.dispatch.manage','Prepare and confirm dispatches'),
 ('warehouse.transfer.manage','Manage inter-warehouse transfer workflows')
ON CONFLICT (code) DO NOTHING;
COMMIT;
