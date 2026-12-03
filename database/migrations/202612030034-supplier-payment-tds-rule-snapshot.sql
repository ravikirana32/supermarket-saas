BEGIN;
ALTER TABLE finance.supplier_payments ADD COLUMN tds_rule_id UUID,ADD COLUMN tds_rule_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb CHECK(jsonb_typeof(tds_rule_snapshot)='object');
ALTER TABLE finance.supplier_payments ADD CONSTRAINT supplier_payments_tds_rule_fk FOREIGN KEY(tds_rule_id,tenant_id) REFERENCES finance.supplier_tds_rules(id,tenant_id) ON DELETE RESTRICT;
ALTER TABLE finance.supplier_payments ADD CONSTRAINT supplier_payments_tds_rule_snapshot_ck CHECK((tds_rule_id IS NULL AND tds_rule_snapshot='{}'::jsonb) OR (tds_rule_id IS NOT NULL AND tds_rule_snapshot ? 'ruleId'));
CREATE INDEX supplier_payments_tds_rule_idx ON finance.supplier_payments(tenant_id,tds_rule_id) WHERE tds_rule_id IS NOT NULL;
COMMIT;
