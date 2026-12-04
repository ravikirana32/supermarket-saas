BEGIN;
CREATE FUNCTION inventory.refresh_moving_average_cost_position_p404(p_tenant UUID,p_warehouse UUID,p_location UUID,p_variant UUID)
RETURNS VOID LANGUAGE plpgsql AS $$
DECLARE stock_qty NUMERIC(18,3);store_currency CHAR(3);rec RECORD;coverage VARCHAR(24);average_cost BIGINT;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended(p_tenant::text||':'||p_warehouse::text||':'||p_location::text||':'||p_variant::text,0));
 SELECT COALESCE(SUM(on_hand),0)::numeric(18,3) INTO stock_qty FROM inventory.stock_balances
  WHERE tenant_id=p_tenant AND warehouse_id=p_warehouse AND location_id=p_location AND variant_id=p_variant;
 stock_qty:=COALESCE(stock_qty,0);
 SELECT s.currency_code INTO store_currency FROM store.warehouses w JOIN store.stores s ON s.id=w.store_id AND s.tenant_id=w.tenant_id
  WHERE w.tenant_id=p_tenant AND w.id=p_warehouse;
 DELETE FROM inventory.moving_average_cost_balances WHERE tenant_id=p_tenant AND warehouse_id=p_warehouse AND location_id=p_location AND variant_id=p_variant;
 FOR rec IN
  WITH layers AS(
   SELECT id,tenant_id,warehouse_id,location_id,variant_id,currency_code,remaining_quantity,unit_cost_minor,'stock'::text layer_type
    FROM inventory.stock_cost_layers WHERE tenant_id=p_tenant AND warehouse_id=p_warehouse AND location_id=p_location AND variant_id=p_variant AND remaining_quantity>0
   UNION ALL
   SELECT id,tenant_id,warehouse_id,location_id,variant_id,currency_code,remaining_quantity,unit_cost_minor,'batch'::text
    FROM inventory.batch_cost_layers WHERE tenant_id=p_tenant AND warehouse_id=p_warehouse AND location_id=p_location AND variant_id=p_variant AND remaining_quantity>0
  ),adjustments AS(
   SELECT 'stock'::text layer_type,stock_cost_layer_id layer_id,SUM(remaining_value_minor)::numeric(24,0) amount
    FROM inventory.cost_layer_adjustments WHERE tenant_id=p_tenant AND stock_cost_layer_id IS NOT NULL GROUP BY stock_cost_layer_id
   UNION ALL
   SELECT 'batch'::text,batch_cost_layer_id,SUM(remaining_value_minor)::numeric(24,0)
    FROM inventory.cost_layer_adjustments WHERE tenant_id=p_tenant AND batch_cost_layer_id IS NOT NULL GROUP BY batch_cost_layer_id
  ),totals AS(
   SELECT l.currency_code,SUM(l.remaining_quantity)::numeric(18,3) costed_quantity,
    (SUM(l.remaining_quantity*l.unit_cost_minor)+SUM(COALESCE(a.amount,0)))::numeric(24,0) value_minor
   FROM layers l LEFT JOIN adjustments a ON a.layer_type=l.layer_type AND a.layer_id=l.id GROUP BY l.currency_code
  )
  SELECT currency_code,costed_quantity,value_minor,COUNT(*) OVER() currency_count FROM totals
 LOOP
  IF rec.value_minor<0 THEN RAISE EXCEPTION 'MOVING_AVERAGE_INVENTORY_VALUE_NEGATIVE'; END IF;
  IF rec.currency_count>1 THEN coverage:='mixed_currency';
  ELSIF rec.costed_quantity=stock_qty THEN coverage:='complete';
  ELSIF rec.costed_quantity<stock_qty THEN coverage:='partial';
  ELSE coverage:='overallocated'; END IF;
  average_cost:=CASE WHEN rec.costed_quantity>0 THEN round(rec.value_minor*1000/rec.costed_quantity)::bigint ELSE 0 END;
  INSERT INTO inventory.moving_average_cost_balances(tenant_id,warehouse_id,location_id,variant_id,currency_code,on_hand_quantity,costed_quantity,inventory_value_minor,average_unit_cost_minor,coverage_status)
   VALUES(p_tenant,p_warehouse,p_location,p_variant,rec.currency_code,stock_qty,rec.costed_quantity,rec.value_minor,average_cost,coverage);
 END LOOP;
 IF stock_qty>0 AND NOT EXISTS(SELECT 1 FROM inventory.moving_average_cost_balances WHERE tenant_id=p_tenant AND warehouse_id=p_warehouse AND location_id=p_location AND variant_id=p_variant) THEN
  INSERT INTO inventory.moving_average_cost_balances(tenant_id,warehouse_id,location_id,variant_id,currency_code,on_hand_quantity,costed_quantity,inventory_value_minor,average_unit_cost_minor,coverage_status)
   VALUES(p_tenant,p_warehouse,p_location,p_variant,COALESCE(store_currency,'INR'),stock_qty,0,0,0,'unavailable');
 END IF;
