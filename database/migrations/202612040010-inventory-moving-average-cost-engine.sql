BEGIN;
CREATE TABLE inventory.moving_average_cost_balances(
 tenant_id UUID NOT NULL,warehouse_id UUID NOT NULL,location_id UUID NOT NULL,variant_id UUID NOT NULL,currency_code CHAR(3) NOT NULL,
 on_hand_quantity NUMERIC(18,3) NOT NULL CHECK(on_hand_quantity>=0),costed_quantity NUMERIC(18,3) NOT NULL CHECK(costed_quantity>=0),
 inventory_value_minor NUMERIC(24,0) NOT NULL CHECK(inventory_value_minor>=0),average_unit_cost_minor BIGINT NOT NULL CHECK(average_unit_cost_minor>=0),
 coverage_status VARCHAR(20) NOT NULL CHECK(coverage_status IN ('complete','partial','overallocated','mixed_currency','unavailable')),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),PRIMARY KEY(tenant_id,warehouse_id,location_id,variant_id,currency_code),
 FOREIGN KEY(warehouse_id,tenant_id) REFERENCES store.warehouses(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(location_id,tenant_id,warehouse_id) REFERENCES inventory.stock_locations(id,tenant_id,warehouse_id) ON DELETE RESTRICT,
 FOREIGN KEY(variant_id,tenant_id) REFERENCES catalogue.product_variants(id,tenant_id) ON DELETE RESTRICT
);
CREATE INDEX moving_average_cost_lookup_idx ON inventory.moving_average_cost_balances(tenant_id,warehouse_id,location_id,variant_id);
CREATE TABLE inventory.moving_average_cost_events(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,stock_movement_id UUID NOT NULL,warehouse_id UUID NOT NULL,location_id UUID NOT NULL,variant_id UUID NOT NULL,
 movement_type VARCHAR(24) NOT NULL,quantity_delta NUMERIC(18,3) NOT NULL,snapshot JSONB NOT NULL CHECK(jsonb_typeof(snapshot)='array'),created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,stock_movement_id),FOREIGN KEY(stock_movement_id) REFERENCES inventory.stock_movements(id) ON DELETE RESTRICT,
 FOREIGN KEY(warehouse_id,tenant_id) REFERENCES store.warehouses(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(location_id,tenant_id,warehouse_id) REFERENCES inventory.stock_locations(id,tenant_id,warehouse_id) ON DELETE RESTRICT,
 FOREIGN KEY(variant_id,tenant_id) REFERENCES catalogue.product_variants(id,tenant_id) ON DELETE RESTRICT
);
CREATE INDEX moving_average_cost_events_lookup_idx ON inventory.moving_average_cost_events(tenant_id,warehouse_id,location_id,variant_id,created_at DESC);
CREATE FUNCTION inventory.refresh_moving_average_cost_after_movement_p389() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE stock_qty NUMERIC(18,3); store_currency CHAR(3); rec RECORD; snapshot_json JSONB:='[]'::jsonb; found_count INTEGER:=0; coverage VARCHAR(20); average_cost BIGINT;
BEGIN
 SELECT COALESCE(SUM(on_hand),0)::numeric(18,3) INTO stock_qty FROM inventory.stock_balances
  WHERE tenant_id=NEW.tenant_id AND warehouse_id=NEW.warehouse_id AND location_id=NEW.location_id AND variant_id=NEW.variant_id;
 SELECT s.currency_code INTO store_currency FROM store.warehouses w JOIN store.stores s ON s.id=w.store_id AND s.tenant_id=w.tenant_id
  WHERE w.tenant_id=NEW.tenant_id AND w.id=NEW.warehouse_id;
 DELETE FROM inventory.moving_average_cost_balances WHERE tenant_id=NEW.tenant_id AND warehouse_id=NEW.warehouse_id AND location_id=NEW.location_id AND variant_id=NEW.variant_id;
 FOR rec IN
  WITH layers AS(
   SELECT id,tenant_id,warehouse_id,location_id,variant_id,currency_code,remaining_quantity,unit_cost_minor,'stock'::text layer_type
    FROM inventory.stock_cost_layers WHERE tenant_id=NEW.tenant_id AND warehouse_id=NEW.warehouse_id AND location_id=NEW.location_id AND variant_id=NEW.variant_id AND remaining_quantity>0
   UNION ALL
   SELECT id,tenant_id,warehouse_id,location_id,variant_id,currency_code,remaining_quantity,unit_cost_minor,'batch'::text
    FROM inventory.batch_cost_layers WHERE tenant_id=NEW.tenant_id AND warehouse_id=NEW.warehouse_id AND location_id=NEW.location_id AND variant_id=NEW.variant_id AND remaining_quantity>0
  ),adjustments AS(
   SELECT 'stock'::text layer_type,stock_cost_layer_id layer_id,SUM(remaining_value_minor)::numeric(24,0) amount
    FROM inventory.cost_layer_adjustments WHERE tenant_id=NEW.tenant_id AND stock_cost_layer_id IS NOT NULL GROUP BY stock_cost_layer_id
   UNION ALL
   SELECT 'batch'::text,batch_cost_layer_id,SUM(remaining_value_minor)::numeric(24,0)
    FROM inventory.cost_layer_adjustments WHERE tenant_id=NEW.tenant_id AND batch_cost_layer_id IS NOT NULL GROUP BY batch_cost_layer_id
  ),totals AS(
   SELECT l.currency_code,SUM(l.remaining_quantity)::numeric(18,3) costed_quantity,
    (SUM(l.remaining_quantity*l.unit_cost_minor)+SUM(COALESCE(a.amount,0)))::numeric(24,0) value_minor
   FROM layers l LEFT JOIN adjustments a ON a.layer_type=l.layer_type AND a.layer_id=l.id GROUP BY l.currency_code
  )
  SELECT currency_code,costed_quantity,value_minor,COUNT(*) OVER() currency_count FROM totals
 LOOP
  found_count:=found_count+1;
  IF rec.value_minor<0 THEN RAISE EXCEPTION 'MOVING_AVERAGE_INVENTORY_VALUE_NEGATIVE'; END IF;
  IF rec.currency_count>1 THEN coverage:='mixed_currency';
  ELSIF rec.costed_quantity=stock_qty THEN coverage:='complete';
  ELSIF rec.costed_quantity<stock_qty THEN coverage:='partial';
  ELSE coverage:='overallocated'; END IF;
  average_cost:=CASE WHEN rec.costed_quantity>0 THEN round(rec.value_minor*1000/rec.costed_quantity)::bigint ELSE 0 END;
  INSERT INTO inventory.moving_average_cost_balances(tenant_id,warehouse_id,location_id,variant_id,currency_code,on_hand_quantity,costed_quantity,inventory_value_minor,average_unit_cost_minor,coverage_status)
   VALUES(NEW.tenant_id,NEW.warehouse_id,NEW.location_id,NEW.variant_id,rec.currency_code,stock_qty,rec.costed_quantity,rec.value_minor,average_cost,coverage);
  snapshot_json:=snapshot_json||jsonb_build_array(jsonb_build_object('currencyCode',rec.currency_code,'costedQuantity',rec.costed_quantity,'inventoryValueMinor',rec.value_minor,'averageUnitCostMinor',average_cost,'coverageStatus',coverage));
 END LOOP;
 IF found_count=0 AND stock_qty>0 THEN
  INSERT INTO inventory.moving_average_cost_balances(tenant_id,warehouse_id,location_id,variant_id,currency_code,on_hand_quantity,costed_quantity,inventory_value_minor,average_unit_cost_minor,coverage_status)
   VALUES(NEW.tenant_id,NEW.warehouse_id,NEW.location_id,NEW.variant_id,COALESCE(store_currency,'INR'),stock_qty,0,0,0,'unavailable');
  snapshot_json:=jsonb_build_array(jsonb_build_object('currencyCode',COALESCE(store_currency,'INR'),'costedQuantity',0,'inventoryValueMinor',0,'averageUnitCostMinor',0,'coverageStatus','unavailable'));
 END IF;
 INSERT INTO inventory.moving_average_cost_events(tenant_id,stock_movement_id,warehouse_id,location_id,variant_id,movement_type,quantity_delta,snapshot)
  VALUES(NEW.tenant_id,NEW.id,NEW.warehouse_id,NEW.location_id,NEW.variant_id,NEW.movement_type,NEW.quantity_delta,snapshot_json)
  ON CONFLICT(tenant_id,stock_movement_id) DO NOTHING;
 RETURN NEW;
