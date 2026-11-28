BEGIN;

-- Batch-specific reservation and pick execution.
ALTER TABLE inventory.variant_batch_policies ADD COLUMN IF NOT EXISTS serial_tracking BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE inventory.stock_reservations ADD COLUMN IF NOT EXISTS batch_id UUID;
ALTER TABLE inventory.adjustment_requests ADD COLUMN IF NOT EXISTS batch_id UUID;
ALTER TABLE inventory.adjustment_requests ADD CONSTRAINT adjustment_requests_batch_fk
 FOREIGN KEY(batch_id,tenant_id) REFERENCES inventory.batches(id,tenant_id) ON DELETE RESTRICT;
ALTER TABLE billing.adjustment_lines ADD COLUMN IF NOT EXISTS batch_id UUID;
ALTER TABLE billing.adjustment_lines ADD CONSTRAINT billing_adjustment_lines_batch_fk
 FOREIGN KEY(batch_id,tenant_id) REFERENCES inventory.batches(id,tenant_id) ON DELETE RESTRICT;
ALTER TABLE inventory.stock_reservations ADD CONSTRAINT stock_reservations_batch_fk
 FOREIGN KEY(batch_id,tenant_id) REFERENCES inventory.batches(id,tenant_id) ON DELETE RESTRICT;
ALTER TABLE inventory.stock_movements DROP CONSTRAINT IF EXISTS stock_movements_movement_type_check;
ALTER TABLE inventory.stock_movements ADD CONSTRAINT stock_movements_movement_type_check
 CHECK (movement_type IN ('receipt','issue','adjustment','transfer_in','transfer_out','reserve','release','damage','quarantine','write_off','quarantine_release'));
ALTER TABLE inventory.stock_reservations ADD CONSTRAINT stock_reservations_id_tenant_uq UNIQUE(id,tenant_id);
CREATE INDEX stock_reservations_reference_active_idx ON inventory.stock_reservations(tenant_id,reference_type,reference_id,status) WHERE status='active';
CREATE TABLE warehouse_ops.pick_task_requests(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE RESTRICT,
 idempotency_key VARCHAR(80) NOT NULL,request_fingerprint CHAR(64) NOT NULL,response JSONB NOT NULL,created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,idempotency_key),UNIQUE(id,tenant_id)
);
ALTER TABLE warehouse_ops.pick_tasks ADD COLUMN IF NOT EXISTS batch_id UUID;
ALTER TABLE warehouse_ops.pick_tasks ADD COLUMN IF NOT EXISTS reservation_id UUID;
ALTER TABLE warehouse_ops.pick_tasks ADD CONSTRAINT pick_tasks_reservation_fk
 FOREIGN KEY(reservation_id,tenant_id) REFERENCES inventory.stock_reservations(id,tenant_id) ON DELETE RESTRICT;
CREATE UNIQUE INDEX pick_tasks_reservation_uq ON warehouse_ops.pick_tasks(tenant_id,reservation_id) WHERE reservation_id IS NOT NULL;
ALTER TABLE warehouse_ops.pick_tasks ADD CONSTRAINT pick_tasks_batch_fk
 FOREIGN KEY(batch_id,tenant_id) REFERENCES inventory.batches(id,tenant_id) ON DELETE RESTRICT;
DROP INDEX IF EXISTS inventory.stock_reservations_bill_variant_uq;
CREATE INDEX IF NOT EXISTS stock_reservations_bill_batch_active_idx
 ON inventory.stock_reservations(tenant_id,reference_id,location_id,variant_id,batch_id)
 WHERE reference_type='bill' AND status='active';
CREATE INDEX IF NOT EXISTS stock_reservations_batch_active_idx
 ON inventory.stock_reservations(tenant_id,batch_id,status) WHERE batch_id IS NOT NULL AND status='active';

-- Append-only FIFO cost layers. Receipts can be costed after supplier invoice/landed cost is known.
CREATE FUNCTION warehouse_ops.reject_pick_task_request_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'pick_task_request_is_immutable'; END $$;
CREATE TRIGGER pick_task_requests_immutable BEFORE UPDATE OR DELETE ON warehouse_ops.pick_task_requests
 FOR EACH ROW EXECUTE FUNCTION warehouse_ops.reject_pick_task_request_mutation();

