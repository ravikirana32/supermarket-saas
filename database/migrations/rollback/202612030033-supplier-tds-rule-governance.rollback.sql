BEGIN;
DROP TRIGGER IF EXISTS supplier_tds_rule_events_no_update_delete ON finance.supplier_tds_rule_events;
DROP FUNCTION IF EXISTS finance.reject_supplier_tds_rule_event_mutation();
DROP TABLE IF EXISTS finance.supplier_tds_rule_events;
DROP TABLE IF EXISTS finance.supplier_tds_rules;
COMMIT;
