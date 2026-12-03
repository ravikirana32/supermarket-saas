BEGIN;
ALTER TABLE finance.settlement_items
 DROP CONSTRAINT IF EXISTS settlement_items_tenant_id_source_type_source_id_key;
CREATE UNIQUE INDEX IF NOT EXISTS finance_settlement_item_source_per_batch_uq
 ON finance.settlement_items(tenant_id,batch_id,source_type,source_id);
CREATE INDEX IF NOT EXISTS finance_settlement_item_source_balance_idx
 ON finance.settlement_items(tenant_id,source_type,source_id);
COMMIT;
