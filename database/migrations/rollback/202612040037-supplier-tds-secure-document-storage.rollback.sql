BEGIN;
DROP TABLE IF EXISTS finance.supplier_tds_certificate_document_events;
DROP TABLE IF EXISTS finance.supplier_tds_certificate_documents;
DROP FUNCTION IF EXISTS finance.reject_supplier_tds_certificate_document_event_mutation_p438();
DROP FUNCTION IF EXISTS finance.guard_supplier_tds_certificate_document_content_p438();
ALTER TABLE finance.supplier_tds_certificates DROP COLUMN IF EXISTS document_required;
COMMIT;
