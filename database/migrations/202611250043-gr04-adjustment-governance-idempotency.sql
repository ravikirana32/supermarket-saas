BEGIN;
ALTER TABLE inventory.stock_movements
  ADD COLUMN IF NOT EXISTS reason_code VARCHAR(40),
  ADD COLUMN IF NOT EXISTS request_fingerprint CHAR(64);

ALTER TABLE inventory.stock_movements
  ADD CONSTRAINT stock_movements_reason_code_check
  CHECK (reason_code IS NULL OR reason_code IN
    ('cycle_count','damage_correction','receiving_discrepancy','shrinkage','found_stock','write_off','other'));

CREATE TABLE inventory.adjustment_policies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL UNIQUE,
  approval_threshold NUMERIC(18,3) NOT NULL DEFAULT 999999999999999
    CHECK (approval_threshold >= 0),
  require_approval_for_decrease BOOLEAN NOT NULL DEFAULT false,
  updated_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE inventory.adjustment_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  warehouse_id UUID NOT NULL,
  location_id UUID NOT NULL,
  variant_id UUID NOT NULL,
  quantity NUMERIC(18,3) NOT NULL CHECK (quantity > 0),
  direction VARCHAR(8) NOT NULL CHECK (direction IN ('increase','decrease')),
  reason_code VARCHAR(40) NOT NULL CHECK (reason_code IN
    ('cycle_count','damage_correction','receiving_discrepancy','shrinkage','found_stock','write_off','other')),
  notes VARCHAR(500),
  idempotency_key VARCHAR(120) NOT NULL,
  request_fingerprint CHAR(64) NOT NULL,
  status VARCHAR(12) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','approved','rejected','applied')),
  created_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
  decided_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
  decision_note VARCHAR(500),
  movement_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  decided_at TIMESTAMPTZ,
  applied_at TIMESTAMPTZ,
  UNIQUE (tenant_id,idempotency_key),
  UNIQUE (id,tenant_id),
  FOREIGN KEY (warehouse_id,tenant_id) REFERENCES store.warehouses(id,tenant_id) ON DELETE RESTRICT,
  FOREIGN KEY (location_id,tenant_id) REFERENCES inventory.stock_locations(id,tenant_id) ON DELETE RESTRICT,
  FOREIGN KEY (variant_id,tenant_id) REFERENCES catalogue.product_variants(id,tenant_id) ON DELETE RESTRICT
);

CREATE TABLE inventory.adjustment_decisions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  request_id UUID NOT NULL,
  decision VARCHAR(12) NOT NULL CHECK (decision IN ('automatic','approved','rejected')),
  actor_user_id UUID REFERENCES identity.users(id) ON DELETE SET NULL,
  decision_note VARCHAR(500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (request_id,tenant_id) REFERENCES inventory.adjustment_requests(id,tenant_id) ON DELETE RESTRICT
);
CREATE INDEX adjustment_decisions_request_idx
  ON inventory.adjustment_decisions(tenant_id,request_id,created_at);
ALTER TABLE inventory.adjustment_decisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory.adjustment_decisions FORCE ROW LEVEL SECURITY;
CREATE POLICY adjustment_decisions_tenant_isolation ON inventory.adjustment_decisions
  USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
  WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
CREATE OR REPLACE FUNCTION inventory.reject_adjustment_decision_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'adjustment_decisions_are_append_only'; END $$;
CREATE TRIGGER adjustment_decisions_no_update_delete
  BEFORE UPDATE OR DELETE ON inventory.adjustment_decisions
  FOR EACH ROW EXECUTE FUNCTION inventory.reject_adjustment_decision_mutation();

CREATE INDEX adjustment_requests_review_idx
  ON inventory.adjustment_requests(tenant_id,status,created_at)
  WHERE status IN ('pending','approved');

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['adjustment_policies','adjustment_requests']
  LOOP
    EXECUTE format('ALTER TABLE inventory.%I ENABLE ROW LEVEL SECURITY',t);
    EXECUTE format('ALTER TABLE inventory.%I FORCE ROW LEVEL SECURITY',t);
    EXECUTE format(
      'CREATE POLICY %I ON inventory.%I USING (tenant_id=NULLIF(current_setting(''app.tenant_id'',true),'''')::uuid) WITH CHECK (tenant_id=NULLIF(current_setting(''app.tenant_id'',true),'''')::uuid)',
      t||'_tenant_isolation',t);
  END LOOP;
END $$;

INSERT INTO identity.permissions(code,description) VALUES
 ('inventory.adjustment.policy.manage','Configure inventory adjustment approval thresholds'),
 ('inventory.adjustment.approve','Approve or reject inventory adjustment requests')
ON CONFLICT(code) DO NOTHING;
INSERT INTO identity.role_permissions(role_id,permission_id)
 SELECT r.id,p.id FROM identity.roles r CROSS JOIN identity.permissions p
 WHERE r.code='tenant-owner' AND p.code IN
 ('inventory.adjustment.policy.manage','inventory.adjustment.approve')
ON CONFLICT(role_id,permission_id) DO NOTHING;
COMMIT;