END $$;
CREATE TRIGGER zzz_stock_movement_moving_average_cost AFTER INSERT ON inventory.stock_movements
 FOR EACH ROW EXECUTE FUNCTION inventory.refresh_moving_average_cost_after_movement_p389();
-- Rebuild the current moving-average view from existing cost layers; immutable FIFO consumption history is untouched.
WITH balances AS(
 SELECT tenant_id,warehouse_id,location_id,variant_id,SUM(on_hand)::numeric(18,3) on_hand
 FROM inventory.stock_balances WHERE on_hand>0 GROUP BY tenant_id,warehouse_id,location_id,variant_id
),layers AS(
 SELECT id,tenant_id,warehouse_id,location_id,variant_id,currency_code,remaining_quantity,unit_cost_minor,'stock'::text layer_type FROM inventory.stock_cost_layers WHERE remaining_quantity>0
 UNION ALL
 SELECT id,tenant_id,warehouse_id,location_id,variant_id,currency_code,remaining_quantity,unit_cost_minor,'batch'::text layer_type FROM inventory.batch_cost_layers WHERE remaining_quantity>0
),adjustments AS(
 SELECT 'stock'::text layer_type,stock_cost_layer_id layer_id,SUM(remaining_value_minor)::numeric(24,0) amount FROM inventory.cost_layer_adjustments WHERE stock_cost_layer_id IS NOT NULL GROUP BY stock_cost_layer_id
 UNION ALL
 SELECT 'batch'::text,batch_cost_layer_id,SUM(remaining_value_minor)::numeric(24,0) amount FROM inventory.cost_layer_adjustments WHERE batch_cost_layer_id IS NOT NULL GROUP BY batch_cost_layer_id
),totals AS(
 SELECT l.tenant_id,l.warehouse_id,l.location_id,l.variant_id,l.currency_code,SUM(l.remaining_quantity)::numeric(18,3) costed_quantity,
  (SUM(l.remaining_quantity*l.unit_cost_minor)+SUM(COALESCE(a.amount,0)))::numeric(24,0) value_minor
 FROM layers l LEFT JOIN adjustments a ON a.layer_type=l.layer_type AND a.layer_id=l.id
 GROUP BY l.tenant_id,l.warehouse_id,l.location_id,l.variant_id,l.currency_code
),currency_counts AS(
 SELECT tenant_id,warehouse_id,location_id,variant_id,COUNT(DISTINCT currency_code)::int currency_count
 FROM totals GROUP BY tenant_id,warehouse_id,location_id,variant_id
)
INSERT INTO inventory.moving_average_cost_balances(tenant_id,warehouse_id,location_id,variant_id,currency_code,on_hand_quantity,costed_quantity,inventory_value_minor,average_unit_cost_minor,coverage_status)
SELECT t.tenant_id,t.warehouse_id,t.location_id,t.variant_id,t.currency_code,b.on_hand,t.costed_quantity,t.value_minor,
 CASE WHEN t.costed_quantity>0 THEN round(t.value_minor*1000/t.costed_quantity)::bigint ELSE 0 END,
 CASE WHEN cc.currency_count>1 THEN 'mixed_currency' WHEN t.costed_quantity=b.on_hand THEN 'complete' WHEN t.costed_quantity<b.on_hand THEN 'partial' ELSE 'overallocated' END
