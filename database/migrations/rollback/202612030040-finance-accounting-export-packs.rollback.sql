BEGIN;
DROP TRIGGER IF EXISTS accounting_export_runs_no_update_delete ON finance.accounting_export_runs;
DROP FUNCTION IF EXISTS finance.reject_accounting_export_run_mutation();
DROP TABLE IF EXISTS finance.accounting_export_runs;
COMMIT;
