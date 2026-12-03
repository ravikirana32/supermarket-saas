BEGIN;
DROP INDEX IF EXISTS finance.finance_settlement_item_source_balance_idx;
DROP INDEX IF EXISTS finance.finance_settlement_item_source_per_batch_uq;
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM finance.settlement_items GROUP BY tenant_id,source_type,source_id HAVING count(*)>1) THEN
  ALTER TABLE finance.settlement_items ADD CONSTRAINT settlement_items_tenant_id_source_type_source_id_key UNIQUE(tenant_id,source_type,source_id);
 END IF;
END $$;
COMMIT;
