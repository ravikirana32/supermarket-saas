BEGIN;
CREATE TABLE inventory.stock_cost_layers(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,warehouse_id UUID NOT NULL,location_id UUID NOT NULL,variant_id UUID NOT NULL,
 source_type VARCHAR(32) NOT NULL CHECK(source_type IN ('grn','transfer','opening_balance','manual','supplier_invoice','landed_cost','return')),
 source_id VARCHAR(160) NOT NULL,received_quantity NUMERIC(18,3) NOT NULL CHECK(received_quantity>0),
 remaining_quantity NUMERIC(18,3) NOT NULL CHECK(remaining_quantity>=0 AND remaining_quantity<=received_quantity),
 unit_cost_minor BIGINT NOT NULL CHECK(unit_cost_minor>=0),currency_code CHAR(3) NOT NULL,received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 created_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(warehouse_id,tenant_id) REFERENCES store.warehouses(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(location_id,tenant_id) REFERENCES inventory.stock_locations(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(location_id,tenant_id,warehouse_id) REFERENCES inventory.stock_locations(id,tenant_id,warehouse_id) ON DELETE RESTRICT,
 FOREIGN KEY(variant_id,tenant_id) REFERENCES catalogue.product_variants(id,tenant_id) ON DELETE RESTRICT,UNIQUE(id,tenant_id));
CREATE UNIQUE INDEX stock_cost_layer_source_uq ON inventory.stock_cost_layers(tenant_id,source_type,source_id,location_id,variant_id);
CREATE INDEX stock_cost_layer_fifo_idx ON inventory.stock_cost_layers(tenant_id,warehouse_id,location_id,variant_id,received_at,id) WHERE remaining_quantity>0;
CREATE TABLE inventory.stock_cost_consumptions(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,stock_movement_id UUID NOT NULL,cost_layer_id UUID,
 quantity NUMERIC(18,3) NOT NULL CHECK(quantity>0),unit_cost_minor BIGINT,extended_cost_minor BIGINT,costed BOOLEAN NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),FOREIGN KEY(stock_movement_id) REFERENCES inventory.stock_movements(id) ON DELETE RESTRICT,
 FOREIGN KEY(cost_layer_id,tenant_id) REFERENCES inventory.stock_cost_layers(id,tenant_id) ON DELETE RESTRICT,UNIQUE(id,tenant_id),
 CHECK((costed AND cost_layer_id IS NOT NULL AND unit_cost_minor IS NOT NULL AND extended_cost_minor IS NOT NULL)
 OR (NOT costed AND cost_layer_id IS NULL AND unit_cost_minor IS NULL AND extended_cost_minor IS NULL)));
CREATE INDEX stock_cost_consumptions_movement_idx ON inventory.stock_cost_consumptions(tenant_id,stock_movement_id);
CREATE FUNCTION inventory.guard_stock_cost_layer_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'STOCK_COST_LAYER_DELETE_FORBIDDEN'; END IF;
 IF NEW.id IS DISTINCT FROM OLD.id OR NEW.tenant_id IS DISTINCT FROM OLD.tenant_id OR NEW.warehouse_id IS DISTINCT FROM OLD.warehouse_id
 OR NEW.location_id IS DISTINCT FROM OLD.location_id OR NEW.variant_id IS DISTINCT FROM OLD.variant_id OR NEW.source_type IS DISTINCT FROM OLD.source_type
 OR NEW.source_id IS DISTINCT FROM OLD.source_id OR NEW.received_quantity IS DISTINCT FROM OLD.received_quantity
 OR NEW.unit_cost_minor IS DISTINCT FROM OLD.unit_cost_minor OR NEW.currency_code IS DISTINCT FROM OLD.currency_code
 OR NEW.received_at IS DISTINCT FROM OLD.received_at OR NEW.created_by IS DISTINCT FROM OLD.created_by
 OR NEW.created_at IS DISTINCT FROM OLD.created_at OR NEW.remaining_quantity>OLD.remaining_quantity
 THEN RAISE EXCEPTION 'STOCK_COST_LAYER_IDENTITY_IMMUTABLE'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER stock_cost_layers_guard BEFORE UPDATE OR DELETE ON inventory.stock_cost_layers FOR EACH ROW EXECUTE FUNCTION inventory.guard_stock_cost_layer_mutation();
CREATE FUNCTION inventory.reject_stock_cost_consumption_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'STOCK_COST_CONSUMPTIONS_APPEND_ONLY'; END $$;
CREATE TRIGGER stock_cost_consumptions_append_only BEFORE UPDATE OR DELETE ON inventory.stock_cost_consumptions FOR EACH ROW EXECUTE FUNCTION inventory.reject_stock_cost_consumption_mutation();
CREATE FUNCTION inventory.capture_stock_cost_layers() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE po_price NUMERIC(18,4); po_currency CHAR(3); remaining NUMERIC(18,3); take_qty NUMERIC(18,3); extended BIGINT; layer RECORD;
 source_movement UUID; costed_qty NUMERIC(18,3); total_cost NUMERIC(24,0); currency CHAR(3); currency_count INTEGER;
BEGIN
 IF NEW.movement_type='receipt' AND NEW.reference_type='grn_line' THEN
  SELECT pol.unit_price,po.currency_code INTO po_price,po_currency FROM warehouse_ops.receipt_lines rl
   JOIN warehouse_ops.receipts r ON r.id=rl.receipt_id AND r.tenant_id=rl.tenant_id
   JOIN procurement.purchase_order_lines pol ON pol.id=rl.purchase_order_line_id AND pol.tenant_id=rl.tenant_id
   JOIN procurement.purchase_orders po ON po.id=r.purchase_order_id AND po.tenant_id=r.tenant_id
   WHERE rl.tenant_id=NEW.tenant_id AND rl.id::text=NEW.reference_id AND pol.variant_id=NEW.variant_id;
  IF po_price IS NOT NULL AND po_currency IS NOT NULL THEN
   IF NEW.batch_id IS NOT NULL THEN
    INSERT INTO inventory.batch_cost_layers(tenant_id,batch_id,warehouse_id,location_id,variant_id,source_type,source_id,received_quantity,remaining_quantity,unit_cost_minor,currency_code,created_by)
    VALUES(NEW.tenant_id,NEW.batch_id,NEW.warehouse_id,NEW.location_id,NEW.variant_id,'grn',NEW.id::text,abs(NEW.quantity_delta),abs(NEW.quantity_delta),round(po_price*100)::bigint,po_currency,NEW.actor_user_id) ON CONFLICT DO NOTHING;
   ELSE
    INSERT INTO inventory.stock_cost_layers(tenant_id,warehouse_id,location_id,variant_id,source_type,source_id,received_quantity,remaining_quantity,unit_cost_minor,currency_code,created_by)
    VALUES(NEW.tenant_id,NEW.warehouse_id,NEW.location_id,NEW.variant_id,'grn',NEW.id::text,abs(NEW.quantity_delta),abs(NEW.quantity_delta),round(po_price*100)::bigint,po_currency,NEW.actor_user_id) ON CONFLICT DO NOTHING;
   END IF;
  END IF;
  RETURN NEW;
 END IF;
 IF NEW.batch_id IS NOT NULL THEN RETURN NEW; END IF;
 IF NEW.movement_type='transfer_in' THEN
  SELECT id INTO source_movement FROM inventory.stock_movements WHERE tenant_id=NEW.tenant_id AND variant_id=NEW.variant_id
   AND movement_type='transfer_out' AND request_fingerprint=NEW.request_fingerprint AND location_id<>NEW.location_id ORDER BY occurred_at DESC LIMIT 1;
  IF source_movement IS NOT NULL THEN
   SELECT COALESCE(SUM(c.quantity),0),COALESCE(SUM(c.extended_cost_minor),0),MIN(l.currency_code),COUNT(DISTINCT l.currency_code)
    INTO costed_qty,total_cost,currency,currency_count FROM inventory.stock_cost_consumptions c
    JOIN inventory.stock_cost_layers l ON l.id=c.cost_layer_id AND l.tenant_id=c.tenant_id
    WHERE c.tenant_id=NEW.tenant_id AND c.stock_movement_id=source_movement AND c.costed;
   IF costed_qty>0 AND currency IS NOT NULL AND currency_count=1 THEN
    INSERT INTO inventory.stock_cost_layers(tenant_id,warehouse_id,location_id,variant_id,source_type,source_id,received_quantity,remaining_quantity,unit_cost_minor,currency_code,created_by)
    VALUES(NEW.tenant_id,NEW.warehouse_id,NEW.location_id,NEW.variant_id,'transfer',source_movement::text,costed_qty,costed_qty,round(total_cost/costed_qty)::bigint,currency,NEW.actor_user_id) ON CONFLICT DO NOTHING;
   END IF;
  END IF;
  RETURN NEW;
 END IF;
 IF NEW.movement_type NOT IN ('issue','write_off','transfer_out') OR NEW.quantity_delta>=0 THEN RETURN NEW; END IF;
 remaining:=abs(NEW.quantity_delta);
 FOR layer IN SELECT id,remaining_quantity,unit_cost_minor FROM inventory.stock_cost_layers WHERE tenant_id=NEW.tenant_id
  AND warehouse_id=NEW.warehouse_id AND location_id=NEW.location_id AND variant_id=NEW.variant_id AND remaining_quantity>0
  ORDER BY received_at,id FOR UPDATE LOOP
  EXIT WHEN remaining<=0; take_qty:=LEAST(remaining,layer.remaining_quantity); extended:=round(take_qty*layer.unit_cost_minor)::bigint;
  UPDATE inventory.stock_cost_layers SET remaining_quantity=remaining_quantity-take_qty WHERE tenant_id=NEW.tenant_id AND id=layer.id;
  INSERT INTO inventory.stock_cost_consumptions(tenant_id,stock_movement_id,cost_layer_id,quantity,unit_cost_minor,extended_cost_minor,costed)
   VALUES(NEW.tenant_id,NEW.id,layer.id,take_qty,layer.unit_cost_minor,extended,true);
  remaining:=remaining-take_qty;
 END LOOP;
 IF remaining>0 THEN INSERT INTO inventory.stock_cost_consumptions(tenant_id,stock_movement_id,cost_layer_id,quantity,unit_cost_minor,extended_cost_minor,costed)
  VALUES(NEW.tenant_id,NEW.id,NULL,remaining,NULL,NULL,false); END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER stock_movement_inventory_costing AFTER INSERT ON inventory.stock_movements FOR EACH ROW EXECUTE FUNCTION inventory.capture_stock_cost_layers();
ALTER TABLE inventory.stock_cost_layers ENABLE ROW LEVEL SECURITY; ALTER TABLE inventory.stock_cost_layers FORCE ROW LEVEL SECURITY;
CREATE POLICY stock_cost_layers_tenant_policy ON inventory.stock_cost_layers USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE inventory.stock_cost_consumptions ENABLE ROW LEVEL SECURITY; ALTER TABLE inventory.stock_cost_consumptions FORCE ROW LEVEL SECURITY;
CREATE POLICY stock_cost_consumptions_tenant_policy ON inventory.stock_cost_consumptions USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
COMMIT;