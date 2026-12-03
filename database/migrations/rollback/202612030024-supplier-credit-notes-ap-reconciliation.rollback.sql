BEGIN;
DROP TRIGGER IF EXISTS supplier_credit_note_lines_immutable_p323 ON finance.supplier_credit_note_lines;
DROP TRIGGER IF EXISTS supplier_credit_notes_immutable_p323 ON finance.supplier_credit_notes;
DROP FUNCTION IF EXISTS finance.reject_supplier_credit_note_mutation_p323();
DROP TABLE IF EXISTS finance.supplier_credit_note_lines;
DROP TABLE IF EXISTS finance.supplier_credit_notes;
COMMIT;
