BEGIN;
ALTER TABLE commerce.order_exchange_settlements
 ADD COLUMN sales_journal_entry_id UUID,
 ADD COLUMN sales_journal_posted_at TIMESTAMPTZ,
 ADD CONSTRAINT order_exchange_settlement_sales_journal_fk FOREIGN KEY(sales_journal_entry_id) REFERENCES finance.journal_entries(id) ON DELETE RESTRICT;
CREATE UNIQUE INDEX order_exchange_settlement_sales_journal_unique_idx ON commerce.order_exchange_settlements(tenant_id,sales_journal_entry_id) WHERE sales_journal_entry_id IS NOT NULL;
COMMIT;