FROM totals t JOIN balances b USING(tenant_id,warehouse_id,location_id,variant_id)
JOIN currency_counts cc USING(tenant_id,warehouse_id,location_id,variant_id)
ON CONFLICT(tenant_id,warehouse_id,location_id,variant_id,currency_code) DO UPDATE SET
 on_hand_quantity=EXCLUDED.on_hand_quantity,costed_quantity=EXCLUDED.costed_quantity,inventory_value_minor=EXCLUDED.inventory_value_minor,
 average_unit_cost_minor=EXCLUDED.average_unit_cost_minor,coverage_status=EXCLUDED.coverage_status,updated_at=now();
INSERT INTO inventory.moving_average_cost_balances(tenant_id,warehouse_id,location_id,variant_id,currency_code,on_hand_quantity,costed_quantity,inventory_value_minor,average_unit_cost_minor,coverage_status)
SELECT b.tenant_id,b.warehouse_id,b.location_id,b.variant_id,s.currency_code,b.on_hand,0,0,0,'unavailable'
FROM (SELECT tenant_id,warehouse_id,location_id,variant_id,SUM(on_hand)::numeric(18,3) on_hand FROM inventory.stock_balances WHERE on_hand>0 GROUP BY tenant_id,warehouse_id,location_id,variant_id) b
JOIN store.warehouses w ON w.id=b.warehouse_id AND w.tenant_id=b.tenant_id JOIN store.stores s ON s.id=w.store_id AND s.tenant_id=w.tenant_id
WHERE NOT EXISTS(SELECT 1 FROM inventory.moving_average_cost_balances x WHERE x.tenant_id=b.tenant_id AND x.warehouse_id=b.warehouse_id AND x.location_id=b.location_id AND x.variant_id=b.variant_id);
DO $$ DECLARE t TEXT; BEGIN
 FOREACH t IN ARRAY ARRAY['moving_average_cost_balances','moving_average_cost_events'] LOOP
  EXECUTE format('ALTER TABLE inventory.%I ENABLE ROW LEVEL SECURITY',t);EXECUTE format('ALTER TABLE inventory.%I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('CREATE POLICY %I ON inventory.%I USING(tenant_id=NULLIF(current_setting(%L,true),%L)::uuid) WITH CHECK(tenant_id=NULLIF(current_setting(%L,true),%L)::uuid)',t||'_tenant_policy',t,'app.tenant_id','','app.tenant_id','');
 END LOOP;
END $$;
CREATE FUNCTION inventory.reject_moving_average_event_mutation_p389() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'MOVING_AVERAGE_COST_EVENTS_APPEND_ONLY'; END $$;
CREATE TRIGGER moving_average_cost_events_append_only BEFORE UPDATE OR DELETE ON inventory.moving_average_cost_events
 FOR EACH ROW EXECUTE FUNCTION inventory.reject_moving_average_event_mutation_p389();
COMMIT;
