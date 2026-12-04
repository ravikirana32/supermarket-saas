BEGIN;
DROP TABLE IF EXISTS finance.supplier_invoice_match_exception_events;
DROP TABLE IF EXISTS finance.supplier_invoice_match_exceptions;
DROP FUNCTION IF EXISTS finance.reject_supplier_invoice_match_exception_event_mutation_p440();
COMMIT;
