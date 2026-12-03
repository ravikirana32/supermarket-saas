BEGIN;
ALTER TABLE finance.accounting_export_runs
 DROP CONSTRAINT accounting_export_runs_pack_code_check;
ALTER TABLE finance.accounting_export_runs
 ADD CONSTRAINT accounting_export_runs_pack_code_check CHECK(pack_code IN (
  'trial-balance','journal-register','tally-vouchers','zoho-journals','gst-purchase-register',
  'gst-sales-register','tds-register','provider-settlements'
 ));
COMMIT;
