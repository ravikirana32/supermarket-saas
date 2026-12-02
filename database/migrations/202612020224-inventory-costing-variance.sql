BEGIN;
CREATE TABLE inventory.opening_cost_documents(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE CASCADE,
 document_reference VARCHAR(120) NOT NULL,currency_code CHAR(3) NOT NULL,total_value_minor BIGINT NOT NULL CHECK(total_value_minor>=0),payload_hash CHAR(64) NOT NULL,
 created_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,document_reference),UNIQUE(id,tenant_id));
CREATE TABLE inventory.cost_adjustment_documents(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE CASCADE,
 document_reference VARCHAR(120) NOT NULL,source_type VARCHAR(32) NOT NULL CHECK(source_type IN ('landed_cost','supplier_invoice_variance','return')),
 source_supplier_invoice_id UUID,currency_code CHAR(3) NOT NULL,total_minor BIGINT NOT NULL CHECK(total_minor<>0),
 status VARCHAR(12) NOT NULL DEFAULT 'applied' CHECK(status IN ('applied','reversed')),payload_hash CHAR(64),
 created_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,document_reference),UNIQUE(id,tenant_id),
 FOREIGN KEY(source_supplier_invoice_id,tenant_id) REFERENCES finance.supplier_invoices(id,tenant_id) ON DELETE RESTRICT);