CREATE TABLE inventory.batch_cost_layers(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id UUID NOT NULL, batch_id UUID NOT NULL,
 warehouse_id UUID NOT NULL, location_id UUID NOT NULL, variant_id UUID NOT NULL,
 source_type VARCHAR(32) NOT NULL CHECK(source_type IN ('grn','supplier_invoice','landed_cost','opening_balance','manual','transfer','return')),
 source_id VARCHAR(120), received_quantity NUMERIC(18,3) NOT NULL CHECK(received_quantity>0),
 remaining_quantity NUMERIC(18,3) NOT NULL CHECK(remaining_quantity>=0 AND remaining_quantity<=received_quantity),
 unit_cost_minor BIGINT NOT NULL CHECK(unit_cost_minor>=0), currency_code CHAR(3) NOT NULL,
 received_at TIMESTAMPTZ NOT NULL DEFAULT now(), created_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(batch_id,tenant_id) REFERENCES inventory.batches(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(warehouse_id,tenant_id) REFERENCES store.warehouses(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(location_id,tenant_id) REFERENCES inventory.stock_locations(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(location_id,tenant_id,warehouse_id) REFERENCES inventory.stock_locations(id,tenant_id,warehouse_id) ON DELETE RESTRICT,
 FOREIGN KEY(variant_id,tenant_id) REFERENCES catalogue.product_variants(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(id,tenant_id)
);
CREATE TABLE inventory.batch_reservation_requests(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id UUID NOT NULL,
 idempotency_key VARCHAR(120) NOT NULL, request_fingerprint CHAR(64) NOT NULL,
 response JSONB NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,idempotency_key)
);
CREATE INDEX batch_reservation_requests_created_idx ON inventory.batch_reservation_requests(tenant_id,created_at DESC);
CREATE FUNCTION inventory.reject_batch_reservation_request_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'batch_reservation_request_is_immutable'; END $$;
CREATE TRIGGER batch_reservation_requests_immutable BEFORE UPDATE OR DELETE ON inventory.batch_reservation_requests
 FOR EACH ROW EXECUTE FUNCTION inventory.reject_batch_reservation_request_mutation();
CREATE INDEX batch_cost_layers_fifo_idx ON inventory.batch_cost_layers(tenant_id,batch_id,warehouse_id,location_id,received_at,id) WHERE remaining_quantity>0;
CREATE UNIQUE INDEX batch_cost_layer_source_uq ON inventory.batch_cost_layers(tenant_id,batch_id,source_type,source_id)
 WHERE source_id IS NOT NULL;
CREATE TABLE inventory.batch_cost_consumptions(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id UUID NOT NULL, batch_id UUID NOT NULL,
 stock_movement_id UUID NOT NULL, cost_layer_id UUID, quantity NUMERIC(18,3) NOT NULL CHECK(quantity>0),
 unit_cost_minor BIGINT, extended_cost_minor BIGINT, costed BOOLEAN NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(batch_id,tenant_id) REFERENCES inventory.batches(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(stock_movement_id) REFERENCES inventory.stock_movements(id) ON DELETE RESTRICT,
 FOREIGN KEY(cost_layer_id,tenant_id) REFERENCES inventory.batch_cost_layers(id,tenant_id) ON DELETE RESTRICT,
 CHECK((costed AND cost_layer_id IS NOT NULL AND unit_cost_minor IS NOT NULL AND extended_cost_minor IS NOT NULL)
    OR (NOT costed AND cost_layer_id IS NULL AND unit_cost_minor IS NULL AND extended_cost_minor IS NULL))
);
CREATE INDEX batch_cost_consumptions_movement_idx ON inventory.batch_cost_consumptions(tenant_id,stock_movement_id);
CREATE OR REPLACE FUNCTION inventory.consume_batch_cost_layers() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE layer RECORD; remaining NUMERIC(18,3); take_qty NUMERIC(18,3); extended BIGINT;
 source_movement UUID; costed_qty NUMERIC(18,3); total_cost NUMERIC(24,0); currency CHAR(3); unit_cost BIGINT; currency_count INTEGER;
 original_bill UUID; original_line INTEGER; original_qty NUMERIC(18,3); returned_costed NUMERIC(18,3);
BEGIN
 IF NEW.batch_id IS NULL THEN RETURN NEW; END IF;
 IF NEW.movement_type='receipt' AND NEW.reference_type='bill_adjustment' THEN
  SELECT a.original_bill_id,bl.line_number INTO original_bill,original_line
   FROM billing.bill_adjustments a JOIN billing.adjustment_lines al ON al.adjustment_id=a.id AND al.tenant_id=a.tenant_id
   JOIN billing.bill_lines bl ON bl.id=al.original_bill_line_id AND bl.tenant_id=al.tenant_id
   WHERE a.tenant_id=NEW.tenant_id AND a.id::text=NEW.reference_id AND al.batch_id=NEW.batch_id
    AND al.variant_id=NEW.variant_id AND al.quantity=abs(NEW.quantity_delta)
   ORDER BY al.id LIMIT 1;
  IF original_bill IS NOT NULL THEN
   SELECT m.id,abs(m.quantity_delta),COALESCE(SUM(c.quantity) FILTER(WHERE c.costed),0),
    COALESCE(SUM(c.extended_cost_minor) FILTER(WHERE c.costed),0),MIN(l.currency_code),COUNT(DISTINCT l.currency_code)
    INTO source_movement,original_qty,costed_qty,total_cost,currency,currency_count
    FROM inventory.stock_movements m LEFT JOIN inventory.batch_cost_consumptions c
     ON c.stock_movement_id=m.id AND c.tenant_id=m.tenant_id
    LEFT JOIN inventory.batch_cost_layers l ON l.id=c.cost_layer_id AND l.tenant_id=c.tenant_id
    WHERE m.tenant_id=NEW.tenant_id AND m.reference_type='bill' AND m.reference_id=original_bill::text
     AND m.batch_id=NEW.batch_id AND m.movement_type='issue'
     AND m.idempotency_key LIKE ('bill:'||original_bill::text||':line:'||original_line::text||'%')
    GROUP BY m.id,m.quantity_delta ORDER BY m.id LIMIT 1;
   IF source_movement IS NOT NULL AND costed_qty>0 AND original_qty>0 AND currency IS NOT NULL AND currency_count=1 THEN
    returned_costed := LEAST(abs(NEW.quantity_delta),round(abs(NEW.quantity_delta)*costed_qty/original_qty,3));
    IF returned_costed>0 THEN
     unit_cost := round(total_cost/costed_qty)::bigint;
     INSERT INTO inventory.batch_cost_layers(tenant_id,batch_id,warehouse_id,location_id,variant_id,source_type,source_id,
      received_quantity,remaining_quantity,unit_cost_minor,currency_code,created_by)
     VALUES(NEW.tenant_id,NEW.batch_id,NEW.warehouse_id,NEW.location_id,NEW.variant_id,'return',NEW.id::text,
      returned_costed,returned_costed,unit_cost,currency,NEW.actor_user_id) ON CONFLICT DO NOTHING;
    END IF;
   END IF;
  END IF;
  RETURN NEW;
 END IF;
 IF NEW.movement_type='transfer_in' THEN
  SELECT m.id INTO source_movement FROM inventory.stock_movements m
   WHERE m.tenant_id=NEW.tenant_id AND m.batch_id=NEW.batch_id AND m.movement_type='transfer_out'
    AND m.request_fingerprint=NEW.request_fingerprint AND m.location_id<>NEW.location_id
   ORDER BY m.occurred_at DESC LIMIT 1;
  IF source_movement IS NOT NULL THEN
   SELECT COALESCE(SUM(c.quantity) FILTER(WHERE c.costed),0),COALESCE(SUM(c.extended_cost_minor) FILTER(WHERE c.costed),0),
    MIN(l.currency_code),COUNT(DISTINCT l.currency_code)
    INTO costed_qty,total_cost,currency,currency_count
    FROM inventory.batch_cost_consumptions c LEFT JOIN inventory.batch_cost_layers l
     ON l.id=c.cost_layer_id AND l.tenant_id=c.tenant_id
    WHERE c.tenant_id=NEW.tenant_id AND c.stock_movement_id=source_movement;
   IF costed_qty>0 AND currency IS NOT NULL AND currency_count=1 THEN
    unit_cost := round(total_cost/costed_qty)::bigint;
    INSERT INTO inventory.batch_cost_layers(tenant_id,batch_id,warehouse_id,location_id,variant_id,source_type,source_id,
     received_quantity,remaining_quantity,unit_cost_minor,currency_code,created_by)
    VALUES(NEW.tenant_id,NEW.batch_id,NEW.warehouse_id,NEW.location_id,NEW.variant_id,'transfer',source_movement::text,
     costed_qty,costed_qty,unit_cost,currency,NEW.actor_user_id)
    ON CONFLICT DO NOTHING;
   END IF;
  END IF;
  RETURN NEW;
 END IF;
 IF NEW.movement_type NOT IN ('issue','write_off','transfer_out') OR NEW.quantity_delta>=0 THEN RETURN NEW; END IF;
 remaining := abs(NEW.quantity_delta);
 FOR layer IN SELECT id,remaining_quantity,unit_cost_minor FROM inventory.batch_cost_layers
   WHERE tenant_id=NEW.tenant_id AND batch_id=NEW.batch_id AND warehouse_id=NEW.warehouse_id
    AND location_id=NEW.location_id AND remaining_quantity>0
   ORDER BY received_at,id FOR UPDATE LOOP
  EXIT WHEN remaining<=0;
  take_qty := LEAST(remaining,layer.remaining_quantity);
  extended := round(take_qty * layer.unit_cost_minor)::bigint;
  UPDATE inventory.batch_cost_layers SET remaining_quantity=remaining_quantity-take_qty WHERE id=layer.id AND tenant_id=NEW.tenant_id;
  INSERT INTO inventory.batch_cost_consumptions(tenant_id,batch_id,stock_movement_id,cost_layer_id,quantity,unit_cost_minor,extended_cost_minor,costed)
   VALUES(NEW.tenant_id,NEW.batch_id,NEW.id,layer.id,take_qty,layer.unit_cost_minor,extended,true);
  remaining := remaining-take_qty;
 END LOOP;
 IF remaining>0 THEN
  INSERT INTO inventory.batch_cost_consumptions(tenant_id,batch_id,stock_movement_id,cost_layer_id,quantity,unit_cost_minor,extended_cost_minor,costed)
   VALUES(NEW.tenant_id,NEW.batch_id,NEW.id,NULL,remaining,NULL,NULL,false);
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER stock_movement_batch_cost_consume AFTER INSERT ON inventory.stock_movements
 FOR EACH ROW EXECUTE FUNCTION inventory.consume_batch_cost_layers();
CREATE OR REPLACE FUNCTION inventory.reject_batch_cost_consumption_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'batch_cost_consumptions_are_append_only'; END $$;
CREATE TRIGGER batch_cost_consumptions_append_only BEFORE UPDATE OR DELETE ON inventory.batch_cost_consumptions
 FOR EACH ROW EXECUTE FUNCTION inventory.reject_batch_cost_consumption_mutation();

-- Recall case, affected sale references and operator action history.
CREATE TABLE inventory.batch_recall_cases(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id UUID NOT NULL, batch_id UUID NOT NULL,
 recall_number VARCHAR(80) NOT NULL, severity VARCHAR(16) NOT NULL CHECK(severity IN ('low','medium','high','critical')),
 reason VARCHAR(1000) NOT NULL, status VARCHAR(16) NOT NULL DEFAULT 'open' CHECK(status IN ('open','in_progress','closed')),
 idempotency_key VARCHAR(120) NOT NULL, request_fingerprint CHAR(64) NOT NULL,
 initiated_by UUID REFERENCES identity.users(id) ON DELETE SET NULL, initiated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 closed_at TIMESTAMPTZ,
 FOREIGN KEY(batch_id,tenant_id) REFERENCES inventory.batches(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,recall_number), UNIQUE(tenant_id,idempotency_key), UNIQUE(id,tenant_id)
);
CREATE TABLE inventory.batch_recall_impacts(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id UUID NOT NULL, recall_id UUID NOT NULL,
 stock_movement_id UUID NOT NULL, reference_type VARCHAR(40), reference_id VARCHAR(120),
 order_id UUID, bill_id UUID, customer_id UUID, quantity NUMERIC(18,3) NOT NULL,
 notification_status VARCHAR(16) NOT NULL DEFAULT 'pending' CHECK(notification_status IN ('pending','queued','not_applicable','failed')),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(recall_id,tenant_id) REFERENCES inventory.batch_recall_cases(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(order_id,tenant_id) REFERENCES commerce.orders(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(bill_id,tenant_id) REFERENCES billing.bills(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(customer_id,tenant_id) REFERENCES commerce.customers(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(stock_movement_id) REFERENCES inventory.stock_movements(id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,recall_id,stock_movement_id)
);
CREATE TABLE inventory.batch_recall_actions(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id UUID NOT NULL, recall_id UUID NOT NULL,
 action_type VARCHAR(32) NOT NULL CHECK(action_type IN ('customer_notification_queued','order_flagged','store_alerted','stock_quarantined','case_closed')),
 reference_type VARCHAR(40), reference_id VARCHAR(120), details JSONB NOT NULL DEFAULT '{}'::jsonb,
 actor_user_id UUID REFERENCES identity.users(id) ON DELETE SET NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(recall_id,tenant_id) REFERENCES inventory.batch_recall_cases(id,tenant_id) ON DELETE RESTRICT
);
CREATE OR REPLACE FUNCTION inventory.reject_batch_recall_history_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'batch_recall_history_is_append_only'; END $$;
CREATE TRIGGER batch_recall_impacts_append_only BEFORE UPDATE OR DELETE ON inventory.batch_recall_impacts
 FOR EACH ROW EXECUTE FUNCTION inventory.reject_batch_recall_history_mutation();
CREATE TRIGGER batch_recall_actions_append_only BEFORE UPDATE OR DELETE ON inventory.batch_recall_actions
 FOR EACH ROW EXECUTE FUNCTION inventory.reject_batch_recall_history_mutation();

-- Store/warehouse expiry alert policy and durable deduplicated alert events.
CREATE TABLE inventory.batch_expiry_alert_policies(
 tenant_id UUID NOT NULL, warehouse_id UUID NOT NULL, enabled BOOLEAN NOT NULL DEFAULT true,
 alert_days INTEGER NOT NULL DEFAULT 30 CHECK(alert_days BETWEEN 0 AND 3650),
 repeat_after_days INTEGER NOT NULL DEFAULT 7 CHECK(repeat_after_days BETWEEN 1 AND 365),
 updated_by UUID REFERENCES identity.users(id) ON DELETE SET NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 PRIMARY KEY(tenant_id,warehouse_id),
 FOREIGN KEY(warehouse_id,tenant_id) REFERENCES store.warehouses(id,tenant_id) ON DELETE CASCADE
);
CREATE TABLE inventory.batch_expiry_alert_events(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id UUID NOT NULL, batch_id UUID NOT NULL,
 warehouse_id UUID NOT NULL, alert_date DATE NOT NULL, days_to_expiry INTEGER NOT NULL,
 available_quantity NUMERIC(18,3) NOT NULL CHECK(available_quantity>=0), status VARCHAR(16) NOT NULL DEFAULT 'queued'
  CHECK(status IN ('queued','failed')),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(), queued_at TIMESTAMPTZ,
 FOREIGN KEY(batch_id,tenant_id) REFERENCES inventory.batches(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(warehouse_id,tenant_id) REFERENCES store.warehouses(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,batch_id,warehouse_id,alert_date)
);

-- Serial tracking for individually identifiable units where the product policy requires it.
CREATE TABLE inventory.serial_units(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id UUID NOT NULL, variant_id UUID NOT NULL,
 batch_id UUID, serial_number VARCHAR(160) NOT NULL,
 status VARCHAR(16) NOT NULL DEFAULT 'available' CHECK(status IN ('available','reserved','sold','returned','quarantined','recalled','written_off')),
 warehouse_id UUID, location_id UUID, reference_type VARCHAR(40), reference_id VARCHAR(120),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(variant_id,tenant_id) REFERENCES catalogue.product_variants(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(batch_id,tenant_id) REFERENCES inventory.batches(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(warehouse_id,tenant_id) REFERENCES store.warehouses(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(location_id,tenant_id) REFERENCES inventory.stock_locations(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(location_id,tenant_id,warehouse_id) REFERENCES inventory.stock_locations(id,tenant_id,warehouse_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,variant_id,serial_number), UNIQUE(id,tenant_id),
 CHECK((warehouse_id IS NULL AND location_id IS NULL) OR (warehouse_id IS NOT NULL AND location_id IS NOT NULL))
);
CREATE INDEX serial_units_batch_idx ON inventory.serial_units(tenant_id,batch_id,status);
CREATE TABLE inventory.serial_unit_events(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id UUID NOT NULL, serial_unit_id UUID NOT NULL,
 from_status VARCHAR(16), to_status VARCHAR(16) NOT NULL,
 reference_type VARCHAR(40), reference_id VARCHAR(120), reason VARCHAR(500),
 idempotency_key VARCHAR(120) NOT NULL, request_fingerprint CHAR(64) NOT NULL,
 actor_user_id UUID REFERENCES identity.users(id) ON DELETE SET NULL, occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(serial_unit_id,tenant_id) REFERENCES inventory.serial_units(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,idempotency_key)
);
CREATE OR REPLACE FUNCTION inventory.reject_serial_unit_event_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'serial_unit_events_are_append_only'; END $$;
CREATE TRIGGER serial_unit_events_append_only BEFORE UPDATE OR DELETE ON inventory.serial_unit_events
 FOR EACH ROW EXECUTE FUNCTION inventory.reject_serial_unit_event_mutation();

DO $$ DECLARE t TEXT; BEGIN
 FOREACH t IN ARRAY ARRAY['batch_reservation_requests','batch_cost_layers','batch_cost_consumptions','batch_recall_cases','batch_recall_impacts',
  'batch_recall_actions','batch_expiry_alert_policies','batch_expiry_alert_events','serial_units','serial_unit_events'] LOOP
  EXECUTE format('ALTER TABLE inventory.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE inventory.%I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('CREATE POLICY %I ON inventory.%I USING(tenant_id=NULLIF(current_setting(''app.tenant_id'',true),'''')::uuid) WITH CHECK(tenant_id=NULLIF(current_setting(''app.tenant_id'',true),'''')::uuid)',t||'_tenant_isolation',t);
 END LOOP;
END $$;
ALTER TABLE warehouse_ops.pick_task_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE warehouse_ops.pick_task_requests FORCE ROW LEVEL SECURITY;
CREATE POLICY pick_task_requests_tenant_isolation ON warehouse_ops.pick_task_requests
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
INSERT INTO identity.permissions(code,description) VALUES
 ('inventory.batch.reserve','Reserve batch stock using FEFO allocation'),
 ('inventory.batch.recall','Initiate and manage batch recalls and affected-customer actions'),
 ('inventory.batch.cost.manage','Record and review batch cost layers'),
 ('inventory.batch.serial.manage','Manage serialized inventory units'),
 ('inventory.batch.alert.manage','Manage warehouse expiry alert policies')
ON CONFLICT(code) DO NOTHING;
INSERT INTO identity.role_permissions(role_id,permission_id)
 SELECT r.id,p.id FROM identity.roles r CROSS JOIN identity.permissions p
 WHERE r.code='tenant-owner' AND p.code IN ('inventory.batch.reserve','inventory.batch.recall',
  'inventory.batch.cost.manage','inventory.batch.serial.manage','inventory.batch.alert.manage')
ON CONFLICT(role_id,permission_id) DO NOTHING;
COMMIT;
