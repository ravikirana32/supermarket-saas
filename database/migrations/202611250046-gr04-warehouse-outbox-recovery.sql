BEGIN;
ALTER TABLE warehouse_ops.receipt_postings ADD COLUMN IF NOT EXISTS request_fingerprint CHAR(64);
ALTER TABLE warehouse_ops.transfer_orders
 ADD COLUMN IF NOT EXISTS pending_receive_quantity NUMERIC(18,3) NOT NULL DEFAULT 0 CHECK(pending_receive_quantity>=0);
ALTER TABLE warehouse_ops.transfer_orders
 DROP CONSTRAINT IF EXISTS transfer_orders_status_check;
ALTER TABLE warehouse_ops.transfer_orders
 ADD CONSTRAINT transfer_orders_status_check
 CHECK(status IN ('draft','approved','dispatching','in_transit','partially_received','received','exception','cancelled'));
ALTER TABLE warehouse_ops.transfer_orders
 ADD CONSTRAINT transfer_quantities_with_pending_not_over_ordered
 CHECK(received_quantity+damaged_quantity+lost_quantity+pending_receive_quantity<=quantity);
ALTER TABLE warehouse_ops.receipt_lines
 ADD COLUMN IF NOT EXISTS pending_putaway_quantity NUMERIC(18,3) NOT NULL DEFAULT 0 CHECK(pending_putaway_quantity>=0);
ALTER TABLE warehouse_ops.receipt_lines
 ADD CONSTRAINT receipt_putaway_with_pending_check
 CHECK(putaway_quantity+pending_putaway_quantity<=
  CASE WHEN quality_required THEN accepted_quantity ELSE received_quantity END);
ALTER TABLE warehouse_ops.putaway_tasks
 DROP CONSTRAINT IF EXISTS putaway_tasks_status_check;
ALTER TABLE warehouse_ops.putaway_tasks
 ADD CONSTRAINT putaway_tasks_status_check CHECK(status IN ('open','assigned','processing','completed','cancelled'));
ALTER TABLE warehouse_ops.pick_tasks
 DROP CONSTRAINT IF EXISTS pick_tasks_status_check;
ALTER TABLE warehouse_ops.pick_tasks
 ADD CONSTRAINT pick_tasks_status_check CHECK(status IN ('open','assigned','processing','picked','short','cancelled'));
CREATE TABLE warehouse_ops.operation_outbox (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE CASCADE,
 operation_type VARCHAR(48) NOT NULL CHECK(operation_type IN ('stock_issue','stock_receive','stock_transfer')),
 aggregate_type VARCHAR(48) NOT NULL,
 aggregate_id UUID NOT NULL,
 idempotency_key VARCHAR(120) NOT NULL,
 request_fingerprint CHAR(64) NOT NULL,
 payload JSONB NOT NULL,
 finalize_action VARCHAR(48) NOT NULL CHECK(finalize_action IN
  ('none','transfer_dispatched','transfer_received','transfer_reconciled','putaway_completed','receipt_posted','pick_completed')),
 finalize_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
 status VARCHAR(16) NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','processing','completed','dead_letter')),
 attempts INTEGER NOT NULL DEFAULT 0 CHECK(attempts>=0),
 max_attempts INTEGER NOT NULL DEFAULT 12 CHECK(max_attempts BETWEEN 1 AND 10000),
 available_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 locked_at TIMESTAMPTZ,
 locked_by VARCHAR(120),
 completed_at TIMESTAMPTZ,
 last_error TEXT,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,idempotency_key),
 UNIQUE(tenant_id,id)
);
CREATE INDEX operation_outbox_ready_idx ON warehouse_ops.operation_outbox(tenant_id,available_at,created_at)
 WHERE status IN ('pending','processing');
