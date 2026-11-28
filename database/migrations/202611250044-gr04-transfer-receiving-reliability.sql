BEGIN;
ALTER TABLE warehouse_ops.transfer_orders
  ADD COLUMN IF NOT EXISTS received_quantity NUMERIC(18,3) NOT NULL DEFAULT 0 CHECK(received_quantity >= 0),
  ADD COLUMN IF NOT EXISTS damaged_quantity NUMERIC(18,3) NOT NULL DEFAULT 0 CHECK(damaged_quantity >= 0),
  ADD COLUMN IF NOT EXISTS lost_quantity NUMERIC(18,3) NOT NULL DEFAULT 0 CHECK(lost_quantity >= 0),
  ADD COLUMN IF NOT EXISTS dispatch_fingerprint CHAR(64),
  ADD COLUMN IF NOT EXISTS closed_at TIMESTAMPTZ,
  ADD CONSTRAINT transfer_quantities_not_over_dispatched
    CHECK(received_quantity + damaged_quantity + lost_quantity <= quantity);

ALTER TABLE warehouse_ops.transfer_orders
  DROP CONSTRAINT IF EXISTS transfer_orders_status_check;
ALTER TABLE warehouse_ops.transfer_orders
  ADD CONSTRAINT transfer_orders_status_check
  CHECK(status IN ('draft','approved','in_transit','partially_received','received','exception','cancelled'));

CREATE TABLE warehouse_ops.transfer_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  transfer_id UUID NOT NULL,
  event_type VARCHAR(24) NOT NULL CHECK(event_type IN
    ('approved','dispatched','received','damage_reported','loss_reported','cancelled','exception_closed')),
  quantity NUMERIC(18,3) NOT NULL DEFAULT 0 CHECK(quantity >= 0),
  idempotency_key VARCHAR(120) NOT NULL,
  request_fingerprint CHAR(64) NOT NULL,
  reason_code VARCHAR(40),
  notes VARCHAR(500),
  actor_user_id UUID REFERENCES identity.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY(transfer_id,tenant_id) REFERENCES warehouse_ops.transfer_orders(id,tenant_id) ON DELETE RESTRICT,
  UNIQUE(tenant_id,idempotency_key)
);
CREATE OR REPLACE FUNCTION warehouse_ops.reject_transfer_event_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'warehouse transfer events are append-only';
END $$;
CREATE TRIGGER transfer_events_append_only
BEFORE UPDATE OR DELETE ON warehouse_ops.transfer_events
FOR EACH ROW EXECUTE FUNCTION warehouse_ops.reject_transfer_event_mutation();

CREATE INDEX transfer_events_transfer_idx ON warehouse_ops.transfer_events(tenant_id,transfer_id,created_at);
ALTER TABLE warehouse_ops.transfer_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE warehouse_ops.transfer_events FORCE ROW LEVEL SECURITY;
CREATE POLICY transfer_events_tenant_isolation ON warehouse_ops.transfer_events
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
INSERT INTO identity.permissions(code,description) VALUES
 ('warehouse.transfer.receive','Receive and reconcile in-transit warehouse transfers'),
 ('warehouse.transfer.audit','View warehouse transfer history and discrepancies')
ON CONFLICT(code) DO NOTHING;
COMMIT;