CREATE TABLE inventory.cost_layer_adjustments(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,document_id UUID NOT NULL,layer_type VARCHAR(8) NOT NULL CHECK(layer_type IN ('stock','batch')),
 stock_cost_layer_id UUID,batch_cost_layer_id UUID,original_value_minor BIGINT NOT NULL,remaining_value_minor BIGINT NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),FOREIGN KEY(document_id,tenant_id) REFERENCES inventory.cost_adjustment_documents(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(stock_cost_layer_id,tenant_id) REFERENCES inventory.stock_cost_layers(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(batch_cost_layer_id,tenant_id) REFERENCES inventory.batch_cost_layers(id,tenant_id) ON DELETE RESTRICT,
 CHECK((layer_type='stock' AND stock_cost_layer_id IS NOT NULL AND batch_cost_layer_id IS NULL) OR
       (layer_type='batch' AND batch_cost_layer_id IS NOT NULL AND stock_cost_layer_id IS NULL)),
 UNIQUE(id,tenant_id));
CREATE UNIQUE INDEX cost_layer_adjustment_stock_source_uq ON inventory.cost_layer_adjustments(tenant_id,document_id,stock_cost_layer_id) WHERE stock_cost_layer_id IS NOT NULL;
CREATE UNIQUE INDEX cost_layer_adjustment_batch_source_uq ON inventory.cost_layer_adjustments(tenant_id,document_id,batch_cost_layer_id) WHERE batch_cost_layer_id IS NOT NULL;
CREATE TABLE inventory.stock_cost_consumption_adjustments(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,consumption_id UUID NOT NULL,adjustment_id UUID NOT NULL,
 allocated_value_minor BIGINT NOT NULL,created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(adjustment_id,tenant_id) REFERENCES inventory.cost_layer_adjustments(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(consumption_id) REFERENCES inventory.stock_cost_consumptions(id) ON DELETE RESTRICT,
 UNIQUE(adjustment_id,consumption_id));
CREATE TABLE inventory.batch_cost_consumption_adjustments(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,consumption_id UUID NOT NULL,adjustment_id UUID NOT NULL,
 allocated_value_minor BIGINT NOT NULL,created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(adjustment_id,tenant_id) REFERENCES inventory.cost_layer_adjustments(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(consumption_id) REFERENCES inventory.batch_cost_consumptions(id) ON DELETE RESTRICT,
 UNIQUE(adjustment_id,consumption_id));
CREATE OR REPLACE FUNCTION inventory.allocate_stock_cost_layer_adjustments() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE adj RECORD; remaining_qty NUMERIC(18,3); denominator NUMERIC(18,3); allocated BIGINT;
BEGIN
 IF NOT NEW.costed OR NEW.cost_layer_id IS NULL THEN RETURN NEW; END IF;
 SELECT remaining_quantity INTO remaining_qty FROM inventory.stock_cost_layers WHERE tenant_id=NEW.tenant_id AND id=NEW.cost_layer_id FOR UPDATE;
 denominator:=remaining_qty+NEW.quantity;
 IF denominator<=0 THEN RAISE EXCEPTION 'COST_LAYER_CONSUMPTION_QUANTITY_INVALID'; END IF;
 FOR adj IN SELECT id,remaining_value_minor FROM inventory.cost_layer_adjustments
  WHERE tenant_id=NEW.tenant_id AND stock_cost_layer_id=NEW.cost_layer_id AND remaining_value_minor<>0 ORDER BY id FOR UPDATE LOOP
  allocated:=CASE WHEN NEW.quantity>=denominator THEN adj.remaining_value_minor ELSE round(adj.remaining_value_minor*NEW.quantity/denominator)::bigint END;
  IF allocated<>0 THEN
   UPDATE inventory.cost_layer_adjustments SET remaining_value_minor=remaining_value_minor-allocated WHERE tenant_id=NEW.tenant_id AND id=adj.id;
   INSERT INTO inventory.stock_cost_consumption_adjustments(tenant_id,consumption_id,adjustment_id,allocated_value_minor)
    VALUES(NEW.tenant_id,NEW.id,adj.id,allocated);
  END IF;
 END LOOP;
 RETURN NEW;
END $$;
CREATE TRIGGER stock_cost_consumption_apply_adjustments AFTER INSERT ON inventory.stock_cost_consumptions
 FOR EACH ROW EXECUTE FUNCTION inventory.allocate_stock_cost_layer_adjustments();
CREATE OR REPLACE FUNCTION inventory.allocate_batch_cost_layer_adjustments() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE adj RECORD; remaining_qty NUMERIC(18,3); denominator NUMERIC(18,3); allocated BIGINT;
BEGIN
 IF NOT NEW.costed OR NEW.cost_layer_id IS NULL THEN RETURN NEW; END IF;
 SELECT remaining_quantity INTO remaining_qty FROM inventory.batch_cost_layers WHERE tenant_id=NEW.tenant_id AND id=NEW.cost_layer_id FOR UPDATE;
 denominator:=remaining_qty+NEW.quantity;
 IF denominator<=0 THEN RAISE EXCEPTION 'BATCH_COST_LAYER_CONSUMPTION_QUANTITY_INVALID'; END IF;
 FOR adj IN SELECT id,remaining_value_minor FROM inventory.cost_layer_adjustments
  WHERE tenant_id=NEW.tenant_id AND batch_cost_layer_id=NEW.cost_layer_id AND remaining_value_minor<>0 ORDER BY id FOR UPDATE LOOP
  allocated:=CASE WHEN NEW.quantity>=denominator THEN adj.remaining_value_minor ELSE round(adj.remaining_value_minor*NEW.quantity/denominator)::bigint END;
  IF allocated<>0 THEN
   UPDATE inventory.cost_layer_adjustments SET remaining_value_minor=remaining_value_minor-allocated WHERE tenant_id=NEW.tenant_id AND id=adj.id;
   INSERT INTO inventory.batch_cost_consumption_adjustments(tenant_id,consumption_id,adjustment_id,allocated_value_minor)
    VALUES(NEW.tenant_id,NEW.id,adj.id,allocated);
  END IF;
 END LOOP;
 RETURN NEW;
END $$;
CREATE TRIGGER batch_cost_consumption_apply_adjustments AFTER INSERT ON inventory.batch_cost_consumptions
 FOR EACH ROW EXECUTE FUNCTION inventory.allocate_batch_cost_layer_adjustments();
CREATE OR REPLACE FUNCTION inventory.capture_nonbatch_return_cost_layer_p284() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE bill_id UUID; bill_line INTEGER; source_movement UUID; original_qty NUMERIC(18,3); costed_qty NUMERIC(18,3);
 base_cost NUMERIC(24,0); landed_cost NUMERIC(24,0); currency CHAR(3); currency_count INTEGER; returned_qty NUMERIC(18,3);
 layer_id UUID; document_id UUID; returned_landed BIGINT;
BEGIN
 IF NEW.movement_type<>'receipt' OR NEW.reference_type<>'bill_adjustment' OR NEW.batch_id IS NOT NULL THEN RETURN NEW; END IF;
 SELECT a.original_bill_id,bl.line_number INTO bill_id,bill_line
 FROM billing.bill_adjustments a JOIN billing.adjustment_lines al ON al.adjustment_id=a.id AND al.tenant_id=a.tenant_id
 JOIN billing.bill_lines bl ON bl.id=al.original_bill_line_id AND bl.tenant_id=al.tenant_id
 WHERE a.tenant_id=NEW.tenant_id AND a.id::text=NEW.reference_id AND al.batch_id IS NULL
  AND al.variant_id=NEW.variant_id AND al.quantity=abs(NEW.quantity_delta) ORDER BY al.id LIMIT 1;
 IF bill_id IS NULL THEN RETURN NEW; END IF;
 SELECT id,abs(quantity_delta) INTO source_movement,original_qty FROM inventory.stock_movements
 WHERE tenant_id=NEW.tenant_id AND reference_type='bill' AND reference_id=bill_id::text AND movement_type='issue'
  AND variant_id=NEW.variant_id AND batch_id IS NULL
  AND idempotency_key LIKE ('bill:'||bill_id::text||':line:'||bill_line::text||'%') ORDER BY occurred_at,id LIMIT 1;
 IF source_movement IS NULL OR original_qty<=0 THEN RETURN NEW; END IF;
 SELECT COALESCE(sum(c.quantity) FILTER(WHERE c.costed),0),
  COALESCE(sum(c.extended_cost_minor) FILTER(WHERE c.costed),0),
  COALESCE(sum(a.allocated_value_minor) FILTER(WHERE c.costed),0),
  min(l.currency_code),count(DISTINCT l.currency_code)
 INTO costed_qty,base_cost,landed_cost,currency,currency_count
 FROM inventory.stock_cost_consumptions c
 LEFT JOIN inventory.stock_cost_layers l ON l.id=c.cost_layer_id AND l.tenant_id=c.tenant_id
 LEFT JOIN (SELECT consumption_id,SUM(allocated_value_minor) allocated_value_minor FROM inventory.stock_cost_consumption_adjustments WHERE tenant_id=NEW.tenant_id GROUP BY consumption_id) a ON a.consumption_id=c.id
 WHERE c.tenant_id=NEW.tenant_id AND c.stock_movement_id=source_movement;
 IF costed_qty<=0 OR currency IS NULL OR currency_count<>1 THEN RETURN NEW; END IF;
 returned_qty:=LEAST(abs(NEW.quantity_delta),round(abs(NEW.quantity_delta)*costed_qty/original_qty,3));
 IF returned_qty<=0 THEN RETURN NEW; END IF;
 INSERT INTO inventory.stock_cost_layers(tenant_id,warehouse_id,location_id,variant_id,source_type,source_id,received_quantity,remaining_quantity,unit_cost_minor,currency_code,created_by)
 VALUES(NEW.tenant_id,NEW.warehouse_id,NEW.location_id,NEW.variant_id,'return',NEW.id::text,returned_qty,returned_qty,
  round(base_cost/costed_qty)::bigint,currency,NEW.actor_user_id) ON CONFLICT DO NOTHING RETURNING id INTO layer_id;
 IF layer_id IS NULL THEN RETURN NEW; END IF;
 returned_landed:=round(landed_cost*returned_qty/costed_qty)::bigint;
 IF returned_landed<>0 THEN
  INSERT INTO inventory.cost_adjustment_documents(tenant_id,document_reference,source_type,currency_code,total_minor,created_by)
  VALUES(NEW.tenant_id,'RETURN-'||NEW.id::text,'return',currency,returned_landed,NEW.actor_user_id) RETURNING id INTO document_id;
  INSERT INTO inventory.cost_layer_adjustments(tenant_id,document_id,layer_type,stock_cost_layer_id,batch_cost_layer_id,original_value_minor,remaining_value_minor)
  VALUES(NEW.tenant_id,document_id,'stock',layer_id,NULL,returned_landed,returned_landed);
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER stock_movement_nonbatch_return_cost_layer AFTER INSERT ON inventory.stock_movements
 FOR EACH ROW EXECUTE FUNCTION inventory.capture_nonbatch_return_cost_layer_p284();

CREATE OR REPLACE FUNCTION inventory.copy_batch_return_landed_cost_p284() RETURNS trigger LANGUAGE plpgsql AS $
DECLARE bill_id UUID; bill_line INTEGER; source_movement UUID; original_qty NUMERIC(18,3); landed_cost NUMERIC(24,0);
 returned_qty NUMERIC(18,3); returned_landed BIGINT; currency CHAR(3); document_id UUID; layer_id UUID;
BEGIN
 IF NEW.movement_type<>'receipt' OR NEW.reference_type<>'bill_adjustment' OR NEW.batch_id IS NULL THEN RETURN NEW; END IF;
 SELECT a.original_bill_id,bl.line_number INTO bill_id,bill_line
 FROM billing.bill_adjustments a JOIN billing.adjustment_lines al ON al.adjustment_id=a.id AND al.tenant_id=a.tenant_id
 JOIN billing.bill_lines bl ON bl.id=al.original_bill_line_id AND bl.tenant_id=al.tenant_id
 WHERE a.tenant_id=NEW.tenant_id AND a.id::text=NEW.reference_id AND al.batch_id=NEW.batch_id
  AND al.variant_id=NEW.variant_id AND al.quantity=abs(NEW.quantity_delta) ORDER BY al.id LIMIT 1;
 IF bill_id IS NULL THEN RETURN NEW; END IF;
 SELECT id,abs(quantity_delta) INTO source_movement,original_qty FROM inventory.stock_movements
 WHERE tenant_id=NEW.tenant_id AND reference_type='bill' AND reference_id=bill_id::text AND movement_type='issue'
  AND batch_id=NEW.batch_id AND variant_id=NEW.variant_id
  AND idempotency_key LIKE ('bill:'||bill_id::text||':line:'||bill_line::text||'%') ORDER BY occurred_at,id LIMIT 1;
 IF source_movement IS NULL OR original_qty<=0 THEN RETURN NEW; END IF;
 SELECT COALESCE(sum(a.allocated_value_minor),0),min(l.currency_code)
 INTO landed_cost,currency FROM inventory.batch_cost_consumptions c JOIN inventory.batch_cost_layers l ON l.id=c.cost_layer_id AND l.tenant_id=c.tenant_id
 LEFT JOIN (SELECT consumption_id,SUM(allocated_value_minor) allocated_value_minor FROM inventory.batch_cost_consumption_adjustments WHERE tenant_id=NEW.tenant_id GROUP BY consumption_id) a ON a.consumption_id=c.id
 WHERE c.tenant_id=NEW.tenant_id AND c.stock_movement_id=source_movement;
 IF landed_cost=0 OR currency IS NULL THEN RETURN NEW; END IF;
 SELECT id INTO layer_id FROM inventory.batch_cost_layers WHERE tenant_id=NEW.tenant_id AND source_type='return' AND source_id=NEW.id::text LIMIT 1;
 IF layer_id IS NULL THEN RETURN NEW; END IF;
 returned_qty:=abs(NEW.quantity_delta);
 returned_landed:=round(landed_cost*returned_qty/original_qty)::bigint;
 IF returned_landed<>0 THEN
  INSERT INTO inventory.cost_adjustment_documents(tenant_id,document_reference,source_type,currency_code,total_minor,created_by)
  VALUES(NEW.tenant_id,'RETURN-'||NEW.id::text,'return',currency,returned_landed,NEW.actor_user_id) RETURNING id INTO document_id;
  INSERT INTO inventory.cost_layer_adjustments(tenant_id,document_id,layer_type,stock_cost_layer_id,batch_cost_layer_id,original_value_minor,remaining_value_minor)
  VALUES(NEW.tenant_id,document_id,'batch',NULL,layer_id,returned_landed,returned_landed);
 END IF;
 RETURN NEW;
END $;
CREATE TRIGGER stock_movement_batch_return_landed_cost AFTER INSERT ON inventory.stock_movements
 FOR EACH ROW EXECUTE FUNCTION inventory.copy_batch_return_landed_cost_p284();
\nALTER TABLE finance.supplier_invoice_lines ADD COLUMN purchase_order_line_id UUID,
 ADD COLUMN matched_quantity NUMERIC(18,3),ADD COLUMN po_unit_price_minor BIGINT,
 ADD COLUMN invoice_unit_price_minor BIGINT,ADD COLUMN variance_minor BIGINT,ADD COLUMN variance_status VARCHAR(16) NOT NULL DEFAULT 'unmatched'
 CHECK(variance_status IN ('unmatched','matched','applied'));
ALTER TABLE finance.supplier_invoice_lines ADD CONSTRAINT supplier_invoice_line_po_fk
 FOREIGN KEY(purchase_order_line_id,tenant_id) REFERENCES procurement.purchase_order_lines(id,tenant_id) ON DELETE RESTRICT;
ALTER TABLE finance.supplier_invoice_lines ADD CONSTRAINT supplier_invoice_line_variance_fields_ck CHECK(
 (purchase_order_line_id IS NULL AND matched_quantity IS NULL AND po_unit_price_minor IS NULL AND invoice_unit_price_minor IS NULL AND variance_minor IS NULL AND variance_status='unmatched')
 OR (purchase_order_line_id IS NOT NULL AND matched_quantity>0 AND po_unit_price_minor>=0 AND invoice_unit_price_minor>=0 AND variance_minor IS NOT NULL));
CREATE INDEX supplier_invoice_line_po_idx ON finance.supplier_invoice_lines(tenant_id,purchase_order_line_id);
DO $$ DECLARE t TEXT; BEGIN
 FOREACH t IN ARRAY ARRAY['opening_cost_documents','cost_adjustment_documents','cost_layer_adjustments','stock_cost_consumption_adjustments','batch_cost_consumption_adjustments'] LOOP
  EXECUTE format('ALTER TABLE inventory.%I ENABLE ROW LEVEL SECURITY',t);EXECUTE format('ALTER TABLE inventory.%I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('CREATE POLICY %I ON inventory.%I USING(tenant_id=NULLIF(current_setting(%L,true),%L)::uuid) WITH CHECK(tenant_id=NULLIF(current_setting(%L,true),%L)::uuid)',t||'_tenant_policy',t,'app.tenant_id','','app.tenant_id','');
 END LOOP;
END $$;
INSERT INTO identity.permissions(code,description) VALUES
 ('finance.valuation.manage','Manage inventory valuation and landed costs'),
 ('finance.supplier.variance.manage','Match supplier invoices to purchase orders and apply cost variance')
ON CONFLICT(code) DO NOTHING;
COMMIT;