CREATE INDEX operation_outbox_aggregate_idx ON warehouse_ops.operation_outbox(tenant_id,aggregate_type,aggregate_id,created_at DESC);
CREATE OR REPLACE FUNCTION warehouse_ops.protect_operation_outbox_identity() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' THEN
  IF pg_trigger_depth()=1 THEN RAISE EXCEPTION 'warehouse operation outbox records cannot be deleted'; END IF;
  RETURN OLD;
 END IF;
 IF NEW.tenant_id IS DISTINCT FROM OLD.tenant_id OR
    NEW.operation_type IS DISTINCT FROM OLD.operation_type OR
    NEW.aggregate_type IS DISTINCT FROM OLD.aggregate_type OR
    NEW.aggregate_id IS DISTINCT FROM OLD.aggregate_id OR
    NEW.idempotency_key IS DISTINCT FROM OLD.idempotency_key OR
    NEW.request_fingerprint IS DISTINCT FROM OLD.request_fingerprint OR
    NEW.payload IS DISTINCT FROM OLD.payload OR
    NEW.finalize_action IS DISTINCT FROM OLD.finalize_action OR
    NEW.finalize_payload IS DISTINCT FROM OLD.finalize_payload OR
    NEW.created_at IS DISTINCT FROM OLD.created_at THEN
   RAISE EXCEPTION 'warehouse operation outbox payload is immutable';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER operation_outbox_identity_immutable
 BEFORE UPDATE OR DELETE ON warehouse_ops.operation_outbox
 FOR EACH ROW EXECUTE FUNCTION warehouse_ops.protect_operation_outbox_identity();
CREATE TABLE warehouse_ops.operation_outbox_attempts (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 outbox_id UUID NOT NULL,
 attempt_number INTEGER NOT NULL,
 outcome VARCHAR(16) NOT NULL CHECK(outcome IN ('started','succeeded','retry','dead_letter')),
 error_message TEXT,
 worker_id VARCHAR(120),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(tenant_id,outbox_id) REFERENCES warehouse_ops.operation_outbox(tenant_id,id) ON DELETE CASCADE,
 UNIQUE(tenant_id,outbox_id,attempt_number,outcome)
);
CREATE INDEX operation_outbox_attempts_idx ON warehouse_ops.operation_outbox_attempts(tenant_id,outbox_id,created_at);
CREATE OR REPLACE FUNCTION warehouse_ops.reject_outbox_attempt_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' AND pg_trigger_depth()>1 THEN RETURN OLD; END IF;
 RAISE EXCEPTION 'outbox attempt history is append-only';
END $$;
CREATE TRIGGER operation_outbox_attempts_append_only BEFORE UPDATE OR DELETE
 ON warehouse_ops.operation_outbox_attempts FOR EACH ROW EXECUTE FUNCTION warehouse_ops.reject_outbox_attempt_mutation();
ALTER TABLE warehouse_ops.operation_outbox ENABLE ROW LEVEL SECURITY;
ALTER TABLE warehouse_ops.operation_outbox FORCE ROW LEVEL SECURITY;
CREATE POLICY operation_outbox_tenant_isolation ON warehouse_ops.operation_outbox
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE warehouse_ops.operation_outbox_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE warehouse_ops.operation_outbox_attempts FORCE ROW LEVEL SECURITY;
CREATE POLICY operation_outbox_attempts_tenant_isolation ON warehouse_ops.operation_outbox_attempts
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
INSERT INTO identity.permissions(code,description) VALUES
 ('warehouse.operations.reconcile','Review warehouse operation outbox, retry and dead-letter records')
ON CONFLICT(code) DO NOTHING;
INSERT INTO identity.role_permissions(role_id,permission_id)
 SELECT r.id,p.id FROM identity.roles r CROSS JOIN identity.permissions p
 WHERE r.code='tenant-owner' AND p.code IN
  ('warehouse.zone.manage','warehouse.receipt.manage','warehouse.putaway.manage','warehouse.picking.manage',
   'warehouse.dispatch.manage','warehouse.transfer.manage','warehouse.transfer.receive','warehouse.transfer.audit',
   'warehouse.receipt.inspect','warehouse.operations.reconcile')
ON CONFLICT(role_id,permission_id) DO NOTHING;
COMMIT;