END $$;
CREATE FUNCTION inventory.refresh_moving_average_after_cost_layer_p404() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE t UUID;w UUID;l UUID;v UUID;
BEGIN
 IF TG_OP='DELETE' THEN t:=OLD.tenant_id;w:=OLD.warehouse_id;l:=OLD.location_id;v:=OLD.variant_id;
 ELSE t:=NEW.tenant_id;w:=NEW.warehouse_id;l:=NEW.location_id;v:=NEW.variant_id; END IF;
 PERFORM inventory.refresh_moving_average_cost_position_p404(t,w,l,v);
 IF TG_OP='UPDATE' AND (OLD.tenant_id,OLD.warehouse_id,OLD.location_id,OLD.variant_id) IS DISTINCT FROM (NEW.tenant_id,NEW.warehouse_id,NEW.location_id,NEW.variant_id) THEN
  PERFORM inventory.refresh_moving_average_cost_position_p404(OLD.tenant_id,OLD.warehouse_id,OLD.location_id,OLD.variant_id);
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;RETURN NEW;
END $$;
CREATE FUNCTION inventory.refresh_moving_average_after_cost_adjustment_p404() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE layer_id UUID;layer_type TEXT;t UUID;w UUID;l UUID;v UUID;old_layer UUID;old_type TEXT;
BEGIN
 IF TG_OP='DELETE' THEN
  layer_id:=COALESCE(OLD.stock_cost_layer_id,OLD.batch_cost_layer_id);
  layer_type:=CASE WHEN OLD.stock_cost_layer_id IS NOT NULL THEN 'stock' ELSE 'batch' END;
 ELSE
  layer_id:=COALESCE(NEW.stock_cost_layer_id,NEW.batch_cost_layer_id);
  layer_type:=CASE WHEN NEW.stock_cost_layer_id IS NOT NULL THEN 'stock' ELSE 'batch' END;
 END IF;
 IF layer_type='stock' THEN SELECT tenant_id,warehouse_id,location_id,variant_id INTO t,w,l,v FROM inventory.stock_cost_layers WHERE id=layer_id;
 ELSE SELECT tenant_id,warehouse_id,location_id,variant_id INTO t,w,l,v FROM inventory.batch_cost_layers WHERE id=layer_id; END IF;
 IF t IS NOT NULL THEN PERFORM inventory.refresh_moving_average_cost_position_p404(t,w,l,v); END IF;
 IF TG_OP='UPDATE' THEN
  old_layer:=COALESCE(OLD.stock_cost_layer_id,OLD.batch_cost_layer_id);
  old_type:=CASE WHEN OLD.stock_cost_layer_id IS NOT NULL THEN 'stock' ELSE 'batch' END;
  IF (old_layer,old_type) IS DISTINCT FROM (layer_id,layer_type) THEN
   IF old_type='stock' THEN SELECT tenant_id,warehouse_id,location_id,variant_id INTO t,w,l,v FROM inventory.stock_cost_layers WHERE id=old_layer;
   ELSE SELECT tenant_id,warehouse_id,location_id,variant_id INTO t,w,l,v FROM inventory.batch_cost_layers WHERE id=old_layer; END IF;
   IF t IS NOT NULL THEN PERFORM inventory.refresh_moving_average_cost_position_p404(t,w,l,v); END IF;
  END IF;
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;RETURN NEW;
END $$;
CREATE TRIGGER moving_average_stock_cost_layer_refresh_p404 AFTER INSERT OR UPDATE OR DELETE ON inventory.stock_cost_layers
 FOR EACH ROW EXECUTE FUNCTION inventory.refresh_moving_average_after_cost_layer_p404();
CREATE TRIGGER moving_average_batch_cost_layer_refresh_p404 AFTER INSERT OR UPDATE OR DELETE ON inventory.batch_cost_layers
 FOR EACH ROW EXECUTE FUNCTION inventory.refresh_moving_average_after_cost_layer_p404();
CREATE TRIGGER moving_average_cost_adjustment_refresh_p404 AFTER INSERT OR UPDATE OR DELETE ON inventory.cost_layer_adjustments
 FOR EACH ROW EXECUTE FUNCTION inventory.refresh_moving_average_after_cost_adjustment_p404();
COMMIT;
