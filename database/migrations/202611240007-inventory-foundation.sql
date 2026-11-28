BEGIN;
CREATE SCHEMA IF NOT EXISTS inventory;

-- Store warehouse rows are tenant-owned; add the composite key required by inventory FKs.
ALTER TABLE store.warehouses ADD CONSTRAINT warehouses_id_tenant_unique UNIQUE (id, tenant_id);

CREATE TABLE inventory.stock_locations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  warehouse_id UUID NOT NULL,
  code VARCHAR(40) NOT NULL,
  name VARCHAR(120) NOT NULL,
  location_type VARCHAR(16) NOT NULL DEFAULT 'storage'
    CHECK (location_type IN ('storage','receiving','dispatch','quarantine','damaged')),
  status VARCHAR(12) NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (warehouse_id,tenant_id) REFERENCES store.warehouses(id,tenant_id) ON DELETE CASCADE,
  UNIQUE(tenant_id,warehouse_id,code),
  UNIQUE(id,tenant_id)
);

CREATE TABLE inventory.stock_balances (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  warehouse_id UUID NOT NULL,
  location_id UUID NOT NULL,
  variant_id UUID NOT NULL,
  on_hand NUMERIC(18,3) NOT NULL DEFAULT 0 CHECK (on_hand >= 0),
  reserved NUMERIC(18,3) NOT NULL DEFAULT 0 CHECK (reserved >= 0),
  damaged NUMERIC(18,3) NOT NULL DEFAULT 0 CHECK (damaged >= 0),
  quarantined NUMERIC(18,3) NOT NULL DEFAULT 0 CHECK (quarantined >= 0),
  version BIGINT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (warehouse_id,tenant_id) REFERENCES store.warehouses(id,tenant_id) ON DELETE RESTRICT,
  FOREIGN KEY (location_id,tenant_id) REFERENCES inventory.stock_locations(id,tenant_id) ON DELETE RESTRICT,
  FOREIGN KEY (variant_id,tenant_id) REFERENCES catalogue.product_variants(id,tenant_id) ON DELETE RESTRICT,
  UNIQUE(tenant_id,location_id,variant_id),
  CHECK (reserved <= on_hand),
  CHECK (reserved + damaged + quarantined <= on_hand)
);

CREATE TABLE inventory.stock_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  warehouse_id UUID NOT NULL,
  location_id UUID NOT NULL,
  variant_id UUID NOT NULL,
  movement_type VARCHAR(16) NOT NULL
    CHECK (movement_type IN ('receipt','issue','adjustment','transfer_in','transfer_out','reserve','release','damage','quarantine','write_off')),
  quantity_delta NUMERIC(18,3) NOT NULL,
  on_hand_after NUMERIC(18,3) NOT NULL,
  reserved_after NUMERIC(18,3) NOT NULL,
  reference_type VARCHAR(40),
  reference_id VARCHAR(100),
  idempotency_key VARCHAR(120) NOT NULL,
  notes VARCHAR(500),
  actor_user_id UUID REFERENCES identity.users(id) ON DELETE SET NULL,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (warehouse_id,tenant_id) REFERENCES store.warehouses(id,tenant_id) ON DELETE RESTRICT,
  FOREIGN KEY (location_id,tenant_id) REFERENCES inventory.stock_locations(id,tenant_id) ON DELETE RESTRICT,
  FOREIGN KEY (variant_id,tenant_id) REFERENCES catalogue.product_variants(id,tenant_id) ON DELETE RESTRICT,
  UNIQUE(tenant_id,idempotency_key)
);
CREATE INDEX stock_movements_history_idx ON inventory.stock_movements(tenant_id,variant_id,occurred_at DESC);
CREATE INDEX stock_movements_location_idx ON inventory.stock_movements(tenant_id,location_id,occurred_at DESC);

CREATE TABLE inventory.stock_reservations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  warehouse_id UUID NOT NULL,
  location_id UUID NOT NULL,
  variant_id UUID NOT NULL,
  reference_type VARCHAR(40) NOT NULL,
  reference_id VARCHAR(100) NOT NULL,
  quantity NUMERIC(18,3) NOT NULL CHECK (quantity > 0),
  status VARCHAR(12) NOT NULL DEFAULT 'active' CHECK (status IN ('active','released','fulfilled','expired')),
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (warehouse_id,tenant_id) REFERENCES store.warehouses(id,tenant_id) ON DELETE RESTRICT,
  FOREIGN KEY (location_id,tenant_id) REFERENCES inventory.stock_locations(id,tenant_id) ON DELETE RESTRICT,
  FOREIGN KEY (variant_id,tenant_id) REFERENCES catalogue.product_variants(id,tenant_id) ON DELETE RESTRICT
);
CREATE INDEX stock_reservations_active_idx ON inventory.stock_reservations(tenant_id,location_id,variant_id,status);

-- Every balance update is represented by a ledger movement. The application
-- performs balance locking and ledger insertion in one transaction.
CREATE OR REPLACE FUNCTION inventory.reject_stock_movement_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'stock_movements_are_append_only';
END $$;
CREATE TRIGGER stock_movements_no_update_delete
BEFORE UPDATE OR DELETE ON inventory.stock_movements
FOR EACH ROW EXECUTE FUNCTION inventory.reject_stock_movement_mutation();

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['stock_locations','stock_balances','stock_movements','stock_reservations']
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
 ('inventory.stock.read','Read stock balances and movement history'),
 ('inventory.location.manage','Manage stock locations'),
 ('inventory.stock.receive','Receive stock into a warehouse'),
 ('inventory.stock.issue','Issue stock from a warehouse'),
 ('inventory.stock.adjust','Adjust stock balances'),
 ('inventory.stock.transfer','Transfer stock between locations'),
 ('inventory.stock.reserve','Reserve and release stock')
ON CONFLICT (code) DO NOTHING;
COMMIT;
