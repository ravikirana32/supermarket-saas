BEGIN;
CREATE SCHEMA IF NOT EXISTS finance;

CREATE TABLE finance.tenant_settings(
 tenant_id UUID PRIMARY KEY REFERENCES tenant.tenants(id) ON DELETE CASCADE,
 functional_currency_code CHAR(3) NOT NULL DEFAULT 'INR',
 fiscal_year_start_month INTEGER NOT NULL DEFAULT 4 CHECK(fiscal_year_start_month BETWEEN 1 AND 12),
 initialized_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE finance.accounts(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE CASCADE,
 code VARCHAR(24) NOT NULL,
 name VARCHAR(120) NOT NULL,
 account_type VARCHAR(20) NOT NULL CHECK(account_type IN ('asset','liability','equity','revenue','expense')),
 normal_balance VARCHAR(6) NOT NULL CHECK(normal_balance IN ('debit','credit')),
 parent_account_id UUID,
 is_system BOOLEAN NOT NULL DEFAULT false,
 is_active BOOLEAN NOT NULL DEFAULT true,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(parent_account_id,tenant_id) REFERENCES finance.accounts(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,code), UNIQUE(id,tenant_id)
);
CREATE INDEX finance_accounts_type_idx ON finance.accounts(tenant_id,account_type,is_active,code);

CREATE TABLE finance.fiscal_periods(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE CASCADE,
 name VARCHAR(80) NOT NULL,
 starts_on DATE NOT NULL,
 ends_on DATE NOT NULL,
 status VARCHAR(12) NOT NULL DEFAULT 'open' CHECK(status IN ('open','closed')),
 closed_at TIMESTAMPTZ,
 closed_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 CHECK(ends_on>=starts_on),
 CHECK((status='open' AND closed_at IS NULL) OR (status='closed' AND closed_at IS NOT NULL)),
 UNIQUE(tenant_id,name), UNIQUE(id,tenant_id)
);
CREATE INDEX finance_period_lookup_idx ON finance.fiscal_periods(tenant_id,starts_on,ends_on,status);

CREATE TABLE finance.journal_entries(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 journal_number VARCHAR(80) NOT NULL,
 entry_date DATE NOT NULL,
 description VARCHAR(500) NOT NULL,
 reference VARCHAR(160),
 source_type VARCHAR(32),
 source_id VARCHAR(120),
 currency_code CHAR(3) NOT NULL DEFAULT 'INR',
 status VARCHAR(12) NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','posted','reversed')),
 reversal_of_id UUID,
 created_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 posted_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 posted_at TIMESTAMPTZ,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(reversal_of_id,tenant_id) REFERENCES finance.journal_entries(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,journal_number), UNIQUE(id,tenant_id),
 CHECK((status='draft' AND posted_at IS NULL) OR (status IN ('posted','reversed') AND posted_at IS NOT NULL)),
 CHECK((source_type IS NULL AND source_id IS NULL) OR (source_type IS NOT NULL AND source_id IS NOT NULL))
);
CREATE UNIQUE INDEX finance_journal_source_uq ON finance.journal_entries(tenant_id,source_type,source_id)
 WHERE source_type IS NOT NULL;
CREATE INDEX finance_journal_date_idx ON finance.journal_entries(tenant_id,entry_date,status);

CREATE TABLE finance.journal_lines(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 journal_entry_id UUID NOT NULL,
 line_number INTEGER NOT NULL CHECK(line_number>0),
 account_id UUID NOT NULL,
 store_id UUID,
 description VARCHAR(300),
 debit_minor BIGINT NOT NULL DEFAULT 0 CHECK(debit_minor>=0),
 credit_minor BIGINT NOT NULL DEFAULT 0 CHECK(credit_minor>=0),
 currency_code CHAR(3) NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(journal_entry_id,tenant_id) REFERENCES finance.journal_entries(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(account_id,tenant_id) REFERENCES finance.accounts(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(store_id,tenant_id) REFERENCES store.stores(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(journal_entry_id,line_number),
 CHECK((debit_minor>0 AND credit_minor=0) OR (credit_minor>0 AND debit_minor=0))
);
CREATE INDEX finance_journal_lines_account_idx ON finance.journal_lines(tenant_id,account_id,journal_entry_id);
ALTER TABLE finance.journal_lines ADD COLUMN warehouse_id UUID;
ALTER TABLE finance.journal_lines ADD CONSTRAINT finance_journal_line_warehouse_fk
 FOREIGN KEY(warehouse_id,tenant_id,store_id) REFERENCES store.warehouses(id,tenant_id,store_id) ON DELETE RESTRICT;
ALTER TABLE finance.journal_lines ADD CONSTRAINT finance_journal_line_warehouse_store_check
 CHECK(warehouse_id IS NULL OR store_id IS NOT NULL);
CREATE INDEX finance_journal_lines_store_idx ON finance.journal_lines(tenant_id,store_id,journal_entry_id);
CREATE INDEX finance_journal_lines_warehouse_idx ON finance.journal_lines(tenant_id,warehouse_id,journal_entry_id);

CREATE TABLE finance.journal_sequences(
 tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE CASCADE,
 business_year INTEGER NOT NULL,
 last_value BIGINT NOT NULL DEFAULT 0 CHECK(last_value>=0),
 PRIMARY KEY(tenant_id,business_year)
);

CREATE TABLE finance.supplier_invoices(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 supplier_id UUID NOT NULL,
 invoice_number VARCHAR(100) NOT NULL,
 invoice_date DATE NOT NULL,
 due_date DATE,
 currency_code CHAR(3) NOT NULL,
 subtotal_minor BIGINT NOT NULL CHECK(subtotal_minor>=0),
 input_tax_minor BIGINT NOT NULL CHECK(input_tax_minor>=0),
 total_minor BIGINT NOT NULL CHECK(total_minor=subtotal_minor+input_tax_minor),
 status VARCHAR(16) NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','posted','partially_paid','paid','void')),
 journal_entry_id UUID,
 notes VARCHAR(500),
 created_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(supplier_id,tenant_id) REFERENCES procurement.suppliers(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(journal_entry_id,tenant_id) REFERENCES finance.journal_entries(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,supplier_id,invoice_number), UNIQUE(id,tenant_id),
 CHECK(due_date IS NULL OR due_date>=invoice_date)
);
ALTER TABLE finance.supplier_invoices ADD COLUMN warehouse_id UUID;
ALTER TABLE finance.supplier_invoices ADD CONSTRAINT finance_supplier_invoice_warehouse_fk
 FOREIGN KEY(warehouse_id,tenant_id) REFERENCES store.warehouses(id,tenant_id) ON DELETE RESTRICT;
CREATE TABLE finance.supplier_invoice_lines(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 invoice_id UUID NOT NULL,
 line_number INTEGER NOT NULL CHECK(line_number>0),
 description VARCHAR(300) NOT NULL,
 account_id UUID NOT NULL,
 taxable_minor BIGINT NOT NULL CHECK(taxable_minor>=0),
 tax_minor BIGINT NOT NULL DEFAULT 0 CHECK(tax_minor>=0),
 cgst_minor BIGINT NOT NULL DEFAULT 0 CHECK(cgst_minor>=0),
 sgst_minor BIGINT NOT NULL DEFAULT 0 CHECK(sgst_minor>=0),
 igst_minor BIGINT NOT NULL DEFAULT 0 CHECK(igst_minor>=0),
 cess_minor BIGINT NOT NULL DEFAULT 0 CHECK(cess_minor>=0),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(invoice_id,tenant_id) REFERENCES finance.supplier_invoices(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(account_id,tenant_id) REFERENCES finance.accounts(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(invoice_id,line_number)
);

CREATE TABLE finance.supplier_payments(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 invoice_id UUID NOT NULL,
 payment_date DATE NOT NULL,
 amount_minor BIGINT NOT NULL CHECK(amount_minor>0),
 currency_code CHAR(3) NOT NULL,
 payment_account_id UUID NOT NULL,
 reference VARCHAR(160),
 journal_entry_id UUID,
 idempotency_key VARCHAR(120) NOT NULL,
 created_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(invoice_id,tenant_id) REFERENCES finance.supplier_invoices(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(payment_account_id,tenant_id) REFERENCES finance.accounts(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(journal_entry_id,tenant_id) REFERENCES finance.journal_entries(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,idempotency_key), UNIQUE(id,tenant_id)
);

CREATE TABLE finance.settlement_batches(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 provider_code VARCHAR(60) NOT NULL,
 settlement_reference VARCHAR(160) NOT NULL,
 settlement_date DATE NOT NULL,
 currency_code CHAR(3) NOT NULL,
 gross_minor BIGINT NOT NULL CHECK(gross_minor>=0),
 fee_minor BIGINT NOT NULL CHECK(fee_minor>=0),
 fee_tax_minor BIGINT NOT NULL CHECK(fee_tax_minor>=0),
 net_minor BIGINT NOT NULL CHECK(net_minor=gross_minor-fee_minor-fee_tax_minor AND net_minor>=0),
 bank_account_id UUID NOT NULL,
 status VARCHAR(12) NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','reconciled')),
 journal_entry_id UUID,
 created_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(bank_account_id,tenant_id) REFERENCES finance.accounts(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(journal_entry_id,tenant_id) REFERENCES finance.journal_entries(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,provider_code,settlement_reference), UNIQUE(id,tenant_id)
);

CREATE TABLE finance.settlement_items(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 batch_id UUID NOT NULL,
 source_type VARCHAR(20) NOT NULL CHECK(source_type IN ('pos_tender','commerce_payment')),
 source_id UUID NOT NULL,
 gross_minor BIGINT NOT NULL CHECK(gross_minor>0),
 provider_reference VARCHAR(160),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(batch_id,tenant_id) REFERENCES finance.settlement_batches(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,source_type,source_id)
);
CREATE INDEX finance_settlement_items_batch_idx ON finance.settlement_items(tenant_id,batch_id);
CREATE TABLE finance.inventory_valuation_snapshots(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 warehouse_id UUID NOT NULL,
 valuation_date DATE NOT NULL,
 method VARCHAR(20) NOT NULL CHECK(method IN ('weighted_average','fifo_import','manual')),
 currency_code CHAR(3) NOT NULL,
 total_value_minor BIGINT NOT NULL CHECK(total_value_minor>=0),
 status VARCHAR(12) NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','posted')),
 journal_entry_id UUID,
 created_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(warehouse_id,tenant_id) REFERENCES store.warehouses(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(journal_entry_id,tenant_id) REFERENCES finance.journal_entries(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,warehouse_id,valuation_date), UNIQUE(id,tenant_id)
);
CREATE TABLE finance.inventory_valuation_lines(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 snapshot_id UUID NOT NULL,
 variant_id UUID NOT NULL,
 quantity NUMERIC(18,3) NOT NULL CHECK(quantity>=0),
 unit_cost_minor BIGINT NOT NULL CHECK(unit_cost_minor>=0),
 value_minor BIGINT NOT NULL CHECK(value_minor>=0),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(snapshot_id,tenant_id) REFERENCES finance.inventory_valuation_snapshots(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(variant_id,tenant_id) REFERENCES catalogue.product_variants(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(snapshot_id,variant_id)
);

CREATE OR REPLACE FUNCTION finance.guard_journal_entry() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE d NUMERIC; c NUMERIC; n BIGINT; functional_currency CHAR(3);
BEGIN
 IF OLD.status IN ('posted','reversed') THEN RAISE EXCEPTION 'posted_journal_is_immutable'; END IF;
 IF NEW.status IN ('posted','reversed') THEN
  SELECT COUNT(*),COALESCE(SUM(debit_minor),0),COALESCE(SUM(credit_minor),0)
   INTO n,d,c FROM finance.journal_lines WHERE tenant_id=NEW.tenant_id AND journal_entry_id=NEW.id;
  IF n<2 OR d<>c OR d<=0 THEN RAISE EXCEPTION 'journal_must_have_balanced_lines'; END IF;
  IF EXISTS(SELECT 1 FROM finance.journal_lines WHERE tenant_id=NEW.tenant_id
    AND journal_entry_id=NEW.id AND currency_code<>NEW.currency_code) THEN
   RAISE EXCEPTION 'journal_line_currency_mismatch';
  END IF;
  SELECT functional_currency_code INTO functional_currency FROM finance.tenant_settings WHERE tenant_id=NEW.tenant_id;
  IF functional_currency IS NULL OR functional_currency<>NEW.currency_code THEN
   RAISE EXCEPTION 'journal_functional_currency_mismatch';
  END IF;
  IF NOT EXISTS(SELECT 1 FROM finance.fiscal_periods p WHERE p.tenant_id=NEW.tenant_id
    AND p.status='open' AND NEW.entry_date BETWEEN p.starts_on AND p.ends_on) THEN
   RAISE EXCEPTION 'journal_date_outside_open_fiscal_period';
  END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER finance_journal_entry_guard BEFORE UPDATE ON finance.journal_entries
FOR EACH ROW EXECUTE FUNCTION finance.guard_journal_entry();

CREATE OR REPLACE FUNCTION finance.reject_posted_line_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE entry_status TEXT;
BEGIN
 SELECT status INTO entry_status FROM finance.journal_entries
  WHERE id=COALESCE(NEW.journal_entry_id,OLD.journal_entry_id)
    AND tenant_id=COALESCE(NEW.tenant_id,OLD.tenant_id);
 IF entry_status IN ('posted','reversed') THEN RAISE EXCEPTION 'posted_journal_lines_are_immutable'; END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
END $$;
CREATE TRIGGER finance_journal_lines_guard BEFORE INSERT OR UPDATE OR DELETE ON finance.journal_lines
FOR EACH ROW EXECUTE FUNCTION finance.reject_posted_line_mutation();

CREATE OR REPLACE FUNCTION finance.guard_valuation_snapshot() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE line_total NUMERIC; line_count BIGINT;
BEGIN
 IF OLD.status='posted' OR NEW.status<>'posted' OR
  (to_jsonb(NEW)-ARRAY['status','journal_entry_id']) IS DISTINCT FROM
  (to_jsonb(OLD)-ARRAY['status','journal_entry_id']) THEN
  RAISE EXCEPTION 'posted_inventory_valuation_is_immutable';
 END IF;
 SELECT COUNT(*),COALESCE(SUM(value_minor),0) INTO line_count,line_total
  FROM finance.inventory_valuation_lines WHERE tenant_id=NEW.tenant_id AND snapshot_id=NEW.id;
 IF line_count<1 OR line_total<>NEW.total_value_minor OR
  (NEW.journal_entry_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM finance.journal_entries
   WHERE id=NEW.journal_entry_id AND tenant_id=NEW.tenant_id AND status='posted')) THEN
  RAISE EXCEPTION 'inventory_valuation_lines_or_journal_do_not_match_snapshot_total';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER finance_inventory_valuation_guard BEFORE UPDATE OR DELETE ON finance.inventory_valuation_snapshots
FOR EACH ROW EXECUTE FUNCTION finance.guard_valuation_snapshot();
CREATE OR REPLACE FUNCTION finance.reject_ledger_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'finance_ledger_is_append_only'; END $$;
CREATE TRIGGER finance_supplier_invoice_lines_immutable BEFORE UPDATE OR DELETE ON finance.supplier_invoice_lines
FOR EACH ROW EXECUTE FUNCTION finance.reject_ledger_mutation();
CREATE OR REPLACE FUNCTION finance.guard_invoice_line_insert() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM finance.supplier_invoices WHERE id=NEW.invoice_id AND tenant_id=NEW.tenant_id AND status='draft') THEN
  RAISE EXCEPTION 'supplier_invoice_lines_require_draft_invoice';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER finance_supplier_invoice_line_insert_guard BEFORE INSERT ON finance.supplier_invoice_lines
FOR EACH ROW EXECUTE FUNCTION finance.guard_invoice_line_insert();
CREATE TRIGGER finance_valuation_lines_immutable BEFORE UPDATE OR DELETE ON finance.inventory_valuation_lines
FOR EACH ROW EXECUTE FUNCTION finance.reject_ledger_mutation();
CREATE OR REPLACE FUNCTION finance.guard_valuation_line_insert() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM finance.inventory_valuation_snapshots WHERE id=NEW.snapshot_id AND tenant_id=NEW.tenant_id AND status='draft') THEN
  RAISE EXCEPTION 'valuation_lines_require_draft_snapshot';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER finance_valuation_line_insert_guard BEFORE INSERT ON finance.inventory_valuation_lines
FOR EACH ROW EXECUTE FUNCTION finance.guard_valuation_line_insert();
CREATE OR REPLACE FUNCTION finance.guard_settlement_item_insert() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM finance.settlement_batches WHERE id=NEW.batch_id AND tenant_id=NEW.tenant_id AND status='draft') THEN
  RAISE EXCEPTION 'settlement_items_require_draft_batch';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER finance_settlement_item_insert_guard BEFORE INSERT ON finance.settlement_items
FOR EACH ROW EXECUTE FUNCTION finance.guard_settlement_item_insert();
CREATE TRIGGER finance_settlement_items_append_only BEFORE UPDATE OR DELETE ON finance.settlement_items
FOR EACH ROW EXECUTE FUNCTION finance.reject_ledger_mutation();

DO $$ DECLARE t TEXT; BEGIN
 FOREACH t IN ARRAY ARRAY['tenant_settings','accounts','fiscal_periods','journal_entries','journal_lines','journal_sequences',
  'supplier_invoices','supplier_invoice_lines','supplier_payments','settlement_batches','settlement_items',
  'inventory_valuation_snapshots','inventory_valuation_lines'] LOOP
  EXECUTE format('ALTER TABLE finance.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE finance.%I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('CREATE POLICY %I ON finance.%I USING (tenant_id=NULLIF(current_setting(%L,true),%L)::uuid) WITH CHECK (tenant_id=NULLIF(current_setting(%L,true),%L)::uuid)',t||'_tenant_isolation',t,'app.tenant_id','','app.tenant_id','');
 END LOOP;
END $$;

INSERT INTO identity.permissions(code,description) VALUES
 ('finance.account.manage','Manage chart of accounts'),
 ('finance.period.manage','Manage fiscal periods'),
 ('finance.journal.manage','Create and post journals'),
 ('finance.journal.read','Read journals and financial reports'),
 ('finance.invoice.manage','Manage supplier invoices and payments'),
 ('finance.settlement.manage','Reconcile payment settlements'),
 ('finance.valuation.manage','Create and post inventory valuations')
ON CONFLICT(code) DO NOTHING;
COMMIT;

BEGIN;
ALTER TABLE delivery.store_delivery_profiles
 ADD COLUMN delivery_tax_code_id UUID;
ALTER TABLE delivery.store_delivery_profiles
 ADD CONSTRAINT delivery_profile_tax_code_fk
 FOREIGN KEY(delivery_tax_code_id,tenant_id) REFERENCES pricing.tax_codes(id,tenant_id) ON DELETE RESTRICT;
ALTER TABLE commerce.orders ADD COLUMN delivery_taxable_minor BIGINT NOT NULL DEFAULT 0 CHECK(delivery_taxable_minor>=0);
ALTER TABLE commerce.orders ADD COLUMN delivery_tax_minor BIGINT NOT NULL DEFAULT 0 CHECK(delivery_tax_minor>=0);
ALTER TABLE commerce.orders ADD COLUMN delivery_cgst_minor BIGINT NOT NULL DEFAULT 0 CHECK(delivery_cgst_minor>=0);
ALTER TABLE commerce.orders ADD COLUMN delivery_sgst_minor BIGINT NOT NULL DEFAULT 0 CHECK(delivery_sgst_minor>=0);
ALTER TABLE commerce.orders ADD COLUMN delivery_igst_minor BIGINT NOT NULL DEFAULT 0 CHECK(delivery_igst_minor>=0);
ALTER TABLE commerce.orders ADD COLUMN delivery_cess_minor BIGINT NOT NULL DEFAULT 0 CHECK(delivery_cess_minor>=0);
ALTER TABLE delivery.deliveries ADD COLUMN delivery_taxable_minor BIGINT NOT NULL DEFAULT 0 CHECK(delivery_taxable_minor>=0);
ALTER TABLE delivery.deliveries ADD COLUMN delivery_tax_minor BIGINT NOT NULL DEFAULT 0 CHECK(delivery_tax_minor>=0);
ALTER TABLE delivery.deliveries ADD COLUMN delivery_cgst_minor BIGINT NOT NULL DEFAULT 0 CHECK(delivery_cgst_minor>=0);
ALTER TABLE delivery.deliveries ADD COLUMN delivery_sgst_minor BIGINT NOT NULL DEFAULT 0 CHECK(delivery_sgst_minor>=0);
ALTER TABLE delivery.deliveries ADD COLUMN delivery_igst_minor BIGINT NOT NULL DEFAULT 0 CHECK(delivery_igst_minor>=0);
ALTER TABLE delivery.deliveries ADD COLUMN delivery_cess_minor BIGINT NOT NULL DEFAULT 0 CHECK(delivery_cess_minor>=0);
ALTER TABLE commerce.orders ADD CONSTRAINT commerce_delivery_tax_components_check
 CHECK(delivery_tax_minor=delivery_cgst_minor+delivery_sgst_minor+delivery_igst_minor+delivery_cess_minor);
ALTER TABLE delivery.deliveries ADD CONSTRAINT delivery_tax_components_check
 CHECK(delivery_tax_minor=delivery_cgst_minor+delivery_sgst_minor+delivery_igst_minor+delivery_cess_minor);
ALTER TABLE finance.supplier_invoice_lines ADD CONSTRAINT supplier_invoice_tax_components_check
 CHECK((cgst_minor+sgst_minor+igst_minor+cess_minor=tax_minor)
   OR (cgst_minor=0 AND sgst_minor=0 AND igst_minor=0 AND cess_minor=0));
COMMIT;

BEGIN;
CREATE TABLE finance.marketplace_commission_policies(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 store_id UUID NOT NULL,
 basis_points INTEGER NOT NULL CHECK(basis_points BETWEEN 0 AND 5000),
 effective_from DATE NOT NULL,
 effective_to DATE,
 is_active BOOLEAN NOT NULL DEFAULT true,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(store_id,tenant_id) REFERENCES store.stores(id,tenant_id) ON DELETE CASCADE,
 CHECK(effective_to IS NULL OR effective_to>=effective_from),
 UNIQUE(id,tenant_id)
);
CREATE INDEX finance_marketplace_commission_policy_idx ON finance.marketplace_commission_policies(tenant_id,store_id,is_active,effective_from DESC);
CREATE TABLE finance.marketplace_commissions(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 order_id UUID NOT NULL,
 store_id UUID NOT NULL,
 basis_points INTEGER NOT NULL CHECK(basis_points BETWEEN 0 AND 5000),
 base_minor BIGINT NOT NULL CHECK(base_minor>=0),
 commission_minor BIGINT NOT NULL CHECK(commission_minor>=0),
 currency_code CHAR(3) NOT NULL,
 journal_entry_id UUID,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(order_id,tenant_id) REFERENCES commerce.orders(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(store_id,tenant_id) REFERENCES store.stores(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(journal_entry_id,tenant_id) REFERENCES finance.journal_entries(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,order_id), UNIQUE(id,tenant_id)
);
CREATE TABLE finance.marketplace_commission_payments(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 commission_id UUID NOT NULL,
 payment_date DATE NOT NULL,
 amount_minor BIGINT NOT NULL CHECK(amount_minor>0),
 payment_account_id UUID NOT NULL,
 idempotency_key VARCHAR(120) NOT NULL,
 journal_entry_id UUID,
 created_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(commission_id,tenant_id) REFERENCES finance.marketplace_commissions(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(payment_account_id,tenant_id) REFERENCES finance.accounts(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(journal_entry_id,tenant_id) REFERENCES finance.journal_entries(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,idempotency_key), UNIQUE(id,tenant_id)
);
ALTER TABLE finance.accounts ADD CONSTRAINT finance_marketplace_commission_expense_code_check CHECK(code<>'5600' OR account_type='expense');
CREATE OR REPLACE FUNCTION finance.guard_supplier_invoice_update() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE line_subtotal NUMERIC; line_tax NUMERIC; line_count BIGINT;
BEGIN
 IF TG_OP='DELETE' THEN
  IF OLD.status<>'draft' THEN RAISE EXCEPTION 'posted_supplier_invoice_is_immutable'; END IF;
  RETURN OLD;
 END IF;
 IF OLD.status='draft' AND NEW.status='posted' THEN
  SELECT COUNT(*),COALESCE(SUM(taxable_minor),0),COALESCE(SUM(tax_minor),0)
   INTO line_count,line_subtotal,line_tax FROM finance.supplier_invoice_lines
   WHERE tenant_id=NEW.tenant_id AND invoice_id=NEW.id;
  IF line_count<1 OR line_subtotal<>NEW.subtotal_minor OR line_tax<>NEW.input_tax_minor
   OR NEW.journal_entry_id IS NULL OR NOT EXISTS(SELECT 1 FROM finance.journal_entries
     WHERE id=NEW.journal_entry_id AND tenant_id=NEW.tenant_id AND status='posted') THEN
   RAISE EXCEPTION 'supplier_invoice_lines_or_journal_do_not_match_header';
  END IF;
  RETURN NEW;
 END IF;
 IF OLD.status='draft' THEN RETURN NEW; END IF;
 IF OLD.status IN ('posted','partially_paid') AND NEW.status IN ('partially_paid','paid')
  AND (to_jsonb(NEW)-ARRAY['status','updated_at']) IS NOT DISTINCT FROM
      (to_jsonb(OLD)-ARRAY['status','updated_at']) THEN
  RETURN NEW;
 END IF;
 RAISE EXCEPTION 'posted_supplier_invoice_is_immutable';
END $$;
CREATE TRIGGER finance_supplier_invoice_guard BEFORE UPDATE OR DELETE ON finance.supplier_invoices
FOR EACH ROW EXECUTE FUNCTION finance.guard_supplier_invoice_update();
CREATE OR REPLACE FUNCTION finance.guard_payment_link_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' OR OLD.journal_entry_id IS NOT NULL OR NEW.journal_entry_id IS NULL
  OR (to_jsonb(NEW)-'journal_entry_id') IS DISTINCT FROM (to_jsonb(OLD)-'journal_entry_id')
  OR NOT EXISTS(SELECT 1 FROM finance.journal_entries WHERE id=NEW.journal_entry_id
    AND tenant_id=NEW.tenant_id AND status='posted') THEN
  RAISE EXCEPTION 'finance_payment_is_immutable';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER finance_supplier_payments_append_only BEFORE UPDATE OR DELETE ON finance.supplier_payments
FOR EACH ROW EXECUTE FUNCTION finance.guard_payment_link_update();
CREATE OR REPLACE FUNCTION finance.guard_settlement_update() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE allocated NUMERIC;
BEGIN
 IF OLD.status<>'draft' OR NEW.status<>'reconciled' OR OLD.journal_entry_id IS NOT NULL
  OR (to_jsonb(NEW)-ARRAY['status','journal_entry_id']) IS DISTINCT FROM
     (to_jsonb(OLD)-ARRAY['status','journal_entry_id']) THEN
  RAISE EXCEPTION 'reconciled_settlement_is_immutable';
 END IF;
 SELECT COALESCE(SUM(gross_minor),0) INTO allocated FROM finance.settlement_items
  WHERE tenant_id=NEW.tenant_id AND batch_id=NEW.id;
 IF allocated<>NEW.gross_minor OR NEW.journal_entry_id IS NULL OR
  NOT EXISTS(SELECT 1 FROM finance.journal_entries WHERE id=NEW.journal_entry_id
   AND tenant_id=NEW.tenant_id AND status='posted') THEN
  RAISE EXCEPTION 'settlement_allocations_or_journal_do_not_match_gross';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER finance_settlement_reconciled_guard BEFORE UPDATE OR DELETE ON finance.settlement_batches
FOR EACH ROW EXECUTE FUNCTION finance.guard_settlement_update();
CREATE OR REPLACE FUNCTION finance.guard_commission_link_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' OR OLD.journal_entry_id IS NOT NULL OR NEW.journal_entry_id IS NULL
  OR (to_jsonb(NEW)-'journal_entry_id') IS DISTINCT FROM (to_jsonb(OLD)-'journal_entry_id')
  OR NOT EXISTS(SELECT 1 FROM finance.journal_entries WHERE id=NEW.journal_entry_id
    AND tenant_id=NEW.tenant_id AND status='posted') THEN
  RAISE EXCEPTION 'marketplace_commission_is_immutable';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER finance_marketplace_commissions_append_only BEFORE UPDATE OR DELETE ON finance.marketplace_commissions
FOR EACH ROW EXECUTE FUNCTION finance.guard_commission_link_update();
CREATE TRIGGER finance_marketplace_commission_payments_append_only BEFORE UPDATE OR DELETE ON finance.marketplace_commission_payments
FOR EACH ROW EXECUTE FUNCTION finance.guard_payment_link_update();
DO $$ BEGIN
 ALTER TABLE finance.marketplace_commission_policies ENABLE ROW LEVEL SECURITY;
 ALTER TABLE finance.marketplace_commission_policies FORCE ROW LEVEL SECURITY;
 CREATE POLICY finance_marketplace_commission_policies_tenant_isolation ON finance.marketplace_commission_policies
  USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
  WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
 ALTER TABLE finance.marketplace_commission_payments ENABLE ROW LEVEL SECURITY;
 ALTER TABLE finance.marketplace_commission_payments FORCE ROW LEVEL SECURITY;
 CREATE POLICY finance_marketplace_commission_payments_tenant_isolation ON finance.marketplace_commission_payments
  USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
  WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
 ALTER TABLE finance.marketplace_commissions ENABLE ROW LEVEL SECURITY;
 ALTER TABLE finance.marketplace_commissions FORCE ROW LEVEL SECURITY;
 CREATE POLICY finance_marketplace_commissions_tenant_isolation ON finance.marketplace_commissions
  USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
  WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
END $$;
INSERT INTO identity.permissions(code,description) VALUES
 ('finance.commission.manage','Manage marketplace commission policies and accruals')
ON CONFLICT(code) DO NOTHING;
COMMIT;
