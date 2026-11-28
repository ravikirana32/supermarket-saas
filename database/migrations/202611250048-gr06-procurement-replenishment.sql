BEGIN;

-- Supplier price governance: reject overlapping effective windows for the same
-- supplier product, currency and quantity tier, including concurrent writers.
ALTER TABLE procurement.supplier_prices
  ADD COLUMN IF NOT EXISTS status VARCHAR(16) NOT NULL DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS approved_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ;
ALTER TABLE procurement.supplier_prices DROP CONSTRAINT IF EXISTS supplier_prices_status_check;
ALTER TABLE procurement.supplier_prices ADD CONSTRAINT supplier_prices_status_check CHECK(status IN ('pending_approval','active','withdrawn'));
CREATE TABLE procurement.supplier_price_policies (
 tenant_id UUID PRIMARY KEY, require_approval BOOLEAN NOT NULL DEFAULT false,
 updated_by UUID REFERENCES identity.users(id) ON DELETE SET NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE OR REPLACE FUNCTION procurement.guard_supplier_price_overlap() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE lock_key text;
BEGIN
  lock_key := NEW.tenant_id::text || ':' || NEW.supplier_product_id::text || ':' ||
    NEW.currency_code::text || ':' || NEW.minimum_quantity::text;
  PERFORM pg_advisory_xact_lock(hashtextextended(lock_key, 0));
  IF NEW.status='active' AND EXISTS (
    SELECT 1 FROM procurement.supplier_prices p
     WHERE p.tenant_id=NEW.tenant_id AND p.supplier_product_id=NEW.supplier_product_id
       AND p.currency_code=NEW.currency_code AND p.minimum_quantity=NEW.minimum_quantity
       AND p.status='active' AND p.id IS DISTINCT FROM NEW.id
       AND daterange(p.effective_from,COALESCE(p.effective_to,'infinity'::date),'[]') &&
           daterange(NEW.effective_from,COALESCE(NEW.effective_to,'infinity'::date),'[]')
  ) THEN RAISE EXCEPTION 'SUPPLIER_PRICE_EFFECTIVE_WINDOW_OVERLAP' USING ERRCODE='23505'; END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS supplier_price_overlap_guard ON procurement.supplier_prices;
CREATE TRIGGER supplier_price_overlap_guard BEFORE INSERT OR UPDATE ON procurement.supplier_prices
FOR EACH ROW EXECUTE FUNCTION procurement.guard_supplier_price_overlap();

-- Multi-level PO approval and immutable amendment snapshots.
CREATE TABLE procurement.approval_policies (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id UUID NOT NULL UNIQUE,
 approval_threshold NUMERIC(18,4) NOT NULL DEFAULT 0 CHECK(approval_threshold>=0),
 approval_levels SMALLINT NOT NULL DEFAULT 1 CHECK(approval_levels BETWEEN 1 AND 5),
 prevent_self_approval BOOLEAN NOT NULL DEFAULT true,
 updated_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE procurement.purchase_order_approvals
  ADD COLUMN IF NOT EXISTS approval_level SMALLINT NOT NULL DEFAULT 1 CHECK(approval_level BETWEEN 1 AND 5),
  ADD COLUMN IF NOT EXISTS revision_no INTEGER NOT NULL DEFAULT 1 CHECK(revision_no>0);
DROP INDEX IF EXISTS procurement.purchase_order_approval_level_uq;
CREATE UNIQUE INDEX IF NOT EXISTS purchase_order_approval_level_uq
 ON procurement.purchase_order_approvals(tenant_id,purchase_order_id,revision_no,approval_level) WHERE decision='approved';
ALTER TABLE procurement.purchase_order_lines
  ADD COLUMN IF NOT EXISTS tax_code_id UUID,
  ADD COLUMN IF NOT EXISTS tax_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE procurement.purchase_order_lines
  ADD CONSTRAINT po_line_tax_code_fk FOREIGN KEY(tax_code_id,tenant_id) REFERENCES pricing.tax_codes(id,tenant_id) ON DELETE RESTRICT;
ALTER TABLE procurement.purchase_orders
  ADD COLUMN IF NOT EXISTS revision_no INTEGER NOT NULL DEFAULT 1 CHECK(revision_no>0),
  ADD COLUMN IF NOT EXISTS tax_code_id UUID,
  ADD COLUMN IF NOT EXISTS tax_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE procurement.purchase_orders
  ADD CONSTRAINT po_header_tax_code_fk FOREIGN KEY(tax_code_id,tenant_id) REFERENCES pricing.tax_codes(id,tenant_id) ON DELETE RESTRICT;
CREATE TABLE procurement.purchase_order_versions (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id UUID NOT NULL,
 purchase_order_id UUID NOT NULL, revision_no INTEGER NOT NULL CHECK(revision_no>0),
 snapshot JSONB NOT NULL, amendment_reason VARCHAR(500) NOT NULL,
 amended_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(purchase_order_id,tenant_id) REFERENCES procurement.purchase_orders(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,purchase_order_id,revision_no)
);
CREATE OR REPLACE FUNCTION procurement.reject_purchase_order_version_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'purchase order versions are append-only'; END $$;
CREATE TRIGGER purchase_order_versions_append_only BEFORE UPDATE OR DELETE ON procurement.purchase_order_versions
FOR EACH ROW EXECUTE FUNCTION procurement.reject_purchase_order_version_mutation();

-- Supplier returns require acknowledgement, credit/debit note evidence and settlement tracking.
CREATE TABLE procurement.supplier_return_financials (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id UUID NOT NULL, return_id UUID NOT NULL,
 acknowledgement_status VARCHAR(16) NOT NULL DEFAULT 'pending'
   CHECK(acknowledgement_status IN ('pending','accepted','rejected','disputed')),
 acknowledged_at TIMESTAMPTZ, supplier_reference VARCHAR(120),
 credit_note_number VARCHAR(80), credit_amount NUMERIC(18,4) NOT NULL DEFAULT 0 CHECK(credit_amount>=0),
 debit_note_number VARCHAR(80), debit_amount NUMERIC(18,4) NOT NULL DEFAULT 0 CHECK(debit_amount>=0),
 settled_amount NUMERIC(18,4) NOT NULL DEFAULT 0 CHECK(settled_amount>=0),
 currency_code CHAR(3) NOT NULL DEFAULT 'INR', settlement_status VARCHAR(16) NOT NULL DEFAULT 'open'
   CHECK(settlement_status IN ('open','partial','settled','written_off')),
 notes VARCHAR(500), updated_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(return_id,tenant_id) REFERENCES procurement.supplier_returns(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,return_id), CHECK(settled_amount<=credit_amount)
);
CREATE TABLE procurement.supplier_return_settlements (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id UUID NOT NULL, return_id UUID NOT NULL,
 idempotency_key VARCHAR(120) NOT NULL, request_fingerprint CHAR(64) NOT NULL, amount NUMERIC(18,4) NOT NULL CHECK(amount>0),
 currency_code CHAR(3) NOT NULL, settlement_reference VARCHAR(120),
 settled_by UUID REFERENCES identity.users(id) ON DELETE SET NULL, settled_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(tenant_id,return_id) REFERENCES procurement.supplier_return_financials(tenant_id,return_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,idempotency_key)
);
CREATE OR REPLACE FUNCTION procurement.reject_supplier_settlement_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'supplier return settlements are append-only'; END $$;
CREATE TRIGGER supplier_return_settlements_append_only BEFORE UPDATE OR DELETE ON procurement.supplier_return_settlements
FOR EACH ROW EXECUTE FUNCTION procurement.reject_supplier_settlement_mutation();
CREATE TABLE procurement.supplier_documents (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id UUID NOT NULL, supplier_id UUID NOT NULL,
 document_type VARCHAR(40) NOT NULL, file_name VARCHAR(180) NOT NULL,
 storage_key VARCHAR(500) NOT NULL, mime_type VARCHAR(120), expires_on DATE,
 uploaded_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(supplier_id,tenant_id) REFERENCES procurement.suppliers(id,tenant_id) ON DELETE CASCADE,
 UNIQUE(tenant_id,storage_key)
);
ALTER TABLE procurement.supplier_contacts
  ADD COLUMN IF NOT EXISTS status VARCHAR(12) NOT NULL DEFAULT 'active' CHECK(status IN ('active','archived')),
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

-- Replenishment demand history, schedules, transfer balancing and exception review.
ALTER TABLE replenishment.policies
  ADD COLUMN IF NOT EXISTS forecast_method VARCHAR(16) NOT NULL DEFAULT 'sales_28d'
    CHECK(forecast_method IN ('manual','sales_28d','seasonal_90d')),
  ADD COLUMN IF NOT EXISTS seasonal_factor NUMERIC(8,4) NOT NULL DEFAULT 1 CHECK(seasonal_factor BETWEEN 0.1 AND 5),
  ADD COLUMN IF NOT EXISTS max_order_quantity NUMERIC(18,3) CHECK(max_order_quantity IS NULL OR max_order_quantity>0),
  ADD COLUMN IF NOT EXISTS avoid_expiring_batches_days INTEGER NOT NULL DEFAULT 30 CHECK(avoid_expiring_batches_days BETWEEN 0 AND 365);
ALTER TABLE replenishment.runs ADD COLUMN IF NOT EXISTS schedule_key VARCHAR(160);
CREATE UNIQUE INDEX replenishment_runs_schedule_key_uq ON replenishment.runs(tenant_id,schedule_key) WHERE schedule_key IS NOT NULL;
CREATE TABLE replenishment.demand_daily (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id UUID NOT NULL, warehouse_id UUID NOT NULL,
 variant_id UUID NOT NULL, demand_date DATE NOT NULL, source VARCHAR(16) NOT NULL CHECK(source IN ('pos','commerce','manual')),
 quantity NUMERIC(18,3) NOT NULL CHECK(quantity>=0), revenue_minor BIGINT NOT NULL DEFAULT 0 CHECK(revenue_minor>=0),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(warehouse_id,tenant_id) REFERENCES store.warehouses(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(variant_id,tenant_id) REFERENCES catalogue.product_variants(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,warehouse_id,variant_id,demand_date,source)
);
CREATE TABLE replenishment.schedules (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id UUID NOT NULL, warehouse_id UUID NOT NULL,
 schedule_code VARCHAR(60) NOT NULL, enabled BOOLEAN NOT NULL DEFAULT true,
 interval_hours INTEGER NOT NULL DEFAULT 24 CHECK(interval_hours BETWEEN 1 AND 720),
 next_run_at TIMESTAMPTZ NOT NULL DEFAULT now(), last_run_at TIMESTAMPTZ,
 created_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(warehouse_id,tenant_id) REFERENCES store.warehouses(id,tenant_id) ON DELETE CASCADE,
 UNIQUE(tenant_id,schedule_code), UNIQUE(id,tenant_id)
);
CREATE TABLE replenishment.worker_runs (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id UUID NOT NULL, schedule_id UUID NOT NULL,
 run_id UUID, idempotency_key VARCHAR(160) NOT NULL,
 status VARCHAR(16) NOT NULL DEFAULT 'processing' CHECK(status IN ('processing','completed','failed')),
 error_code VARCHAR(80), started_at TIMESTAMPTZ NOT NULL DEFAULT now(), completed_at TIMESTAMPTZ, lease_expires_at TIMESTAMPTZ,
 FOREIGN KEY(schedule_id,tenant_id) REFERENCES replenishment.schedules(id,tenant_id) ON DELETE CASCADE,
 FOREIGN KEY(run_id,tenant_id) REFERENCES replenishment.runs(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,idempotency_key)
);
CREATE TABLE replenishment.transfer_proposals (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id UUID NOT NULL,
 from_warehouse_id UUID NOT NULL, to_warehouse_id UUID NOT NULL, variant_id UUID NOT NULL,
 available_surplus NUMERIC(18,3) NOT NULL CHECK(available_surplus>=0), shortage_quantity NUMERIC(18,3) NOT NULL CHECK(shortage_quantity>0),
 proposed_quantity NUMERIC(18,3) NOT NULL CHECK(proposed_quantity>0), batch_id UUID, status VARCHAR(16) NOT NULL DEFAULT 'proposed'
   CHECK(status IN ('proposed','approved','converted','rejected')),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(), approved_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 FOREIGN KEY(from_warehouse_id,tenant_id) REFERENCES store.warehouses(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(to_warehouse_id,tenant_id) REFERENCES store.warehouses(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(variant_id,tenant_id) REFERENCES catalogue.product_variants(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(batch_id,tenant_id) REFERENCES inventory.batches(id,tenant_id) ON DELETE RESTRICT,
 CHECK(from_warehouse_id<>to_warehouse_id), CHECK(proposed_quantity<=available_surplus AND proposed_quantity<=shortage_quantity)
);
CREATE TABLE replenishment.exceptions (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id UUID NOT NULL, run_id UUID NOT NULL,
 run_line_id UUID, exception_code VARCHAR(40) NOT NULL, severity VARCHAR(12) NOT NULL DEFAULT 'warning'
   CHECK(severity IN ('info','warning','critical')),
 details JSONB NOT NULL DEFAULT '{}'::jsonb, status VARCHAR(12) NOT NULL DEFAULT 'open'
   CHECK(status IN ('open','reviewed','resolved','dismissed')),
 reviewed_by UUID REFERENCES identity.users(id) ON DELETE SET NULL, review_note VARCHAR(500),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(), reviewed_at TIMESTAMPTZ,
 FOREIGN KEY(run_id,tenant_id) REFERENCES replenishment.runs(id,tenant_id) ON DELETE CASCADE,
 FOREIGN KEY(run_line_id,tenant_id) REFERENCES replenishment.run_lines(id,tenant_id) ON DELETE RESTRICT
);
CREATE UNIQUE INDEX replenishment_transfer_proposal_active_uq ON replenishment.transfer_proposals(tenant_id,from_warehouse_id,to_warehouse_id,variant_id) WHERE status IN ('proposed','approved');
CREATE INDEX replenishment_demand_lookup_idx ON replenishment.demand_daily(tenant_id,warehouse_id,variant_id,demand_date DESC);
CREATE INDEX replenishment_schedule_due_idx ON replenishment.schedules(next_run_at) WHERE enabled=true;
CREATE INDEX replenishment_exceptions_open_idx ON replenishment.exceptions(tenant_id,status,created_at DESC);
CREATE UNIQUE INDEX replenishment_exceptions_line_uq ON replenishment.exceptions(tenant_id,run_id,run_line_id,exception_code) WHERE run_line_id IS NOT NULL;
CREATE UNIQUE INDEX replenishment_exceptions_batch_uq ON replenishment.exceptions(tenant_id,run_id,(details->>'batchId')) WHERE exception_code='EXPIRING_STOCK';

DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['supplier_price_policies','approval_policies','purchase_order_versions','supplier_return_financials','supplier_return_settlements','supplier_documents'] LOOP
  EXECUTE format('ALTER TABLE procurement.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE procurement.%I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('CREATE POLICY %I ON procurement.%I USING (tenant_id=NULLIF(current_setting(''app.tenant_id'',true),'''')::uuid) WITH CHECK (tenant_id=NULLIF(current_setting(''app.tenant_id'',true),'''')::uuid)',t||'_tenant_isolation',t);
 END LOOP;
 FOREACH t IN ARRAY ARRAY['demand_daily','schedules','worker_runs','transfer_proposals','exceptions'] LOOP
  EXECUTE format('ALTER TABLE replenishment.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE replenishment.%I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('CREATE POLICY %I ON replenishment.%I USING (tenant_id=NULLIF(current_setting(''app.tenant_id'',true),'''')::uuid) WITH CHECK (tenant_id=NULLIF(current_setting(''app.tenant_id'',true),'''')::uuid)',t||'_tenant_isolation',t);
 END LOOP;
END $$;
INSERT INTO identity.permissions(code,description) VALUES
 ('procurement.supplier.price.approve','Approve supplier price proposals'),
 ('procurement.supplier.price.policy.manage','Manage supplier price approval policy'),
 ('procurement.po.read','Read purchase orders and amendment history'),
 ('procurement.supplier.archive','Archive supplier records'),
 ('procurement.supplier.document.manage','Manage supplier document metadata'),
 ('procurement.po.policy.manage','Manage purchase order approval policy'),
 ('procurement.po.amend','Amend approved purchase orders'),
 ('procurement.return.settle','Acknowledge and settle supplier returns'),
 ('replenishment.schedule.manage','Manage scheduled replenishment'),
 ('replenishment.transfer.review','Review inter-warehouse replenishment proposals'),
 ('replenishment.exception.review','Review replenishment exceptions')
ON CONFLICT(code) DO NOTHING;
INSERT INTO identity.role_permissions(role_id,permission_id)
 SELECT r.id,p.id FROM identity.roles r CROSS JOIN identity.permissions p
 WHERE r.code='tenant-owner' AND p.code IN ('procurement.supplier.price.approve','procurement.supplier.price.policy.manage',
  'procurement.po.read','procurement.supplier.archive','procurement.supplier.document.manage','procurement.po.policy.manage',
  'procurement.po.amend','procurement.return.settle','replenishment.schedule.manage','replenishment.transfer.review','replenishment.exception.review')
 ON CONFLICT(role_id,permission_id) DO NOTHING;
COMMIT;
