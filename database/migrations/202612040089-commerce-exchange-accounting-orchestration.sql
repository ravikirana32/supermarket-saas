BEGIN;
CREATE TABLE finance.exchange_accounting_orchestrations(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL REFERENCES platform.tenants(id) ON DELETE RESTRICT,
 quote_id UUID NOT NULL,
 status VARCHAR(16) NOT NULL DEFAULT 'processing' CHECK(status IN ('processing','cogs_posted','failed','completed')),
 attempts INTEGER NOT NULL DEFAULT 0 CHECK(attempts>=0),
 cogs_posted_at TIMESTAMPTZ,
 sales_posted_at TIMESTAMPTZ,
 cogs_result JSONB,
 sales_journal_entry_id UUID,
 last_error VARCHAR(180),
 started_at TIMESTAMPTZ,
 completed_at TIMESTAMPTZ,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 CONSTRAINT exchange_accounting_orchestration_quote_fk FOREIGN KEY(quote_id,tenant_id)
  REFERENCES commerce.order_exchange_quotes(id,tenant_id) ON DELETE RESTRICT,
 CONSTRAINT exchange_accounting_orchestration_sales_journal_fk FOREIGN KEY(sales_journal_entry_id)
  REFERENCES finance.journal_entries(id) ON DELETE RESTRICT,
 CONSTRAINT exchange_accounting_orchestration_sales_time_ck CHECK((sales_posted_at IS NULL)=(sales_journal_entry_id IS NULL)),
 CONSTRAINT exchange_accounting_orchestration_completed_ck CHECK(status<>'completed' OR (cogs_posted_at IS NOT NULL AND sales_posted_at IS NOT NULL AND completed_at IS NOT NULL))
);
CREATE UNIQUE INDEX exchange_accounting_orchestration_quote_unique_idx ON finance.exchange_accounting_orchestrations(tenant_id,quote_id);
CREATE INDEX exchange_accounting_orchestration_queue_idx ON finance.exchange_accounting_orchestrations(tenant_id,status,updated_at DESC);
ALTER TABLE finance.exchange_accounting_orchestrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance.exchange_accounting_orchestrations FORCE ROW LEVEL SECURITY;
CREATE POLICY exchange_accounting_orchestration_tenant_policy ON finance.exchange_accounting_orchestrations
 USING(tenant_id=current_setting('app.tenant_id',true)::uuid)
 WITH CHECK(tenant_id=current_setting('app.tenant_id',true)::uuid);
COMMIT;