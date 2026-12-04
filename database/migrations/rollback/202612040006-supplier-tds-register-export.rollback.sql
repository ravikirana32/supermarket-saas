BEGIN;
DROP TRIGGER IF EXISTS supplier_tds_register_exports_no_update_delete ON finance.supplier_tds_register_exports;
DROP FUNCTION IF EXISTS finance.reject_supplier_tds_register_export_mutation();
DROP TABLE IF EXISTS finance.supplier_tds_register_exports;
COMMIT;
