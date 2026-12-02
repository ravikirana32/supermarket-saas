BEGIN;
CREATE TABLE finance.exchange_rates(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE CASCADE,
 base_currency_code CHAR(3) NOT NULL,quote_currency_code CHAR(3) NOT NULL,effective_on DATE NOT NULL,
 rate NUMERIC(24,12) NOT NULL CHECK(rate>0),source VARCHAR(80) NOT NULL,source_reference VARCHAR(240),
 created_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 CHECK(base_currency_code<>quote_currency_code),UNIQUE(tenant_id,base_currency_code,quote_currency_code,effective_on),UNIQUE(id,tenant_id));
CREATE INDEX finance_exchange_rate_lookup_idx ON finance.exchange_rates(tenant_id,base_currency_code,quote_currency_code,effective_on DESC);
ALTER TABLE finance.supplier_invoices ADD COLUMN functional_currency_code CHAR(3),ADD COLUMN exchange_rate NUMERIC(24,12),ADD COLUMN exchange_rate_id UUID,
 ADD COLUMN functional_subtotal_minor BIGINT,ADD COLUMN functional_input_tax_minor BIGINT,ADD COLUMN functional_total_minor BIGINT;
UPDATE finance.supplier_invoices i SET functional_currency_code=s.functional_currency_code,exchange_rate=1,functional_subtotal_minor=i.subtotal_minor,
 functional_input_tax_minor=i.input_tax_minor,functional_total_minor=i.total_minor FROM finance.tenant_settings s WHERE s.tenant_id=i.tenant_id;
ALTER TABLE finance.supplier_invoices ALTER COLUMN functional_currency_code SET NOT NULL,ALTER COLUMN exchange_rate SET NOT NULL,
 ALTER COLUMN functional_subtotal_minor SET NOT NULL,ALTER COLUMN functional_input_tax_minor SET NOT NULL,ALTER COLUMN functional_total_minor SET NOT NULL;
ALTER TABLE finance.supplier_invoices ADD CONSTRAINT finance_supplier_invoice_functional_total_check CHECK(functional_total_minor=functional_subtotal_minor+functional_input_tax_minor);
ALTER TABLE finance.supplier_invoices ADD CONSTRAINT finance_supplier_invoice_exchange_rate_fk FOREIGN KEY(exchange_rate_id,tenant_id) REFERENCES finance.exchange_rates(id,tenant_id) ON DELETE RESTRICT;
ALTER TABLE finance.supplier_payments ADD COLUMN functional_amount_minor BIGINT,ADD COLUMN exchange_rate NUMERIC(24,12),ADD COLUMN exchange_rate_id UUID,
 ADD COLUMN carrying_ap_minor BIGINT,ADD COLUMN realized_fx_minor BIGINT NOT NULL DEFAULT 0;
UPDATE finance.supplier_payments SET functional_amount_minor=amount_minor,exchange_rate=1,carrying_ap_minor=amount_minor;
ALTER TABLE finance.supplier_payments ALTER COLUMN functional_amount_minor SET NOT NULL,ALTER COLUMN exchange_rate SET NOT NULL,ALTER COLUMN carrying_ap_minor SET NOT NULL;
ALTER TABLE finance.supplier_payments ADD CONSTRAINT finance_supplier_payment_fx_fk FOREIGN KEY(exchange_rate_id,tenant_id) REFERENCES finance.exchange_rates(id,tenant_id) ON DELETE RESTRICT;
ALTER TABLE finance.supplier_payments ADD CONSTRAINT finance_supplier_payment_fx_amounts_check CHECK(functional_amount_minor>0 AND carrying_ap_minor>0);CREATE TABLE finance.bank_statement_imports(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,bank_account_id UUID NOT NULL,statement_reference VARCHAR(180) NOT NULL,
 from_date DATE NOT NULL,to_date DATE NOT NULL,currency_code CHAR(3) NOT NULL,opening_balance_minor BIGINT NOT NULL CHECK(opening_balance_minor>=0),
 closing_balance_minor BIGINT NOT NULL CHECK(closing_balance_minor>=0),payload_hash CHAR(64) NOT NULL,imported_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),FOREIGN KEY(bank_account_id,tenant_id) REFERENCES finance.accounts(id,tenant_id) ON DELETE RESTRICT,
 CHECK(to_date>=from_date),UNIQUE(tenant_id,bank_account_id,statement_reference),UNIQUE(id,tenant_id));
CREATE TABLE finance.bank_statement_lines(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,statement_id UUID NOT NULL,line_reference VARCHAR(180) NOT NULL,
 transaction_date DATE NOT NULL,description VARCHAR(500) NOT NULL,direction VARCHAR(8) NOT NULL CHECK(direction IN ('credit','debit')),
 amount_minor BIGINT NOT NULL CHECK(amount_minor>0),external_reference VARCHAR(180),status VARCHAR(12) NOT NULL DEFAULT 'unmatched' CHECK(status IN ('unmatched','matched','ignored')),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),FOREIGN KEY(statement_id,tenant_id) REFERENCES finance.bank_statement_imports(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(statement_id,line_reference),UNIQUE(id,tenant_id));
CREATE INDEX finance_bank_statement_lines_match_idx ON finance.bank_statement_lines(tenant_id,status,direction,transaction_date,amount_minor);
CREATE TABLE finance.bank_reconciliation_matches(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,statement_line_id UUID NOT NULL,
 source_type VARCHAR(32) NOT NULL CHECK(source_type IN ('settlement_batch','supplier_payment')),source_id UUID NOT NULL,
 amount_minor BIGINT NOT NULL CHECK(amount_minor>0),match_method VARCHAR(12) NOT NULL CHECK(match_method IN ('automatic','manual')),
 matched_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,matched_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(statement_line_id,tenant_id) REFERENCES finance.bank_statement_lines(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,statement_line_id),UNIQUE(tenant_id,source_type,source_id));
CREATE INDEX finance_bank_matches_source_idx ON finance.bank_reconciliation_matches(tenant_id,source_type,source_id);
DO $$ DECLARE t TEXT; BEGIN FOREACH t IN ARRAY ARRAY['exchange_rates','bank_statement_imports','bank_statement_lines','bank_reconciliation_matches'] LOOP
 EXECUTE format('ALTER TABLE finance.%I ENABLE ROW LEVEL SECURITY',t);EXECUTE format('ALTER TABLE finance.%I FORCE ROW LEVEL SECURITY',t);
 EXECUTE format('CREATE POLICY %I ON finance.%I USING (tenant_id=NULLIF(current_setting(%L,true),%L)::uuid) WITH CHECK (tenant_id=NULLIF(current_setting(%L,true),%L)::uuid)',t||'_tenant_isolation',t,'app.tenant_id','','app.tenant_id','');
 END LOOP;END $$;
INSERT INTO identity.permissions(code,description) VALUES('finance.bank.manage','Import and reconcile bank statements'),('finance.fx.manage','Manage foreign exchange rates and multi-currency accounting') ON CONFLICT(code) DO NOTHING;
COMMIT;
